// Check in a headless browser at a phone viewport: the rest timer between sets.
// Quick durations, the countdown above the bottom bar, only its node updating
// each second, surviving a tab change, the saved preference and the end toast.
// SETTA_SCREENSHOTS=<dir> saves the editor with the countdown running.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const APP = process.env.SETTA_URL || "http://127.0.0.1:8787/";
const PORT = 9361;
const SHOTS = process.env.SETTA_SCREENSHOTS;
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
const browser = spawn(browserPath, ["--headless=new", ...(process.platform === "linux" ? ["--no-sandbox"] : []), `--remote-debugging-port=${PORT}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), "setta-rest-check-"))}`, "--no-first-run", "--no-default-browser-check", "--disable-extensions", "about:blank"], { stdio: "ignore" });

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
    await post("/api/auth/register", "POST", { email: "local-rest-" + hex(4) + "@example.test", displayName: "Prueba Descanso", password: hex(16) });
    await post("/api/training-profile", "PUT", { age: 30, weightKg: 78.5, heightCm: 178, hasTrainedBefore: true, trainingMonths: 24, rirFamiliarity: "basic", primaryGoal: "hypertrophy", daysPerWeek: 4, sessionMinutes: 60, equipment: "commercial_gym", sleepHours: 7.5, hasLimitations: false, limitationsNote: "" });
    await post("/api/training-profile", "PATCH", { action: "complete_navigation_tutorial" });
  `);
  await send("Page.reload");
  await sleep(2500);

  const helpers = `
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const click = (selector) => document.querySelector(selector).click();
    const type = (element, value) => { element.focus(); element.value = value; element.dispatchEvent(new Event("input", { bubbles: true })); };
    const text = (selector) => document.querySelector(selector)?.textContent.replace(/\\s+/g, " ").trim() ?? null;
  `;
  await evaluate(`${helpers}
    const out = window.checkOut = {};
    navigator.vibrate = (pattern) => { out.vibrated = pattern; return true; };

    click(".mobile-nav [data-tab=train]"); await sleep(500);
    click(".choice"); await sleep(500);
    type(document.querySelector("[data-train=name]"), "Sesion descanso");
    click("[data-action=continue-exercises]"); await sleep(500);
    out.choices = [...document.querySelectorAll(".rest-choices button")].map((b) => b.textContent + (b.classList.contains("active") ? "*" : ""));
    out.noTimerYet = !document.querySelector(".rest-timer");
    click(".rest-choices [data-seconds='120']"); await sleep(400);
    const timer = document.querySelector(".rest-timer");
    const clock = timer.querySelector(".rest-clock");
    const nav = document.querySelector(".mobile-nav").getBoundingClientRect();
    const box = timer.getBoundingClientRect();
    out.start = { clock: clock.textContent, aboveNav: box.bottom <= nav.top, inside: box.left >= 0 && box.right <= innerWidth, overflow: document.documentElement.scrollWidth > innerWidth };
    document.querySelector(".rest-choices").scrollIntoView({ block: "center" });
  `);
  if (SHOTS) {
    mkdirSync(SHOTS, { recursive: true });
    const { result: image } = await send("Page.captureScreenshot", { format: "png" });
    writeFileSync(join(SHOTS, "descanso.png"), Buffer.from(image.data, "base64"));
  }
  const result = JSON.parse(await evaluate(`${helpers}
    const out = window.checkOut;
    const timer = document.querySelector(".rest-timer");
    const clock = timer.querySelector(".rest-clock");
    const weight = document.querySelector("[data-set=weight]");
    type(weight, "40");
    let mutations = 0;
    const observer = new MutationObserver((list) => { for (const m of list) if (!timer.contains(m.target)) mutations += 1; });
    observer.observe(document.querySelector("#app"), { subtree: true, childList: true, attributes: true, characterData: true });
    await sleep(2200);
    observer.disconnect();
    out.tick = { clock: clock.textContent, outsideMutations: mutations, focusKept: document.activeElement === weight, sameTimer: document.querySelector(".rest-timer") === timer, bar: Number(getComputedStyle(timer.querySelector(".rest-bar")).getPropertyValue("--rest-left")) };
    click("[data-action=rest-extend]"); await sleep(200);
    out.extended = text(".rest-clock");
    click(".mobile-nav [data-tab=progress]"); await sleep(600);
    out.otherTab = { visible: Boolean(document.querySelector(".rest-timer")), same: document.querySelector(".rest-timer") === timer, clock: text(".rest-clock") };
    click(".mobile-nav [data-tab=train]"); await sleep(500);
    out.draftKept = document.querySelector("[data-set=weight]")?.value;
    out.preference = [...document.querySelectorAll(".rest-choices button.active")].map((b) => b.dataset.seconds);
    click("[data-action=rest-stop]"); await sleep(400);
    out.stopped = !document.querySelector(".rest-timer") && !document.documentElement.classList.contains("has-rest");

    // A rest that ended while the app was in the background ends on return.
    click(".rest-choices [data-seconds='60']"); await sleep(300);
    const shifted = Date.now();
    const realNow = Date.now;
    Date.now = () => realNow() + 61000;
    document.dispatchEvent(new Event("visibilitychange"));
    await sleep(400);
    out.finished = { gone: !document.querySelector(".rest-timer"), toast: text("#toast"), vibrated: out.vibrated };
    Date.now = realNow;

    const workoutsBefore = (await (await fetch("/api/workouts")).json()).workouts.length;
    out.savedNothing = workoutsBefore === 0;
    out.draftHasNoTimer = !/rest|endsAt/.test(Object.keys(localStorage).filter((k) => k.startsWith("setta-workout-draft")).map((k) => localStorage.getItem(k)).join(""));
    out.prefKey = Object.keys(localStorage).filter((k) => k.startsWith("setta-rest:")).map((k) => k + "=" + localStorage.getItem(k));

    click("[data-action=cancel-train]"); await sleep(300);
    click(".avatar"); await sleep(500);
    click("[data-action=show-tutorial]"); await sleep(600);
    for (let step = 0; step < 12 && !document.querySelector(".exercise-card"); step += 1) { click("[data-action=next-tutorial]"); await sleep(500); }
    out.tutorial = { editor: Boolean(document.querySelector(".exercise-card")), choices: Boolean(document.querySelector(".rest-choices")) };
    click("[data-action=skip-tutorial]"); await sleep(500);
    out.fatal = document.body.innerText.includes("Necesitamos recargar");
    await fetch("/api/auth/logout", { method: "POST" });
    return JSON.stringify(out);
  `));

  expect("Registro: duraciones 1:00, 1:30, 2:00 y 3:00, con 1:30 por defecto", result.choices.join(",") === "1:00,1:30*,2:00,3:00" && result.noTimerYet, result.choices.join(","));
  expect("Descanso: arranca en 2:00 sobre la barra inferior, sin desborde", result.start.clock === "2:00" && result.start.aboveNav && result.start.inside && !result.start.overflow, JSON.stringify(result.start));
  expect("Descanso: cada segundo cambia solo su nodo y el foco sigue en el peso", /^1:5[6-8]$/.test(result.tick.clock) && result.tick.outsideMutations === 0 && result.tick.focusKept && result.tick.sameTimer && result.tick.bar < 1, JSON.stringify(result.tick));
  expect("Descanso: +15 s suma tiempo", /^2:1[1-3]$/.test(result.extended), result.extended);
  expect("Descanso: sigue contando en otra pestaña", result.otherTab.visible && result.otherTab.same, JSON.stringify(result.otherTab));
  expect("Descanso: el borrador se conserva y la duración elegida queda como preferida", result.draftKept === "40" && result.preference.join() === "120", `${result.draftKept} · ${result.preference}`);
  expect("Descanso: terminar a mano lo quita", result.stopped);
  expect("Descanso: al volver tras acabar, toast y vibración", result.finished.gone && /Descanso terminado/.test(result.finished.toast) && Array.isArray(result.finished.vibrated), JSON.stringify(result.finished));
  expect("Descanso: no se guarda en la base ni en el borrador; la preferencia va por usuario", result.savedNothing && result.draftHasNoTimer && result.prefKey.length === 1 && /^setta-rest:\d+=60$/.test(result.prefKey[0]), result.prefKey.join());
  expect("Tutorial: el registro de ejemplo no muestra el temporizador", result.tutorial.editor && !result.tutorial.choices, JSON.stringify(result.tutorial));
  expect("sin pantalla de error ni errores en consola", !result.fatal && consoleErrors.filter((entry) => !/401|Unauthorized/.test(entry)).length === 0, consoleErrors.filter((entry) => !/401|Unauthorized/.test(entry)).join(" || "));
} finally {
  socket.close();
  browser.kill();
}
console.log(failures ? `RESULTADO: ${failures} comprobacion(es) fallan` : "RESULTADO: todas las comprobaciones pasan");
process.exit(failures ? 1 : 0);
