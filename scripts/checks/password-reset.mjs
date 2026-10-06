// Check of password recovery against `npm run dev` + the local D1. A stand-in
// mail server on 127.0.0.1:8789 (where `npm run dev` points MAIL_API_URL)
// receives what the Worker would send to the mail provider, so the link is
// read from the mail itself. First through the API, then in a headless
// browser at a phone viewport. SETTA_SCREENSHOTS=<dir> saves each screen.
import { execFileSync, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const BASE = (process.env.SETTA_URL || "http://127.0.0.1:8787").replace(/\/$/, "");
const REPO = fileURLToPath(new URL("../..", import.meta.url));
const WRANGLER = `${REPO}/node_modules/wrangler/bin/wrangler.js`;
const RUN = `${Date.now()}-${randomBytes(3).toString("hex")}`;
const MAIL_PORT = 8789;
const DEBUG_PORT = 9373;
const SHOTS = process.env.SETTA_SCREENSHOTS;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function d1(sql) {
  const out = execFileSync(process.execPath, [WRANGLER, "d1", "execute", "SETTA_DB", "--local", "--json", "--command", sql], {
    cwd: REPO, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"],
  });
  return JSON.parse(out)[0].results;
}

function cleanup() {
  d1("DELETE FROM users WHERE email LIKE 'local-reset-%@example.test'");
  d1("DELETE FROM rate_limits");
}

let failures = 0;
const expect = (label, ok, detail = "") => {
  if (!ok) failures += 1;
  console.log(`${ok ? "OK   " : "FALLA"} ${label}${detail !== "" ? ` -> ${detail}` : ""}`);
};

// The stand-in for the mail provider: keeps every request it gets.
const inbox = [];
const mailServer = createServer((request, response) => {
  let raw = "";
  request.on("data", (chunk) => { raw += chunk; });
  request.on("end", () => {
    let body = {};
    try { body = JSON.parse(raw); } catch { /* kept as an empty mail */ }
    inbox.push({ method: request.method, path: request.url, authorization: request.headers.authorization, type: request.headers["content-type"], body });
    response.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({ id: `local-${inbox.length}` }));
  });
});
await new Promise((resolve, reject) => mailServer.once("error", reject).listen(MAIL_PORT, "127.0.0.1", resolve));

const mailsTo = (address) => inbox.filter((mail) => mail.body.to?.[0] === address);
async function nextMail(address, seen = 0) {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    if (mailsTo(address).length > seen) return mailsTo(address).at(-1);
    await sleep(100);
  }
  return null;
}
const linkOf = (mail) => mail?.body.text?.match(/https?:\/\/\S+/)?.[0] || "";
const tokenOf = (mail) => (linkOf(mail) ? new URL(linkOf(mail)).searchParams.get("reset") : null);

const ip = () => `198.51.100.${randomBytes(1)[0]}-${RUN}-${randomBytes(2).toString("hex")}`;
async function call(path, { method = "GET", body, from, cookie } = {}) {
  // The dev server drops idle keep-alive sockets while `wrangler d1 execute` runs.
  for (let attempt = 0; ; attempt += 1) {
    try {
      const response = await fetch(`${BASE}${path}`, {
        method,
        headers: { Connection: "close", ...(body ? { "Content-Type": "application/json" } : {}), ...(from ? { "CF-Connecting-IP": from } : {}), ...(cookie ? { Cookie: cookie } : {}) },
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = await response.json().catch(() => ({}));
      return { status: response.status, retryAfter: response.headers.get("Retry-After"), error: data.error, data, cookie: response.headers.getSetCookie()[0]?.split(";")[0] };
    } catch (error) {
      if (attempt >= 3) throw error;
    }
  }
}
const email = (name) => `local-reset-${name}-${RUN}@example.test`;
const password = () => randomBytes(18).toString("base64url");
const forgot = (address, from) => call("/api/auth/password/forgot", { method: "POST", body: { email: address }, from });
const reset = (token, newPassword, from) => call("/api/auth/password/reset", { method: "POST", body: { token, password: newPassword }, from });
const login = (address, secret) => call("/api/auth/login", { method: "POST", body: { email: address, password: secret } });
const register = (address, name, secret) => call("/api/auth/register", { method: "POST", body: { email: address, displayName: name, password: secret } });
async function repeat(times, request) {
  const statuses = [];
  for (let index = 0; index < times; index += 1) statuses.push((await request(index)).status);
  return statuses;
}

let browser;
let socket;
cleanup();
try {
  // The sign-in screen learns from /api/auth/me whether recovery is on.
  const signedOut = await call("/api/auth/me");
  expect("sin sesión, /api/auth/me avisa de que la recuperación está activa", signedOut.status === 401 && signedOut.data.passwordRecovery === true, `${signedOut.status} · ${JSON.stringify(signedOut.data)}`);

  // Asking for the link: same answer with and without an account.
  const ana = email("ana");
  const anaOld = password();
  const anaAccount = await register(ana, "<b>Ana</b> Prueba", anaOld);
  const signedIn = await call("/api/auth/me", { cookie: anaAccount.cookie });
  const unknown = await forgot(email("nadie"));
  const first = await forgot(ana.toUpperCase());
  const firstMail = await nextMail(ana);
  await sleep(400);
  expect("con sesión, /api/auth/me también lo dice", signedIn.status === 200 && signedIn.data.passwordRecovery === true && signedIn.data.user?.email === ana, signedIn.status);
  expect("pedir el enlace responde igual con cuenta y sin cuenta", unknown.status === 200 && first.status === 200 && JSON.stringify(unknown.data) === JSON.stringify(first.data), `${unknown.status} ${JSON.stringify(unknown.data)} · ${first.status} ${JSON.stringify(first.data)}`);
  expect("solo la cuenta que existe recibe correo", Boolean(firstMail) && mailsTo(email("nadie")).length === 0, `${mailsTo(ana).length} · ${mailsTo(email("nadie")).length}`);
  expect("el correo sale por la API del proveedor con la clave y el remitente configurados", firstMail?.method === "POST" && firstMail.path === "/emails" && firstMail.authorization === "Bearer local-dev" && /json/.test(firstMail.type) && firstMail.body.from === "no-reply@example.test" && /contraseña/.test(firstMail.body.subject), `${firstMail?.method} ${firstMail?.path} · ${firstMail?.authorization} · ${firstMail?.body.from} · ${firstMail?.body.subject}`);
  const firstToken = tokenOf(firstMail);
  expect("el enlace apunta a esta misma app, en el texto y en el HTML", new URL(linkOf(firstMail)).origin === new URL(BASE).origin && firstToken?.length >= 43 && firstMail.body.html.includes(`href="${linkOf(firstMail)}"`), linkOf(firstMail).replace(firstToken, "<token>"));
  expect("el nombre va escapado en el HTML del correo", firstMail.body.html.includes("Hola, &lt;b&gt;Ana&lt;/b&gt;.") && !firstMail.body.html.includes("<b>Ana"), firstMail.body.html.match(/Hola,[^.]*/)?.[0]);
  const [stored] = d1(`SELECT r.token_hash, CAST(ROUND((julianday(r.expires_at) - julianday('now')) * 1440) AS INTEGER) AS minutes FROM password_resets r JOIN users u ON u.id = r.user_id WHERE u.email = '${ana}'`);
  expect("la base guarda el hash del token y 60 minutos de validez", stored && stored.token_hash !== firstToken && stored.minutes >= 59 && stored.minutes <= 60, `${stored?.minutes} min`);

  // A newer link replaces the older one.
  await forgot(ana);
  const secondToken = tokenOf(await nextMail(ana, 1));
  const stale = await reset(firstToken, password());
  expect("un enlace nuevo anula el anterior", secondToken && secondToken !== firstToken && stale.status === 400 && /ya no sirve/.test(stale.error), `${stale.status} · ${stale.error}`);

  // A password that is too short does not use the link up.
  const short = await reset(secondToken, "corta");
  expect("una contraseña corta se rechaza sin gastar el enlace", short.status === 400 && /10 caracteres/.test(short.error), `${short.status} · ${short.error}`);

  const anaNew = password();
  const done = await reset(secondToken, anaNew);
  const oldSession = await call("/api/auth/me", { cookie: anaAccount.cookie });
  const newSession = await call("/api/auth/me", { cookie: done.cookie });
  expect("cambiar la contraseña devuelve la cuenta y abre sesión", done.status === 200 && done.data.user?.email === ana && Boolean(done.cookie), `${done.status} · ${done.data.user?.email}`);
  expect("las sesiones anteriores se cierran y la nueva funciona", oldSession.status === 401 && newSession.status === 200, `${oldSession.status} · ${newSession.status}`);
  const oldLogin = await login(ana, anaOld);
  const newLogin = await login(ana, anaNew);
  expect("la contraseña vieja ya no entra y la nueva sí", oldLogin.status === 401 && newLogin.status === 200, `${oldLogin.status} · ${newLogin.status}`);
  const reused = await reset(secondToken, password());
  const [{ left }] = d1(`SELECT COUNT(*) AS left FROM password_resets r JOIN users u ON u.id = r.user_id WHERE u.email = '${ana}'`);
  expect("el enlace sirve una sola vez y no deja rastro en la base", reused.status === 400 && left === 0, `${reused.status} · filas ${left}`);

  // An expired link.
  await forgot(ana);
  const thirdToken = tokenOf(await nextMail(ana, 2));
  d1(`UPDATE password_resets SET expires_at = strftime('%Y-%m-%d %H:%M:%f', 'now', '-1 minute') WHERE user_id = (SELECT id FROM users WHERE email = '${ana}')`);
  const expired = await reset(thirdToken, password());
  const stillNew = await login(ana, anaNew);
  expect("un enlace caducado no cambia la contraseña", Boolean(thirdToken) && expired.status === 400 && stillNew.status === 200, `${expired.status} · ${stillNew.status}`);

  // Limits: three links per email in an hour, whether or not it has an account.
  const fourth = await forgot(ana);
  const strangers = await repeat(3, () => forgot(email("fantasma")));
  const strangerBlocked = await forgot(email("fantasma"));
  expect("el cuarto enlace para un correo en una hora responde 429", fourth.status === 429 && Number(fourth.retryAfter) > 3000 && /Demasiados intentos/.test(fourth.error) && mailsTo(ana).length === 3, `${fourth.status} · Retry-After ${fourth.retryAfter} · correos ${mailsTo(ana).length}`);
  expect("un correo sin cuenta se limita igual, así que el 429 no delata nada", strangers.every((status) => status === 200) && strangerBlocked.status === 429, `${strangers} · ${strangerBlocked.status}`);
  const office = ip();
  const fromOffice = await repeat(30, (index) => forgot(email(`socio${index}`), office));
  const officeBlocked = await forgot(email("socio-mas"), office);
  const elsewhere = await forgot(email("socio-mas"), ip());
  expect("30 solicitudes desde una IP, la siguiente responde 429; desde otra IP sigue", fromOffice.every((status) => status === 200) && officeBlocked.status === 429 && elsewhere.status === 200, `${officeBlocked.status} · ${elsewhere.status}`);
  const invalidEmail = await forgot("esto no es un correo");
  expect("un correo mal escrito se rechaza", invalidEmail.status === 400, `${invalidEmail.status} · ${invalidEmail.error}`);

  // A sign-in blocked by wrong passwords opens again after the reset.
  const bruno = email("bruno");
  await register(bruno, "Bruno Prueba", password());
  await repeat(5, () => login(bruno, "contrasena-mala"));
  const locked = await login(bruno, "contrasena-mala");
  await forgot(bruno);
  const brunoNew = password();
  const brunoReset = await reset(tokenOf(await nextMail(bruno)), brunoNew);
  const unlocked = await login(bruno, brunoNew);
  expect("un acceso bloqueado por fallos se abre al cambiar la contraseña", locked.status === 429 && brunoReset.status === 200 && unlocked.status === 200, `${locked.status} · ${brunoReset.status} · ${unlocked.status}`);

  // Guessing tokens from one IP.
  const guesser = ip();
  const guesses = await repeat(20, () => reset(randomBytes(32).toString("base64url"), password(), guesser));
  const guessBlocked = await reset(randomBytes(32).toString("base64url"), password(), guesser);
  const otherGuess = await reset(randomBytes(32).toString("base64url"), password(), ip());
  expect("20 enlaces inventados desde una IP, el siguiente responde 429", guesses.every((status) => status === 400) && guessBlocked.status === 429 && otherGuess.status === 400, `${guessBlocked.status} · ${otherGuess.status}`);

  // The same flow on the screen.
  d1("DELETE FROM rate_limits");
  const carla = email("carla");
  const carlaNew = password();
  await register(carla, "Carla Prueba", password());

  const browserPath = [
    process.env.SETTA_BROWSER,
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  ].find((path) => path && existsSync(path));
  if (!browserPath) throw new Error("No Chromium browser found. Set SETTA_BROWSER to a Chrome, Chromium or Edge binary.");
  browser = spawn(browserPath, ["--headless=new", ...(process.platform === "linux" ? ["--no-sandbox"] : []), `--remote-debugging-port=${DEBUG_PORT}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), "setta-reset-check-"))}`, "--no-first-run", "--no-default-browser-check", "--disable-extensions", "about:blank"], { stdio: "ignore" });
  let target;
  for (let attempt = 0; attempt < 40 && !target; attempt += 1) {
    await sleep(250);
    try { target = (await (await fetch(`http://127.0.0.1:${DEBUG_PORT}/json`)).json()).find((item) => item.type === "page"); } catch { /* starting */ }
  }
  socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  let nextId = 0;
  const pending = new Map();
  const consoleErrors = [];
  socket.onmessage = (event) => {
    const data = JSON.parse(event.data);
    if (data.id && pending.has(data.id)) { pending.get(data.id)(data); pending.delete(data.id); }
    if (data.method === "Log.entryAdded" && data.params.entry.level === "error") consoleErrors.push(data.params.entry.text);
    if (data.method === "Runtime.exceptionThrown") consoleErrors.push(data.params.exceptionDetails.exception?.description || data.params.exceptionDetails.text);
  };
  const send = (method, params = {}) => new Promise((resolve) => { const id = (nextId += 1); pending.set(id, resolve); socket.send(JSON.stringify({ id, method, params })); });
  const evaluate = async (expression) => {
    const reply = await send("Runtime.evaluate", { expression: `(async () => {
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const type = (element, value) => { element.focus(); element.value = value; element.dispatchEvent(new Event("input", { bubbles: true })); };
      const text = (selector) => document.querySelector(selector)?.textContent.replace(/\\s+/g, " ").trim() ?? null;
      const has = (selector) => Boolean(document.querySelector(selector));
      const submit = () => document.querySelector("#auth-form button[type=submit]").click();
      const out = {};
      ${expression}
      out.overflow = document.documentElement.scrollWidth > innerWidth;
      return JSON.stringify(out);
    })()`, awaitPromise: true, returnByValue: true });
    if (reply.result?.exceptionDetails) throw new Error(reply.result.exceptionDetails.exception?.description ?? JSON.stringify(reply.result.exceptionDetails));
    return JSON.parse(reply.result?.result?.value);
  };
  const shot = async (name) => {
    if (!SHOTS) return;
    mkdirSync(SHOTS, { recursive: true });
    const { result } = await send("Page.captureScreenshot", { format: "png" });
    writeFileSync(join(SHOTS, `${name}.png`), Buffer.from(result.data, "base64"));
  };

  await send("Runtime.enable");
  await send("Log.enable");
  await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 3, mobile: true });
  await send("Page.navigate", { url: `${BASE}/` });
  await sleep(2200);
  await shot("00-entrar");

  const asking = await evaluate(`
    out.login = { forgot: text("[data-auth-mode=forgot]"), tabs: has(".auth-tabs") };
    type(document.querySelector("#auth-form [name=email]"), ${JSON.stringify(carla)});
    document.querySelector("[data-auth-mode=forgot]").click(); await sleep(500);
    out.forgot = { title: text(".auth-card h1"), tabs: has(".auth-tabs"), email: document.querySelector("#auth-form [name=email]").value, fields: document.querySelectorAll("#auth-form input").length, back: text(".auth-back") };
  `);
  await shot("01-recuperar-acceso");
  const sent = await evaluate(`
    submit(); await sleep(1500);
    out.notice = text(".auth-sent");
    out.form = has("#auth-form");
  `);
  await shot("02-revisa-tu-correo");
  expect("Entrar ofrece «¿Olvidaste tu contraseña?»", asking.login.forgot === "¿Olvidaste tu contraseña?" && asking.login.tabs, JSON.stringify(asking.login));
  expect("Recuperar: una sola casilla con el correo ya escrito, sin las pestañas", asking.forgot.title === "Recupera tu acceso." && !asking.forgot.tabs && asking.forgot.email === carla && asking.forgot.fields === 1 && /Volver a entrar/.test(asking.forgot.back) && !asking.overflow, JSON.stringify(asking.forgot));
  expect("Al enviarlo, la tarjeta dice que revise el correo", /Revisa tu correo/.test(sent.notice) && sent.notice.includes(carla) && !sent.form && !sent.overflow, sent.notice);

  const carlaMail = await nextMail(carla);
  expect("el correo llega a quien lo pidió desde la pantalla", Boolean(carlaMail), mailsTo(carla).length);
  await send("Page.navigate", { url: linkOf(carlaMail) });
  await sleep(2500);
  const choosing = await evaluate(`
    out.title = text(".auth-card h1");
    out.fields = [...document.querySelectorAll("#auth-form input")].map((input) => input.name + ":" + input.type + ":" + input.autocomplete);
    out.tabs = has(".auth-tabs");
    out.search = location.search;
    type(document.querySelector("[name=password]"), ${JSON.stringify(carlaNew)});
    type(document.querySelector("[name=confirm]"), "otra-cosa-distinta");
  `);
  await shot("03-contrasena-nueva");
  const saved = await evaluate(`
    submit(); await sleep(500);
    out.mismatch = text("#toast");
    type(document.querySelector("[name=confirm]"), ${JSON.stringify(carlaNew)});
    submit(); await sleep(2500);
    out.inside = has(".app-header");
    out.toast = text("#toast");
    out.me = (await (await fetch("/api/auth/me")).json()).user?.email;
    out.fatal = document.body.innerText.includes("Necesitamos recargar");
    await fetch("/api/auth/logout", { method: "POST" });
  `);
  const carlaLogin = await login(carla, carlaNew);
  expect("El enlace abre «Elige tu contraseña nueva» y el token sale de la dirección", choosing.title === "Elige tu contraseña nueva." && choosing.fields.join() === "password:password:new-password,confirm:password:new-password" && !choosing.tabs && choosing.search === "" && !choosing.overflow, JSON.stringify(choosing));
  expect("Si las dos contraseñas no coinciden, avisa y no envía", /no coinciden/.test(saved.mismatch), saved.mismatch);
  expect("Al guardarla entra en la app con su cuenta", saved.inside && saved.me === carla && /Contraseña actualizada/.test(saved.toast) && !saved.fatal, `${saved.me} · ${saved.toast}`);
  expect("La contraseña elegida en la pantalla es la que entra", carlaLogin.status === 200, carlaLogin.status);

  // A link that no longer works.
  await send("Page.navigate", { url: `${BASE}/?reset=enlace-que-no-existe` });
  await sleep(2500);
  const dead = await evaluate(`
    type(document.querySelector("[name=password]"), ${JSON.stringify(carlaNew)});
    type(document.querySelector("[name=confirm]"), ${JSON.stringify(carlaNew)});
    submit(); await sleep(1200);
    out.toast = text("#toast");
    out.still = text(".auth-card h1");
    [...document.querySelectorAll(".auth-back button")].find((button) => button.textContent.includes("Pedir otro enlace")).click(); await sleep(500);
    out.after = text(".auth-card h1");
    document.querySelector("[data-auth-mode=login]").click(); await sleep(500);
    out.back = { title: text(".auth-card h1"), tabs: has(".auth-tabs"), forgot: has("[data-auth-mode=forgot]") };
  `);
  expect("Un enlace que ya no sirve lo dice y deja pedir otro", /ya no sirve/.test(dead.toast) && dead.still === "Elige tu contraseña nueva." && dead.after === "Recupera tu acceso." && dead.back.tabs && dead.back.forgot, JSON.stringify(dead));

  // Backing out of a link returns to the session this browser already had.
  await evaluate(`await fetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: ${JSON.stringify(carla)}, password: ${JSON.stringify(carlaNew)} }) });`);
  await send("Page.navigate", { url: `${BASE}/?reset=enlace-que-no-existe` });
  await sleep(2500);
  const withSession = await evaluate(`
    out.title = text(".auth-card h1");
    // The click reloads the page, so it waits for this answer to leave first.
    setTimeout(() => document.querySelector(".auth-back [data-auth-mode=login]").click(), 100);
  `);
  await sleep(3000);
  const returned = await evaluate(`
    out.inside = has(".app-header");
    out.search = location.search;
    await fetch("/api/auth/logout", { method: "POST" });
  `);
  expect("Con sesión abierta, el enlace pide la contraseña y «Volver» regresa a la app", withSession.title === "Elige tu contraseña nueva." && returned.inside && returned.search === "", `${withSession.title} · ${JSON.stringify(returned)}`);

  // The 400 is the made-up link rejected on purpose above.
  const unexpected = consoleErrors.filter((entry) => !/401|Unauthorized|status of 400/.test(entry));
  expect("sin errores en consola", unexpected.length === 0, unexpected.join(" || "));
} finally {
  socket?.close();
  browser?.kill();
  mailServer.close();
  cleanup();
}
console.log(failures ? `RESULTADO: ${failures} comprobacion(es) fallan` : "RESULTADO: todas las comprobaciones pasan");
process.exit(failures ? 1 : 0);
