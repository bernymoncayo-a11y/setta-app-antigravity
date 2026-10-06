// Check, in a real 60 fps browser at a phone viewport: which
// animations and transitions run on each interaction after the render rewrite.
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const APP = process.env.SETTA_URL || "http://127.0.0.1:8787/";
const PORT = 9348;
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
const profile = mkdtempSync(join(tmpdir(), "setta-motion-check-"));
const browser = spawn(browserPath, [
  "--headless=new", ...(process.platform === "linux" ? ["--no-sandbox"] : []), `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`,
  "--no-first-run", "--no-default-browser-check", "--disable-extensions", "about:blank",
], { stdio: "ignore" });

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let target;
for (let attempt = 0; attempt < 40 && !target; attempt += 1) {
  await sleep(250);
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
  const reply = await send("Runtime.evaluate", { expression: `(async () => { ${expression} })()`, awaitPromise: true, returnByValue: true });
  if (reply.result?.exceptionDetails) throw new Error(reply.result.exceptionDetails.exception?.description ?? JSON.stringify(reply.result.exceptionDetails));
  return reply.result?.result?.value;
};

let failures = 0;
const expect = (label, ok, detail = "") => { if (!ok) failures += 1; console.log(`${ok ? "OK   " : "FALLA"} ${label}${detail !== "" ? ` -> ${detail}` : ""}`); };

try {
  await send("Runtime.enable");
  await send("Log.enable");
  await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 3, mobile: true });
  await send("Page.navigate", { url: APP });
  await sleep(2000);

  await evaluate(`
    const post = (path, method, body) => fetch(path, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const hex = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => b.toString(16).padStart(2, "0")).join("");
    await post("/api/auth/register", "POST", { email: "local-motion-" + hex(4) + "@example.test", displayName: "Prueba Movimiento", password: hex(16) });
    await post("/api/training-profile", "PUT", { age: 30, weightKg: 78.5, heightCm: 178, hasTrainedBefore: true, trainingMonths: 24, rirFamiliarity: "basic", primaryGoal: "hypertrophy", daysPerWeek: 4, sessionMinutes: 60, equipment: "commercial_gym", sleepHours: 7.5, hasLimitations: false, limitationsNote: "" });
    await post("/api/training-profile", "PATCH", { action: "complete_navigation_tutorial" });
    const day = (offset) => new Date(Date.now() - offset * 86400000).toISOString().slice(0, 10);
    for (const [offset, name, rir] of [[6, "Chest Day", 3], [3, "Back Day", 2], [1, "Chest Day", 1]]) {
      await post("/api/workouts", "POST", { name, workoutDate: day(offset), durationMinutes: 55, notes: "", saveToken: "seed-" + hex(6), sets: [{ exercise: "Press banca", muscleGroup: "Pecho", weight: 80, reps: 8, rir }, { exercise: "Remo", muscleGroup: "Espalda", weight: 60, reps: 10, rir }] });
    }
  `);
  await send("Page.reload");
  await sleep(2500);

  const result = JSON.parse(await evaluate(`
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const events = [];
    const describe = (node) => node.className && typeof node.className === "string" ? "." + node.className.trim().split(/\\s+/)[0] : node.nodeName.toLowerCase();
    for (const type of ["animationstart", "transitionstart"]) {
      document.addEventListener(type, (event) => events.push(type.replace("start", "") + ":" + describe(event.target) + ":" + (event.animationName || event.propertyName)), true);
    }
    const take = async (ms = 700) => { await sleep(ms); return events.splice(0); };
    const count = (list, needle) => list.filter((entry) => entry.includes(needle)).length;
    const frames = async (ms) => { let n = 0; const end = performance.now() + ms; await new Promise((resolve) => { const tick = () => { n += 1; performance.now() < end ? requestAnimationFrame(tick) : resolve(); }; requestAnimationFrame(tick); }); return Math.round(n / (ms / 1000)); };
    const out = {};
    await take(200);

    out.fpsIdle = await frames(500);
    const nav = document.querySelector(".mobile-nav");
    const header = document.querySelector(".app-header");
    document.querySelector(".mobile-nav [data-tab=progress]").click();
    const fpsPromise = frames(500);
    const tab = await take();
    out.fpsDuringTab = await fpsPromise;
    out.tab = { navTransform: count(tab, "transition:.nav-liquid:transform"), navReplayed: count(tab, "animation:.mobile-nav"), viewIn: count(tab, ":view-in"), sameNav: document.querySelector(".mobile-nav") === nav, sameHeader: document.querySelector(".app-header") === header };

    const marker = document.querySelector(".rir-scale span");
    [...document.querySelectorAll(".rir-progress-card .routine-switcher button")].find((b) => !b.classList.contains("active")).click();
    const routine = await take();
    out.routine = { viewIn: count(routine, ":view-in"), markerMoved: count(routine, "transition:SPAN:left") + count(routine, ":left"), sameMarker: document.querySelector(".rir-scale span") === marker, navReplayed: count(routine, "animation:.mobile-nav") };

    document.querySelector(".mobile-nav [data-tab=train]").click();
    await take();
    document.querySelector(".routine-card").click();
    await take();
    document.querySelector("[data-rating=energyLevel][data-value='5']").click();
    const rating = await take();
    out.rating = { viewIn: count(rating, ":view-in"), navReplayed: count(rating, "animation:.mobile-nav"), buttonTransition: count(rating, "transition:BUTTON") + count(rating, "transition:button"), all: rating.slice(0, 6) };

    document.querySelector("[data-action=apply-routine]").click();
    await take();
    const bar = document.querySelector(".progress-line span");
    document.querySelector("[data-action=add-set]").click();
    const addSet = await take();
    out.addSet = { viewIn: count(addSet, ":view-in"), rowIn: count(addSet, ".set-row:rise-in"), rows: document.querySelectorAll(".set-row").length };
    document.querySelector("[data-action=next-exercise]").click();
    const nextExercise = await take();
    out.nextExercise = { bodyIn: count(nextExercise, ".exercise-body:view-in"), barWidth: count(nextExercise, ":width"), sameBar: document.querySelector(".progress-line span") === bar, pageIn: count(nextExercise, ".page-head:view-in") };
    document.querySelector("[data-action=cancel-train]").click();
    await take();

    document.querySelector(".mobile-nav [data-tab=dashboard]").click();
    await take();
    document.querySelector("[data-action=open-calendar]").click();
    const open = await take();
    out.sheetOpen = { sheetIn: count(open, ".modal:sheet-in"), backdropIn: count(open, ".modal-backdrop:fade-in"), viewIn: count(open, ":view-in") - count(open, ".calendar-grid:view-in"), rect: Math.round(document.querySelector(".modal").getBoundingClientRect().bottom) };
    document.querySelector("[data-action=close-modal]").click();
    await sleep(60);
    out.sheetClose = { leaving: document.querySelectorAll(".modal-backdrop.is-leaving").length, inert: document.querySelector(".modal-backdrop")?.inert };
    const close = await take(500);
    out.sheetClose.sheetOut = count(close, ".modal:sheet-out");
    out.sheetClose.removed = document.querySelectorAll(".modal-backdrop").length === 0;
    out.sheetClose.viewIn = count(close, ":view-in");
    out.scrollLocked = document.documentElement.classList.contains("has-sheet");
    return JSON.stringify(out);
  `));

  expect("cambio de pestaña: el indicador de la barra se desliza", result.tab.navTransform >= 1, result.tab.navTransform);
  expect("cambio de pestaña: la barra inferior y la cabecera no se recrean ni se reaniman", result.tab.sameNav && result.tab.sameHeader && result.tab.navReplayed === 0);
  expect("cambio de pestaña: la vista nueva entra animada", result.tab.viewIn >= 1, result.tab.viewIn);
  expect("cambio de rutina en Progreso: no se reanima la pantalla", result.routine.viewIn === 0 && result.routine.navReplayed === 0, result.routine.viewIn);
  expect("cambio de rutina en Progreso: el marcador se desliza en el mismo nodo", result.routine.sameMarker && result.routine.markerMoved >= 1, result.routine.markerMoved);
  expect("tocar una valoración 1-5: no se reanima la pantalla ni la barra", result.rating.viewIn === 0 && result.rating.navReplayed === 0, result.rating.all.join(" "));
  expect("añadir serie: solo entra la fila nueva", result.addSet.viewIn === 0 && result.addSet.rowIn === 1, `${result.addSet.rowIn} fila(s), ${result.addSet.rows} en total`);
  expect("siguiente ejercicio: entra el contenido y la barra de progreso avanza en el mismo nodo", result.nextExercise.bodyIn === 1 && result.nextExercise.sameBar && result.nextExercise.barWidth >= 1 && result.nextExercise.pageIn === 0);
  expect("abrir calendario: hoja inferior desde abajo con fondo atenuado", result.sheetOpen.sheetIn === 1 && result.sheetOpen.backdropIn === 1 && result.sheetOpen.rect === 844, `borde inferior en ${result.sheetOpen.rect}px`);
  expect("abrir calendario: la pantalla de fondo no se reanima", result.sheetOpen.viewIn === 0, result.sheetOpen.viewIn);
  expect("cerrar calendario: animación de salida y retirada del DOM", result.sheetClose.leaving === 1 && result.sheetClose.sheetOut === 1 && result.sheetClose.removed && result.sheetClose.viewIn === 0);
  expect("el bloqueo de scroll se libera al cerrar", result.scrollLocked === false);
  expect("fotogramas por segundo durante el cambio de pestaña", result.fpsDuringTab >= 50, `${result.fpsDuringTab} fps (en reposo ${result.fpsIdle})`);
  expect("sin errores en consola", consoleErrors.filter((text) => !/401|Unauthorized/.test(text)).length === 0, consoleErrors.filter((text) => !/401|Unauthorized/.test(text)).join(" || "));

  await evaluate(`await fetch("/api/auth/logout", { method: "POST" });`);
} finally {
  socket.close();
  browser.kill();
}
console.log(failures ? `RESULTADO: ${failures} comprobacion(es) fallan` : "RESULTADO: todas las comprobaciones pasan");
process.exit(failures ? 1 : 0);
