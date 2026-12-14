// Check of the paginated history against `wrangler dev` + the local D1: the API
// pages (cursor, no gaps or repeats, no other user's sessions, olderBests), and
// in a headless browser at a phone viewport, Historial loading older pages, the
// calendar loading an old month, and records weighed against sessions that are
// not loaded. Seeds 130 sessions: more than 100 used to break GET /api/workouts.
import { spawn, execFileSync } from "node:child_process";
import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";

const APP = (process.env.SETTA_URL || "http://127.0.0.1:8787/").replace(/\/?$/, "/");
const PORT = 9377;
const REPO = fileURLToPath(new URL("../..", import.meta.url));
const RUN = `${Date.now()}-${randomBytes(3).toString("hex")}`;
const TOTAL = 130;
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

function cleanup() {
  execFileSync(process.execPath, [`${REPO}/node_modules/wrangler/bin/wrangler.js`, "d1", "execute", "SETTA_DB", "--local", "--command", "DELETE FROM users WHERE email LIKE 'local-history-%@example.test'"], { cwd: REPO, stdio: "ignore" });
}

let failures = 0;
const expect = (label, ok, detail = "") => { if (!ok) failures += 1; console.log(`${ok ? "OK   " : "FALLA"} ${label}${detail !== "" ? ` -> ${detail}` : ""}`); };

async function account(name) {
  const credentials = { email: `local-history-${name}-${RUN}@example.test`, displayName: `Prueba ${name}`, password: randomBytes(18).toString("base64url") };
  const response = await fetch(`${APP}api/auth/register`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(credentials) });
  if (response.status !== 201) throw new Error(`register ${name} -> ${response.status}`);
  const cookie = response.headers.getSetCookie()[0].split(";")[0];
  const call = async (path, method = "GET", body) => {
    const reply = await fetch(`${APP}${path}`, { method, headers: { Cookie: cookie, Connection: "close", ...(body ? { "Content-Type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
    return { status: reply.status, data: await reply.json().catch(() => ({})) };
  };
  return { credentials, call };
}

const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Guayaquil" }).format(new Date());
const daysAgo = (days) => new Date(Date.parse(`${today}T12:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10);

cleanup();
const browser = spawn(browserPath, ["--headless=new", ...(process.platform === "linux" ? ["--no-sandbox"] : []), `--remote-debugging-port=${PORT}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), "setta-history-check-"))}`, "--no-first-run", "--no-default-browser-check", "--disable-extensions", "about:blank"], { stdio: "ignore" });
try {
  // One session a day, today back to 129 days ago. The oldest is the heaviest
  // press (100 kg); today's (70 kg) beats everything loaded but not that one.
  const ana = await account("ana");
  await ana.call("api/training-profile", "PUT", { age: 30, weightKg: 75, heightCm: 175, hasTrainedBefore: true, trainingMonths: 24, rirFamiliarity: "basic", primaryGoal: "strength", daysPerWeek: 4, sessionMinutes: 60, equipment: "commercial_gym", sleepHours: 7, hasLimitations: false, limitationsNote: "" });
  await ana.call("api/training-profile", "PATCH", { action: "complete_navigation_tutorial" });
  for (let day = TOTAL - 1; day >= 0; day -= 1) {
    const weight = day === TOTAL - 1 ? 100 : day === 0 ? 70 : 60;
    await ana.call("api/workouts", "POST", { name: "Pecho", workoutDate: daysAgo(day), durationMinutes: 45, saveToken: `history-${RUN}-${day}`, sets: [{ exercise: "Press banca", muscleGroup: "Pecho", weight, reps: 5, rir: 2 }] });
  }
  const beto = await account("beto");
  await beto.call("api/workouts", "POST", { name: "Beto", workoutDate: daysAgo(200), durationMinutes: 30, saveToken: `history-${RUN}-beto`, sets: [{ exercise: "Sentadilla", muscleGroup: "Piernas", weight: 80, reps: 5, rir: 2 }] });

  // API pages.
  const seen = [];
  let cursor = null;
  const pages = [];
  do {
    const page = await ana.call(`api/workouts?limit=60${cursor ? `&before=${encodeURIComponent(cursor)}` : ""}`);
    if (page.status !== 200) { expect("página del historial", false, page.status); break; }
    pages.push(page.data);
    seen.push(...page.data.workouts.map((workout) => workout.id));
    cursor = page.data.nextCursor;
  } while (cursor && pages.length < 10);
  expect(`más de 100 sesiones ya no rompen la carga (${TOTAL} sesiones)`, pages.length > 0 && pages[0].workouts.length === 60);
  expect("páginas de 60, 60 y 10", JSON.stringify(pages.map((page) => page.workouts.length)) === "[60,60,10]", pages.map((page) => page.workouts.length).join(","));
  expect("sin huecos ni repetidas", new Set(seen).size === TOTAL && seen.length === TOTAL, `${new Set(seen).size}/${seen.length}`);
  const dates = pages.flatMap((page) => page.workouts.map((workout) => workout.workoutDate));
  expect("de la más reciente a la más antigua", dates.every((date, index) => !index || dates[index - 1] >= date) && dates[0] === today && dates.at(-1) === daysAgo(TOTAL - 1));
  expect("cada sesión trae sus series", pages.every((page) => page.workouts.every((workout) => workout.sets.length === 1)));
  expect("olderBests: la marca vieja más alta", pages[0].olderBests["press-banca-barra"]?.best1rm > 110, JSON.stringify(pages[0].olderBests));
  expect("la última página no trae cursor ni olderBests", pages.at(-1).nextCursor === null && Object.keys(pages.at(-1).olderBests).length === 0);
  expect("cursor inválido", (await ana.call("api/workouts?before=nada")).status === 400);
  const leak = await beto.call(`api/workouts?before=${encodeURIComponent(pages[0].nextCursor)}`);
  expect("el cursor de otro socio no trae sus sesiones", leak.data.workouts?.length === 1 && leak.data.workouts[0].name === "Beto", JSON.stringify(leak.data.workouts?.map((workout) => workout.name)));
  expect("el límite se acota a 100", (await ana.call("api/workouts?limit=500")).data.workouts?.length === 100);

  // The app.
  let target;
  for (let attempt = 0; attempt < 40 && !target; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 250));
    try { target = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).find((item) => item.type === "page"); } catch { /* starting */ }
  }
  const socket = new WebSocket(target.webSocketDebuggerUrl);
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
    const reply = await send("Runtime.evaluate", { expression: `(async () => { const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); const text = (selector) => document.querySelector(selector)?.textContent.replace(/\\s+/g, " ").trim() ?? null; ${expression} })()`, awaitPromise: true, returnByValue: true });
    if (reply.result?.exceptionDetails) throw new Error(reply.result.exceptionDetails.exception?.description ?? JSON.stringify(reply.result.exceptionDetails));
    return reply.result?.result?.value;
  };
  await send("Runtime.enable");
  await send("Log.enable");
  await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await send("Page.navigate", { url: APP });
  await new Promise((resolve) => setTimeout(resolve, 1500));
  await evaluate(`await fetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(${JSON.stringify({ email: ana.credentials.email, password: ana.credentials.password })}) });`);
  await send("Page.navigate", { url: APP });
  await new Promise((resolve) => setTimeout(resolve, 2500));
  const result = JSON.parse(await evaluate(`
    const out = { signedIn: Boolean(document.querySelector(".mobile-nav")), insights: [...document.querySelectorAll(".insights li")].map((item) => item.textContent.trim()) };
    document.querySelector(".mobile-nav [data-tab=progress]").click();
    await sleep(700);
    out.tiles = [...document.querySelectorAll(".strength-card .rir-summary > div")].map((tile) => tile.textContent.replace(/\\s+/g, " ").trim());
    document.querySelector(".mobile-nav [data-tab=history]").click();
    await sleep(700);
    out.rows = [document.querySelectorAll(".list .list-item").length];
    out.button = text("[data-action=history-more]");
    for (let page = 0; page < 3 && document.querySelector("[data-action=history-more]"); page += 1) {
      document.querySelector("[data-action=history-more]").click();
      await sleep(1500);
      out.rows.push(document.querySelectorAll(".list .list-item").length);
    }
    out.buttonGone = !document.querySelector("[data-action=history-more]");
    out.overflow = document.documentElement.scrollWidth > innerWidth;
    return JSON.stringify(out);
  `));
  expect("la app abre con más de 100 sesiones", result.signedIn);
  expect("el Coach no anuncia un récord que una sesión no cargada supera", !result.insights.some((item) => /récord/i.test(item)), result.insights.join(" | "));
  expect("Progreso: el récord cuenta las sesiones no cargadas", result.tiles.some((tile) => tile.startsWith("TU RÉCORD") && tile.includes("116,7")), result.tiles.join(" | "));
  expect("Progreso: el cambio dice desde cuándo", result.tiles.some((tile) => /^DESDE \d/.test(tile)), result.tiles.join(" | "));
  expect("Historial: 60 sesiones y un botón para cargar más", result.rows[0] === 60 && /^Cargar sesiones anteriores al/.test(result.button || ""), `${result.rows[0]} · ${result.button}`);
  expect("Historial: cargar más hasta el final", JSON.stringify(result.rows) === "[60,120,130]" && result.buttonGone, result.rows.join(","));
  expect("sin desborde horizontal", !result.overflow);

  // A fresh load and the calendar four months back.
  await send("Page.navigate", { url: APP });
  await new Promise((resolve) => setTimeout(resolve, 2500));
  const month = daysAgo(TOTAL - 1).slice(0, 7);
  const calendar = JSON.parse(await evaluate(`
    document.querySelector("[data-action=open-calendar]").click();
    await sleep(500);
    const target = ${JSON.stringify(month)};
    for (let step = 0; step < 8 && !document.querySelector(\`.calendar-grid[data-key="month:\${target}"]\`); step += 1) {
      document.querySelector("[data-action=calendar-prev]").click();
      await sleep(1200);
    }
    await sleep(1500);
    return JSON.stringify({ month: document.querySelector(".calendar-grid")?.dataset.key, days: document.querySelectorAll(".calendar-grid .calendar-day i").length, fatal: document.body.innerText.includes("Necesitamos recargar") });
  `));
  const expectedDays = dates.filter((date) => date.startsWith(month)).length;
  expect("Calendario: un mes antiguo carga sus sesiones", calendar.month === `month:${month}` && calendar.days === expectedDays, `${calendar.days}/${expectedDays} en ${month}`);
  const errors = consoleErrors.filter((entry) => !/401|Unauthorized/.test(entry));
  expect("sin pantalla de error ni errores en consola", !calendar.fatal && errors.length === 0, errors.join(" || "));
  socket.close();
} finally {
  browser.kill();
  cleanup();
}
console.log(failures ? `RESULTADO: ${failures} comprobacion(es) fallan` : "RESULTADO: todas las comprobaciones pasan");
process.exit(failures ? 1 : 0);
