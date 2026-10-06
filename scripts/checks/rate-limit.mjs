// Check of the attempt limits against `wrangler dev` + the local D1, through
// the API only: sign-in per email and per IP, sign-up per IP, and gym invite
// codes per IP and per account. Each run uses its own made-up IPs in
// CF-Connecting-IP (Cloudflare overwrites that header in production) and
// clears the local rate_limits table at the end.
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";

const BASE = (process.env.SETTA_URL || "http://127.0.0.1:8787").replace(/\/$/, "");
const REPO = fileURLToPath(new URL("../..", import.meta.url));
const WRANGLER = `${REPO}/node_modules/wrangler/bin/wrangler.js`;
const RUN = `${Date.now()}-${randomBytes(3).toString("hex")}`;

function d1(sql) {
  execFileSync(process.execPath, [WRANGLER, "d1", "execute", "SETTA_DB", "--local", "--json", "--command", sql], {
    cwd: REPO, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"],
  });
}

function cleanup() {
  d1(`DELETE FROM gyms WHERE id IN (SELECT gm.gym_id FROM gym_members gm JOIN users u ON u.id = gm.user_id WHERE u.email LIKE 'local-rate-%@example.test')`);
  d1("DELETE FROM users WHERE email LIKE 'local-rate-%@example.test'");
  d1("DELETE FROM rate_limits");
}

let failures = 0;
const expect = (label, ok, detail = "") => {
  if (!ok) failures += 1;
  console.log(`${ok ? "OK   " : "FALLA"} ${label}${detail !== "" ? ` -> ${detail}` : ""}`);
};

const ip = () => `198.51.100.${randomBytes(1)[0]}-${RUN}`;
async function call(path, { method = "GET", body, from, cookie } = {}) {
  const response = await fetch(`${BASE}${path}`, {
    method,
    headers: { Connection: "close", ...(body ? { "Content-Type": "application/json" } : {}), ...(from ? { "CF-Connecting-IP": from } : {}), ...(cookie ? { Cookie: cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json().catch(() => ({}));
  return { status: response.status, retryAfter: response.headers.get("Retry-After"), error: data.error, data, cookie: response.headers.getSetCookie()[0]?.split(";")[0] };
}
const email = (name) => `local-rate-${name}-${RUN}@example.test`;
const password = () => randomBytes(18).toString("base64url");
async function repeat(times, request) {
  const statuses = [];
  for (let index = 0; index < times; index += 1) statuses.push((await request(index)).status);
  return statuses;
}

cleanup();
try {
  // Sign-in per email: five wrong passwords, then 429 even with the right one.
  const anaPassword = password();
  const ana = await call("/api/auth/register", { method: "POST", body: { email: email("ana"), displayName: "Prueba Ana", password: anaPassword } });
  const officeIp = ip();
  const wrong = await repeat(5, () => call("/api/auth/login", { method: "POST", body: { email: email("ana"), password: "contrasena-mala" }, from: officeIp }));
  const blocked = await call("/api/auth/login", { method: "POST", body: { email: email("ana"), password: anaPassword }, from: ip() });
  expect("login: 5 fallos con un correo dan 401", ana.status === 201 && wrong.every((status) => status === 401), wrong.join(","));
  expect("login: el sexto intento responde 429 aunque la contraseña sea buena y cambie la IP", blocked.status === 429 && Number(blocked.retryAfter) > 800 && /Demasiados intentos/.test(blocked.error), `${blocked.status} · Retry-After ${blocked.retryAfter} · ${blocked.error}`);
  const otherEmail = await call("/api/auth/login", { method: "POST", body: { email: email("nadie"), password: "contrasena-mala" }, from: officeIp });
  expect("login: otro correo desde la misma IP sigue con 401", otherEmail.status === 401, otherEmail.status);

  // A successful sign-in clears that email's failures.
  const brunoPassword = password();
  await call("/api/auth/register", { method: "POST", body: { email: email("bruno"), displayName: "Prueba Bruno", password: brunoPassword } });
  const before = await repeat(4, () => call("/api/auth/login", { method: "POST", body: { email: email("bruno"), password: "contrasena-mala" } }));
  const success = await call("/api/auth/login", { method: "POST", body: { email: email("bruno"), password: brunoPassword } });
  const after = await repeat(4, () => call("/api/auth/login", { method: "POST", body: { email: email("bruno"), password: "contrasena-mala" } }));
  expect("login: entrar bien reinicia el contador del correo", success.status === 200 && [...before, ...after].every((status) => status === 401), `${before} · ${success.status} · ${after}`);

  // Sign-in per IP: 50 failures across different emails.
  const scanner = ip();
  const scan = await repeat(50, (index) => call("/api/auth/login", { method: "POST", body: { email: email(`scan${index}`), password: "contrasena-mala" }, from: scanner }));
  const scanBlocked = await call("/api/auth/login", { method: "POST", body: { email: email("ana"), password: anaPassword }, from: scanner });
  const elsewhere = await call("/api/auth/login", { method: "POST", body: { email: email("bruno"), password: brunoPassword }, from: ip() });
  expect("login: 50 fallos desde una IP bloquean esa IP", scan.every((status) => status === 401) && scanBlocked.status === 429, `${scanBlocked.status}`);
  expect("login: desde otra IP se entra con normalidad", elsewhere.status === 200, elsewhere.status);

  // Sign-up per IP: every attempt counts, valid or not.
  const signupIp = ip();
  const signups = await repeat(60, () => call("/api/auth/register", { method: "POST", body: { email: "", displayName: "", password: "" }, from: signupIp }));
  const signupBlocked = await call("/api/auth/register", { method: "POST", body: { email: email("carla"), displayName: "Prueba Carla", password: password() }, from: signupIp });
  const signupElsewhere = await call("/api/auth/register", { method: "POST", body: { email: email("dario"), displayName: "Prueba Dario", password: password() }, from: ip() });
  expect("registro: 60 intentos desde una IP, el siguiente responde 429", signups.every((status) => status === 400) && signupBlocked.status === 429, `${signupBlocked.status} · ${signupBlocked.error}`);
  expect("registro: otra IP crea su cuenta", signupElsewhere.status === 201, signupElsewhere.status);

  // Gym invite codes: misses count per IP, and per account when joining.
  const owner = await call("/api/auth/login", { method: "POST", body: { email: email("bruno"), password: brunoPassword } });
  const { data: { gym } } = await call("/api/gyms", { method: "POST", body: { name: `Limites ${RUN.slice(-4)}` }, cookie: owner.cookie });
  const goodIp = ip();
  const previews = await repeat(25, () => call(`/api/gyms/invite?code=${gym.inviteCode}`, { from: goodIp }));
  expect("invitación: los códigos correctos no cuentan", previews.every((status) => status === 200), previews.at(-1));
  const guessIp = ip();
  const guesses = await repeat(20, (index) => call(`/api/gyms/invite?code=${index % 2 ? "ZZZZZZZZ" : "malo"}`, { from: guessIp }));
  const guessBlocked = await call(`/api/gyms/invite?code=${gym.inviteCode}`, { from: guessIp });
  expect("invitación: 20 códigos fallidos desde una IP, el siguiente responde 429", guesses.every((status) => status === 404 || status === 400) && guessBlocked.status === 429, `${guesses.slice(0, 2)} · ${guessBlocked.status}`);
  const joinFromGuessIp = await call("/api/gyms/join", { method: "POST", body: { code: gym.inviteCode }, from: guessIp, cookie: signupElsewhere.cookie });
  expect("unirse: la misma IP también queda bloqueada", joinFromGuessIp.status === 429, joinFromGuessIp.status);

  const joins = await repeat(10, () => call("/api/gyms/join", { method: "POST", body: { code: "ZZZZZZZZ" }, cookie: signupElsewhere.cookie }));
  const joinBlocked = await call("/api/gyms/join", { method: "POST", body: { code: gym.inviteCode }, cookie: signupElsewhere.cookie });
  const carla = await call("/api/auth/register", { method: "POST", body: { email: email("elena"), displayName: "Prueba Elena", password: password() } });
  const joinOther = await call("/api/gyms/join", { method: "POST", body: { code: gym.inviteCode }, cookie: carla.cookie });
  expect("unirse: 10 códigos fallidos bloquean la cuenta", joins.every((status) => status === 404) && joinBlocked.status === 429, `${joins.at(-1)} · ${joinBlocked.status}`);
  expect("unirse: otra cuenta se une con el código correcto", joinOther.status === 200 && joinOther.data.gym?.id === gym.id, joinOther.status);

  // Once the window ends, the blocked email and IP can try again.
  d1("UPDATE rate_limits SET window_start = datetime('now', '-61 minutes')");
  const later = await call("/api/auth/login", { method: "POST", body: { email: email("ana"), password: anaPassword }, from: scanner });
  const laterSignup = await call("/api/auth/register", { method: "POST", body: { email: email("felix"), displayName: "Prueba Felix", password: password() }, from: signupIp });
  expect("al terminar la ventana se vuelve a poder entrar y registrarse", later.status === 200 && laterSignup.status === 201, `${later.status} · ${laterSignup.status}`);
} finally {
  cleanup();
}
console.log(failures ? `RESULTADO: ${failures} caso(s) fallan` : "RESULTADO: todos los casos pasan");
process.exit(failures ? 1 : 0);
