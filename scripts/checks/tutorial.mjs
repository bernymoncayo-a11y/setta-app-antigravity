// Check, in a real 60 fps browser at a phone viewport: which
// animations and transitions run on each interaction after the render rewrite.
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const APP = process.env.SETTA_URL || "http://127.0.0.1:8787/";
const PORT = 9349;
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
const profile = mkdtempSync(join(tmpdir(), "setta-tutorial-check-"));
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
    await post("/api/auth/register", "POST", { email: "local-tutorial-" + hex(4) + "@example.test", displayName: "Prueba Movimiento", password: hex(16) });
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
    const waitReady = async () => { for (let i = 0; i < 20; i += 1) { if (document.querySelector(".tour-layer.ready")) return i * 50; await sleep(50); } return -1; };
    const out = { steps: [] };
    const workoutsBefore = (await (await fetch("/api/workouts")).json()).workouts.length;
    document.querySelector(".mobile-nav [data-tab=train]").click(); await sleep(300);
    document.querySelector(".choice").click(); await sleep(300);
    const name = document.querySelector("[data-train=name]"); name.value = "Borrador en curso"; name.dispatchEvent(new Event("input", { bubbles: true }));
    document.querySelector("[data-action=continue-exercises]").click(); await sleep(300);
    const exercise = document.querySelector("[data-exercise=exercise]"); exercise.value = "Curl"; exercise.dispatchEvent(new Event("input", { bubbles: true }));
    document.querySelector("[data-action=profile]").click(); await sleep(400);
    document.querySelector("[data-action=show-tutorial]").click();
    for (let i = 0; i < 12; i += 1) {
      const readyAfter = await waitReady();
      await sleep(120);
      const layer = document.querySelector(".tour-layer");
      const spot = layer.querySelector(".tour-spotlight").getBoundingClientRect();
      const card = layer.querySelector(".tour-card").getBoundingClientRect();
      const nav = document.querySelector(".mobile-nav").getBoundingClientRect();
      out.steps.push({
        label: layer.querySelector(".section-label").textContent + " " + layer.querySelector("h2").textContent,
        readyAfter,
        spot: Math.round(spot.width) + "x" + Math.round(spot.height),
        spotVisible: spot.width > 20 && spot.height > 20 && spot.top >= 0 && spot.bottom <= innerHeight,
        cardVisible: card.top >= 0 && card.bottom <= innerHeight && card.left >= 0 && card.right <= innerWidth,
        cardClearOfSpot: card.bottom <= spot.top || card.top >= spot.bottom,
        cardClearOfNav: card.bottom <= nav.top,
        sample: Boolean(document.querySelector(".view-shell > .notice")),
      });
      if (i === 5) { document.querySelector("[data-action=previous-tutorial]").click(); await waitReady(); await sleep(120); document.querySelector("[data-action=next-tutorial]").click(); await waitReady(); await sleep(120); }
      document.querySelector("[data-action=next-tutorial]").click();
      await sleep(60);
    }
    await sleep(900);
    out.after = {
      tutorialClosed: !document.querySelector(".tour-layer"),
      tab: document.querySelector("#view").dataset.view,
      title: document.querySelector(".page-title").textContent,
      exercise: document.querySelector("[data-exercise=exercise]")?.value,
      workoutsUnchanged: (await (await fetch("/api/workouts")).json()).workouts.length === workoutsBefore,
      completed: Boolean((await (await fetch("/api/training-profile")).json()).profile.navigationTutorialCompletedAt),
    };
    return JSON.stringify(out);
  `));

  expect("el tutorial tiene 12 pasos con rutinas guardadas", result.steps.length === 12 && result.steps[11].label.startsWith("GUÍA · 12/12"));
  for (const step of result.steps) {
    const ok = step.readyAfter >= 0 && step.spotVisible && step.cardVisible && step.cardClearOfSpot && step.cardClearOfNav;
    expect(step.label, ok, "listo en " + step.readyAfter + " ms, foco " + step.spot + (ok ? "" : " " + JSON.stringify(step)));
  }
  expect("las vistas de ejemplo avisan de que no se guardan", result.steps.filter((step) => step.sample).length === 4, result.steps.filter((step) => step.sample).length);
  expect("al terminar restaura la pestaña y el borrador en curso", result.after.tutorialClosed && result.after.tab === "train" && result.after.title === "Borrador en curso" && result.after.exercise === "Curl", JSON.stringify(result.after));
  expect("la sesión de ejemplo no se escribe en la base", result.after.workoutsUnchanged);
  expect("la guía queda marcada como completada", result.after.completed);
  expect("sin errores en consola", consoleErrors.filter((text) => !/401|Unauthorized/.test(text)).length === 0, consoleErrors.filter((text) => !/401|Unauthorized/.test(text)).join(" || "));

  await evaluate(`await fetch("/api/auth/logout", { method: "POST" });`);
} finally {
  socket.close();
  browser.kill();
}
console.log(failures ? `RESULTADO: ${failures} comprobacion(es) fallan` : "RESULTADO: todas las comprobaciones pasan");
process.exit(failures ? 1 : 0);
