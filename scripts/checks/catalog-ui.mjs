// Check in a headless browser at a phone viewport: exercise catalog,
// "last time" with the Coach suggestion, records and the progress cards.
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const APP = process.env.SETTA_URL || "http://127.0.0.1:8787/";
const PORT = 9351;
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
const browser = spawn(browserPath, ["--headless=new", ...(process.platform === "linux" ? ["--no-sandbox"] : []), `--remote-debugging-port=${PORT}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), "setta-catalog-check-"))}`, "--no-first-run", "--no-default-browser-check", "--disable-extensions", "about:blank"], { stdio: "ignore" });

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

  const api = JSON.parse(await evaluate(`
    const post = (path, method, body) => fetch(path, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const hex = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => b.toString(16).padStart(2, "0")).join("");
    await post("/api/auth/register", "POST", { email: "local-catalog-" + hex(4) + "@example.test", displayName: "Prueba Catalogo", password: hex(16) });
    await post("/api/training-profile", "PUT", { age: 30, weightKg: 78.5, heightCm: 178, hasTrainedBefore: true, trainingMonths: 24, rirFamiliarity: "basic", primaryGoal: "hypertrophy", daysPerWeek: 4, sessionMinutes: 60, equipment: "commercial_gym", sleepHours: 7.5, hasLimitations: false, limitationsNote: "" });
    await post("/api/training-profile", "PATCH", { action: "complete_navigation_tutorial" });
    const day = (offset) => { const d = new Date(Date.now() - offset * 86400000); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
    const plan = [[23, 77.5, 8, 3], [16, 80, 8, 3], [9, 80, 9, 2], [3, 82.5, 8, 2]];
    let last;
    for (const [offset, weight, reps, rir] of plan) {
      const response = await post("/api/workouts", "POST", { name: "Chest Day", workoutDate: day(offset), durationMinutes: 55, notes: "", saveToken: "seed-" + hex(6), sets: [
        { exercise: "Press banca", muscleGroup: "Pecho", weight, reps, rir },
        { exercise: "press de banca", muscleGroup: "Pecho", weight, reps: reps - 1, rir: Math.max(0, rir - 1) },
        { exercise: "Elevaciones laterales", muscleGroup: "Pecho", weight: 10, reps: 12, rir: 2 },
        { exercise: "Jalon raro del gimnasio", muscleGroup: "Espalda", weight: 50, reps: 10, rir: 2 },
      ] });
      last = await response.json();
    }
    return JSON.stringify({ slugs: last.workout.sets.map((set) => set.exerciseSlug) });
  `));
  expect("la API enlaza alias y variantes con el catálogo", api.slugs[0] === "press-banca-barra" && api.slugs[1] === "press-banca-barra" && api.slugs[2] === "elevaciones-laterales-mancuernas" && api.slugs[3] === null, api.slugs.join(", "));

  await send("Page.reload");
  await sleep(2500);

  const result = JSON.parse(await evaluate(`
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const click = (selector) => document.querySelector(selector).click();
    const type = (element, value) => { element.focus(); element.value = value; element.dispatchEvent(new Event("input", { bubbles: true })); };
    const text = (selector) => document.querySelector(selector)?.textContent.replace(/\\s+/g, " ").trim() ?? null;
    const out = {};

    out.insights = [...document.querySelectorAll(".insights li")].map((item) => item.textContent.trim());

    click(".mobile-nav [data-tab=progress]"); await sleep(600);
    out.strength = {
      chips: [...document.querySelectorAll(".strength-card .routine-switcher button")].map((b) => b.textContent),
      tiles: [...document.querySelectorAll(".strength-card .rir-summary strong")].map((s) => s.textContent),
      points: document.querySelectorAll(".strength-chart .sc-dot").length,
      line: Boolean(document.querySelector(".strength-chart polyline")),
      range: text(".chart-range"),
    };
    out.volume = [...document.querySelectorAll(".volume-row")].map((row) => row.querySelector("span").textContent + ":" + row.querySelector("strong").textContent + "/" + row.querySelector("small").textContent);
    const chart = document.querySelector(".strength-chart");
    [...document.querySelectorAll(".strength-card .routine-switcher button")].find((b) => b.textContent.startsWith("Elevaciones")).click(); await sleep(500);
    out.switchExercise = { active: text(".strength-card .routine-switcher .active"), tiles: [...document.querySelectorAll(".strength-card .rir-summary strong")].map((s) => s.textContent), sameChart: document.querySelector(".strength-chart") === chart };
    out.rirCardStillThere = Boolean(document.querySelector(".rir-progress-card .routine-switcher"));
    out.overflow = document.documentElement.scrollWidth > innerWidth;

    click(".mobile-nav [data-tab=train]"); await sleep(500);
    click(".choice"); await sleep(500);
    const count = document.querySelector("[data-train=exerciseCount]"); count.value = "2"; count.dispatchEvent(new Event("input", { bubbles: true }));
    type(document.querySelector("[data-train=name]"), "Sesion catalogo");
    click("[data-action=continue-exercises]"); await sleep(500);
    const input = document.querySelector("[data-exercise=exercise]");
    type(input, "press b"); await sleep(200);
    out.suggest = { items: [...document.querySelectorAll(".exercise-suggestions strong")].map((s) => s.textContent), focusKept: document.activeElement === input, sameInput: document.querySelector("[data-exercise=exercise]") === input, typed: input.value };
    click(".exercise-suggestions button"); await sleep(300);
    out.pick = { name: document.querySelector("[data-exercise=exercise]").value, group: document.querySelector("[data-exercise=muscleGroup]").value, focus: document.activeElement?.dataset?.set, closed: !document.querySelector(".exercise-suggestions"), lastTime: text(".last-time small"), lastSets: text(".last-time strong"), coach: text(".last-time p") };
    click("[data-action=apply-coach]"); await sleep(300);
    out.applied = { sets: [...document.querySelectorAll(".set-row")].map((row) => [...row.querySelectorAll("input")].map((i) => i.value).join("x")), note: text(".coach-note"), lastTimeGone: !document.querySelector(".last-time"), pill: text(".exercise-card .pill") };
    click("[data-action=next-exercise]"); await sleep(500);
    const second = document.querySelector("[data-exercise=exercise]");
    type(second, "Elevaciones laterales"); await sleep(200);
    out.alias = { group: document.querySelector("[data-exercise=muscleGroup]").value, lastTime: text(".last-time strong") };
    type(document.querySelector("[data-set=weight]"), "12"); type(document.querySelector("[data-set=reps]"), "12"); await sleep(200);
    document.querySelector("[data-set=reps]").blur();
    out.beforeSave = { save: Boolean(document.querySelector(".save-panel")) };
    click("[data-action=save-workout]"); await sleep(1500);
    out.saved = { toast: document.querySelector("#toast").textContent, tab: document.querySelector("#view").dataset.view, insights: [...document.querySelectorAll(".insights li")].map((item) => item.textContent.trim()) };
    const workouts = (await (await fetch("/api/workouts")).json()).workouts;
    out.savedSlugs = workouts[0].sets.map((set) => set.exerciseSlug + ":" + set.muscleGroup);

    click(".mobile-nav [data-tab=train]"); await sleep(500);
    [...document.querySelectorAll(".routine-card")].find((card) => card.textContent.includes("Chest Day")).click(); await sleep(500);
    click("[data-action=apply-routine]"); await sleep(500);
    out.repeat = { note: text(".coach-note"), sets: [...document.querySelectorAll(".set-row")].map((row) => [...row.querySelectorAll("input")].map((i) => i.value).join("x")), exercise: document.querySelector("[data-exercise=exercise]").value };
    click("[data-action=cancel-train]"); await sleep(400);
    [...document.querySelectorAll(".routine-card")].find((card) => card.textContent.includes("Chest Day")).click(); await sleep(500);
    click("[data-rating=energyLevel][data-value='1']"); await sleep(200);
    click("[data-action=apply-routine]"); await sleep(500);
    out.hold = { note: text(".coach-note"), sets: [...document.querySelectorAll(".set-row")].map((row) => [...row.querySelectorAll("input")].map((i) => i.value).join("x")) };
    click("[data-action=cancel-train]"); await sleep(300);
    out.fatal = document.body.innerText.includes("Necesitamos recargar");
    await fetch("/api/auth/logout", { method: "POST" });
    return JSON.stringify(out);
  `));

  expect("Panel: el Coach lista avisos de la semana", result.insights.length >= 1, result.insights.join(" | "));
  expect("Progreso: tarjeta de fuerza con nombres del catálogo", result.strength.chips[0] === "Press de banca con barra" && result.strength.chips.includes("Jalon raro del gimnasio"), result.strength.chips.join(", "));
  expect("Progreso: 1RM estimado, récord y cambio", result.strength.tiles.length === 3 && result.strength.tiles[0].startsWith("104,5") && result.strength.tiles[2] === "+6%", result.strength.tiles.join(" | "));
  expect("Progreso: gráfico con un punto por sesión", result.strength.points === 4 && result.strength.line, `${result.strength.points} puntos · ${result.strength.range}`);
  expect("Progreso: cambiar de ejercicio actualiza sin recrear el gráfico", result.switchExercise.active.startsWith("Elevaciones") && result.switchExercise.sameChart, result.switchExercise.tiles.join(" | "));
  expect("Volumen: las elevaciones laterales cuentan como Hombros aunque se guardaron como Pecho", result.volume.some((row) => row.startsWith("Hombros:")), result.volume.join(" | "));
  expect("Progreso: sigue la tarjeta de RIR por rutina y no hay desborde horizontal", result.rirCardStillThere && !result.overflow);
  expect("Registro: sugerencias al escribir, sin perder el foco", result.suggest.items[0] === "Press de banca con barra" && result.suggest.focusKept && result.suggest.sameInput && result.suggest.typed === "press b", result.suggest.items.join(", "));
  expect("Registro: elegir una sugerencia pone nombre y grupo, y lleva al peso", result.pick.name === "Press de banca con barra" && result.pick.group === "Pecho" && result.pick.focus === "weight" && result.pick.closed);
  expect("Registro: muestra la última vez y la sugerencia del Coach", Boolean(result.pick.lastTime) && result.pick.lastSets.includes("82,5 kg × 8"), `${result.pick.lastTime} · ${result.pick.lastSets} · ${result.pick.coach}`);
  expect("Registro: Aplicar rellena las series con el plan del Coach", result.applied.sets[0] === "82.5x9x2" && result.applied.sets[1] === "82.5x8x1" && result.applied.lastTimeGone && Boolean(result.applied.note), `${result.applied.sets.join(" , ")} · ${result.applied.note}`);
  expect("Registro: un alias escrito a mano corrige el grupo muscular", result.alias.group === "Hombros", `${result.alias.group} · última vez ${result.alias.lastTime}`);
  expect("Guardar: avisa del récord nuevo", result.beforeSave.save && /récord/i.test(result.saved.toast) && result.saved.tab === "dashboard", result.saved.toast);
  expect("Guardar: las series quedan enlazadas al catálogo", result.savedSlugs[0].startsWith("press-banca-barra") && result.savedSlugs.at(-1) === "elevaciones-laterales-mancuernas:Hombros", result.savedSlugs.join(", "));
  expect("Panel tras guardar: el Coach menciona el récord de la semana", result.saved.insights.some((item) => /récord/i.test(item)), result.saved.insights.join(" | "));
  expect("Repetir rutina: el Coach explica la progresión de cada ejercicio", Boolean(result.repeat.note) && result.repeat.sets.length >= 1, `${result.repeat.exercise}: ${result.repeat.sets.join(" , ")} · ${result.repeat.note}`);
  expect("Repetir rutina con poca energía: mantiene la carga", /mantenemos/i.test(result.hold.note || "") && result.hold.sets[0] === result.repeat.sets[0].replace(/x(\d+)x/, (m, reps) => `x${Number(reps) - 1}x`), `${result.hold.sets.join(" , ")} · ${result.hold.note}`);
  expect("sin pantalla de error ni errores en consola", !result.fatal && consoleErrors.filter((entry) => !/401|Unauthorized/.test(entry)).length === 0, consoleErrors.filter((entry) => !/401|Unauthorized/.test(entry)).join(" || "));
} finally {
  socket.close();
  browser.kill();
}
console.log(failures ? `RESULTADO: ${failures} comprobacion(es) fallan` : "RESULTADO: todas las comprobaciones pasan");
process.exit(failures ? 1 : 0);
