// Check of session expiry against `wrangler dev` + the local D1.
// Registers a throwaway account, rewrites its session's expires_at in several
// formats and reports whether /api/auth/me accepts it.
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";

const BASE = (process.env.SETTA_URL || "http://127.0.0.1:8787").replace(/\/$/, "");
const REPO = fileURLToPath(new URL("../..", import.meta.url));
const WRANGLER = `${REPO}/node_modules/wrangler/bin/wrangler.js`;

function d1(sql) {
  const out = execFileSync(
    process.execPath,
    [WRANGLER, "d1", "execute", "SETTA_DB", "--local", "--json", "--command", sql],
    { cwd: REPO, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
  );
  return JSON.parse(out)[0].results;
}

d1("DELETE FROM users WHERE email LIKE 'local-%@example.test'");

const email = `local-${Date.now()}-${randomBytes(3).toString("hex")}@example.test`;
const password = randomBytes(18).toString("base64url");

const registered = await fetch(`${BASE}/api/auth/register`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ email, displayName: "Prueba local", password }),
});
if (registered.status !== 201) throw new Error(`register -> ${registered.status}`);
const setCookie = registered.headers.getSetCookie()[0];
const cookie = setCookie.split(";")[0];
console.log("cookie attrs :", setCookie.split(";").slice(1).map((part) => part.trim()).join("; "));

// The dev server drops idle keep-alive sockets while `wrangler d1 execute` runs.
const me = async () => {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return (await fetch(`${BASE}/api/auth/me`, { headers: { Cookie: cookie, Connection: "close" } })).status;
    } catch (error) {
      if (attempt >= 3) throw error;
    }
  }
};

const [session] = d1(
  `SELECT s.id, s.expires_at, CURRENT_TIMESTAMP AS now FROM sessions s JOIN users u ON u.id = s.user_id WHERE u.email = '${email}'`,
);
console.log("stored value :", session.expires_at);
console.log("db now (UTC) :", session.now);

const cases = [
  ["nueva, sin tocar", null, 200],
  ["ISO, vencida hoy 00:00 UTC", "strftime('%Y-%m-%dT00:00:00.000Z','now')", 401],
  ["ISO, vencida hace 1 min", "strftime('%Y-%m-%dT%H:%M:%fZ','now','-1 minute')", 401],
  ["ISO, vence en 1 min", "strftime('%Y-%m-%dT%H:%M:%fZ','now','+1 minute')", 200],
  ["ISO, vence en 30 dias", "strftime('%Y-%m-%dT%H:%M:%fZ','now','+30 days')", 200],
  ["SQLite, vencida hoy 00:00 UTC", "strftime('%Y-%m-%d 00:00:00.000','now')", 401],
  ["SQLite, vencida hace 1 min", "strftime('%Y-%m-%d %H:%M:%f','now','-1 minute')", 401],
  ["SQLite, vence en 1 min", "strftime('%Y-%m-%d %H:%M:%f','now','+1 minute')", 200],
  ["SQLite, vence en 30 dias", "strftime('%Y-%m-%d %H:%M:%f','now','+30 days')", 200],
  ["texto invalido", "'no-es-una-fecha'", 401],
];

let failures = 0;
for (const [label, expression, expected] of cases) {
  let value = session.expires_at;
  if (expression) {
    d1(`UPDATE sessions SET expires_at = ${expression} WHERE id = ${session.id}`);
    [{ expires_at: value }] = d1(`SELECT expires_at FROM sessions WHERE id = ${session.id}`);
  }
  const actual = await me();
  const ok = actual === expected;
  if (!ok) failures += 1;
  console.log(`${ok ? "OK  " : "FALLA"} ${label.padEnd(30)} ${String(value).padEnd(26)} esperado ${expected} obtenido ${actual}`);
}

d1(`DELETE FROM users WHERE email = '${email}'`);
const [{ left }] = d1(`SELECT COUNT(*) AS left FROM sessions WHERE id = ${session.id}`);
console.log(`limpieza     : usuario de prueba borrado, sesiones restantes ${left}`);
console.log(failures ? `RESULTADO: ${failures} caso(s) fallan` : "RESULTADO: todos los casos pasan");
process.exit(failures ? 1 : 0);
