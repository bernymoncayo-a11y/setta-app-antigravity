// Check in a headless browser at a phone viewport: weights in pounds. The
// profile preference, typing and reading pounds while the database keeps
// kilograms, the Coach steps in pounds, editing back exactly as typed,
// Progress, the gym's records, and switching back to kilos.
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const APP = process.env.SETTA_URL || "http://127.0.0.1:8787/";
const PORT = 9371;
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
const browser = spawn(browserPath, ["--headless=new", ...(process.platform === "linux" ? ["--no-sandbox"] : []), `--remote-debugging-port=${PORT}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), "setta-units-check-"))}`, "--no-first-run", "--no-default-browser-check", "--disable-extensions", "about:blank"], { stdio: "ignore" });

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

  const LB = 0.45359237;
  const seed = JSON.parse(await evaluate(`
    const LB = ${LB};
    const post = (path, method, body) => fetch(path, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const hex = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => b.toString(16).padStart(2, "0")).join("");
    const day = (offset) => { const d = new Date(Date.now() - offset * 86400000); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
    const profile = { age: 30, weightKg: 160 * LB, heightCm: 178, hasTrainedBefore: true, trainingMonths: 24, rirFamiliarity: "basic", primaryGoal: "hypertrophy", daysPerWeek: 4, sessionMinutes: 60, equipment: "commercial_gym", sleepHours: 7.5, hasLimitations: false, limitationsNote: "" };
    const out = {};
    const owner = { email: "local-units-" + hex(4) + "@example.test", password: hex(16) };
    // A member with a record this week, in a gym the pounds user owns.
    await post("/api/auth/register", "POST", { ...owner, displayName: "Dueno Libras" });
    const { gym } = await (await post("/api/gyms", "POST", { name: "Libras " + hex(2) })).json();
    await post("/api/auth/logout", "POST");
    await post("/api/auth/register", "POST", { email: "local-units-member-" + hex(4) + "@example.test", displayName: "Socia Kilos", password: hex(16) });
    await post("/api/training-profile", "PUT", { ...profile, weightKg: 60 });
    await post("/api/gyms/join", "POST", { code: gym.inviteCode });
    for (const [offset, weight] of [[30, 100], [0, 110]]) await post("/api/workouts", "POST", { name: "Pierna", workoutDate: day(offset), durationMinutes: 50, notes: "", saveToken: "seed-" + hex(6), sets: [{ exercise: "Sentadilla", muscleGroup: "Piernas", weight, reps: 1, rir: 1 }] });
    await post("/api/auth/logout", "POST");
    await post("/api/auth/login", "POST", owner);

    out.badUnit = (await post("/api/training-profile", "PUT", { ...profile, weightUnit: "stone" })).status;
    out.defaultUnit = (await (await post("/api/training-profile", "PUT", profile)).json()).profile.weightUnit;
    const saved = (await (await post("/api/training-profile", "PUT", { ...profile, weightUnit: "lb" })).json()).profile;
    out.profile = { unit: saved.weightUnit, weightKg: saved.weightKg };
    await post("/api/training-profile", "PATCH", { action: "complete_navigation_tutorial" });
    // Last time: 135 lb x 8 with 4 in reserve, and 20 lb lateral raises.
    await post("/api/workouts", "POST", { name: "Pecho", workoutDate: day(3), durationMinutes: 55, notes: "", saveToken: "seed-" + hex(6), sets: [
      { exercise: "Press banca", muscleGroup: "Pecho", weight: 135 * LB, reps: 8, rir: 4 },
      { exercise: "Elevaciones laterales", muscleGroup: "Hombros", weight: 20 * LB, reps: 12, rir: 4 },
    ] });
    return JSON.stringify(out);
  `));
  expect("API: rechaza una unidad desconocida y usa kilos por defecto", seed.badUnit === 400 && seed.defaultUnit === "kg", `${seed.badUnit} · ${seed.defaultUnit}`);
  expect("API: guarda la preferencia en libras y el peso en kilos", seed.profile.unit === "lb" && Math.abs(seed.profile.weightKg - 160 * LB) < 1e-9, JSON.stringify(seed.profile));

  await send("Page.reload");
  await sleep(2500);

  const result = JSON.parse(await evaluate(`
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const click = (selector) => document.querySelector(selector).click();
    const type = (element, value) => { element.focus(); element.value = value; element.dispatchEvent(new Event("input", { bubbles: true })); };
    const text = (selector) => document.querySelector(selector)?.textContent.replace(/\\s+/g, " ").trim() ?? null;
    const sets = () => [...document.querySelectorAll(".set-row")].map((row) => [...row.querySelectorAll("input")].map((i) => i.value).join("x"));
    const out = {};

    click(".mobile-nav [data-tab=train]"); await sleep(500);
    [...document.querySelectorAll(".routine-card")].find((card) => card.textContent.includes("Pecho")).click(); await sleep(500);
    click("[data-action=apply-routine]"); await sleep(500);
    out.repeat = { label: text(".set-row label.field"), first: sets(), note: text(".coach-note") };
    click("[data-action=next-exercise]"); await sleep(400);
    out.repeat.second = sets();
    click("[data-action=cancel-train]"); await sleep(400);

    click(".choice"); await sleep(500);
    const count = document.querySelector("[data-train=exerciseCount]"); count.value = "1"; count.dispatchEvent(new Event("input", { bubbles: true }));
    type(document.querySelector("[data-train=name]"), "Sesion libras");
    click("[data-action=continue-exercises]"); await sleep(500);
    type(document.querySelector("[data-exercise=exercise]"), "Press banca"); await sleep(300);
    out.lastTime = text(".last-time strong");
    click("[data-action=apply-coach]"); await sleep(300);
    out.applied = sets();
    type(document.querySelector("[data-set=weight]"), "142,5");
    type(document.querySelector("[data-set=reps]"), "8");
    type(document.querySelector("[data-set=rir]"), "2"); await sleep(200);
    click("[data-action=save-workout]"); await sleep(1500);
    const workouts = (await (await fetch("/api/workouts")).json()).workouts;
    const saved = workouts.find((w) => w.name === "Sesion libras");
    out.savedKg = saved.sets.map((set) => set.weight);

    click(".mobile-nav [data-tab=history]"); await sleep(500);
    document.querySelector("[data-key='workout:" + saved.id + "'] [data-action=edit-workout]").click(); await sleep(500);
    click("[data-action=continue-exercises]"); await sleep(500);
    out.edit = sets();
    click("[data-action=cancel-train]"); await sleep(400);

    click(".mobile-nav [data-tab=progress]"); await sleep(600);
    out.strength = [...document.querySelectorAll(".strength-card .rir-summary strong")].map((s) => s.textContent);

    click(".mobile-nav [data-tab=gym]"); await sleep(1500);
    out.records = [...document.querySelectorAll(".record-row .record-value strong")].map((s) => s.textContent);

    click(".avatar"); await sleep(500);
    out.summary = text(".profile-summary");
    // Start a session in pounds, then switch the profile to kilos.
    click("[data-action=close-modal]"); await sleep(400);
    click(".mobile-nav [data-tab=train]"); await sleep(400);
    click(".choice"); await sleep(400);
    click("[data-action=continue-exercises]"); await sleep(400);
    type(document.querySelector("[data-set=weight]"), "100"); await sleep(100);
    click(".avatar"); await sleep(500);
    click("[data-action=edit-profile]"); await sleep(500);
    out.editField = { label: text("[data-profile=weight]")?.length, value: document.querySelector("[data-profile=weight]").value, active: text(".unit-switch .active") };
    click("[data-action=profile-unit][data-unit=kg]"); await sleep(300);
    out.switched = { value: document.querySelector("[data-profile=weight]").value, label: document.querySelector("[data-profile=weight]").closest("label").firstChild.textContent };
    for (let step = 0; step < 4; step += 1) { document.querySelector("#profile-form button[type=submit]").click(); await sleep(700); }
    out.kgProfile = (await (await fetch("/api/training-profile")).json()).profile;
    out.kgSummary = text(".profile-summary");
    click("[data-action=close-modal]"); await sleep(400);
    out.kgDraft = { label: text(".set-row label.field"), weight: document.querySelector("[data-set=weight]").value };
    out.overflow = document.documentElement.scrollWidth > innerWidth;
    click("[data-action=cancel-train]"); await sleep(300);
    out.fatal = document.body.innerText.includes("Necesitamos recargar");
    await fetch("/api/auth/logout", { method: "POST" });
    return JSON.stringify(out);
  `));

  expect("Coach en libras: +5 lb desde 45 lb y +2,5 lb por debajo", result.repeat.label === "Lb" && result.repeat.first[0] === "140x8x4" && result.repeat.second[0] === "22.5x12x4", `${result.repeat.first} · ${result.repeat.second} · ${result.repeat.note}`);
  expect("Registro: la última vez se lee en libras", result.lastTime === "135 lb × 8", result.lastTime);
  expect("Registro: Aplicar propone 140 lb", result.applied[0] === "140x8x4", result.applied.join(","));
  expect("Guardar: la base recibe kilos", Math.abs(result.savedKg[0] - 142.5 * LB) < 1e-6, result.savedKg.join(","));
  expect("Editar: el peso escrito en libras vuelve igual", result.edit[0] === "142.5x8x2", result.edit.join(","));
  expect("Progreso: fuerza y récord en libras", result.strength.length === 3 && result.strength[0].endsWith("lb"), result.strength.join(" | "));
  expect("Gimnasio: los récords se leen en libras", result.records.length === 1 && result.records[0] === "242,5 lb", result.records.join(","));
  expect("Perfil: el peso corporal y la unidad en libras", /160 lb/.test(result.summary) && /libras/.test(result.summary), result.summary);
  expect("Perfil: al pasar a kilos el peso escrito se convierte", result.editField.value === "160" && result.editField.active === "Libras" && result.switched.value === "72.6" && /kg/.test(result.switched.label), `${JSON.stringify(result.editField)} · ${JSON.stringify(result.switched)}`);
  expect("Perfil en kilos: se guarda y se lee en kilos", result.kgProfile.weightUnit === "kg" && Math.abs(result.kgProfile.weightKg - 72.6) < 1e-9 && /72,6 kg/.test(result.kgSummary), `${result.kgProfile.weightUnit} ${result.kgProfile.weightKg} · ${result.kgSummary}`);
  expect("La sesión en curso pasa a kilos sin cambiar su carga", result.kgDraft.label === "Kg" && result.kgDraft.weight === "45.36" && !result.overflow, JSON.stringify(result.kgDraft));
  // The 400 is the unknown unit rejected on purpose above.
  const unexpected = consoleErrors.filter((entry) => !/401|Unauthorized|status of 400/.test(entry));
  expect("sin pantalla de error ni errores en consola", !result.fatal && unexpected.length === 0, unexpected.join(" || "));
} finally {
  socket.close();
  browser.kill();
}
console.log(failures ? `RESULTADO: ${failures} comprobacion(es) fallan` : "RESULTADO: todas las comprobaciones pasan");
process.exit(failures ? 1 : 0);
