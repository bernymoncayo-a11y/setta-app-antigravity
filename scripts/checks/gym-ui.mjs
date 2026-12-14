// Check in a headless browser at a phone viewport: joining a gym from an invite
// link, the owner's gym tab (panel, people at risk, records, QR, roles), a
// routine built from the catalog and assigned, the gym's brand color, and the
// member running the routine. SETTA_SCREENSHOTS=<dir> saves
// a capture of each screen.
import { spawn, execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";

const APP = (process.env.SETTA_URL || "http://127.0.0.1:8787/").replace(/\/?$/, "/");
const PORT = 9353;
const SHOTS = process.env.SETTA_SCREENSHOTS;
const REPO = fileURLToPath(new URL("../..", import.meta.url));
const RUN = `${Date.now()}-${randomBytes(3).toString("hex")}`;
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
  for (const sql of [
    "DELETE FROM gyms WHERE id IN (SELECT gm.gym_id FROM gym_members gm JOIN users u ON u.id = gm.user_id WHERE u.email LIKE 'local-gymui-%@example.test')",
    "DELETE FROM users WHERE email LIKE 'local-gymui-%@example.test' OR email = 'local-admin-setta@example.test'",
    "DELETE FROM setta_market",
  ]) {
    execFileSync(process.execPath, [`${REPO}/node_modules/wrangler/bin/wrangler.js`, "d1", "execute", "SETTA_DB", "--local", "--command", sql], { cwd: REPO, stdio: "ignore" });
  }
}

const profile = { age: 34, weightKg: 82, heightCm: 176, hasTrainedBefore: true, trainingMonths: 36, rirFamiliarity: "basic", primaryGoal: "strength", daysPerWeek: 4, sessionMinutes: 60, equipment: "commercial_gym", sleepHours: 7, hasLimitations: false, limitationsNote: "" };
const owner = { email: `local-gymui-owner-${RUN}@example.test`, displayName: "Olga Dueña", password: randomBytes(18).toString("base64url") };
const member = { email: `local-gymui-member-${RUN}@example.test`, displayName: "Mateo Socio", password: randomBytes(18).toString("base64url") };

cleanup();
// The owner and the gym are set up through the API; the member goes through the UI.
const ownerCookie = await (async () => {
  const response = await fetch(`${APP}api/auth/register`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(owner) });
  return response.headers.getSetCookie()[0].split(";")[0];
})();
const ownerApi = async (path, method, body) => (await fetch(`${APP}${path}`, { method, headers: { Cookie: ownerCookie, "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined })).json();
await ownerApi("api/training-profile", "PUT", profile);
await ownerApi("api/training-profile", "PATCH", { action: "complete_navigation_tutorial" });
const { gym } = await ownerApi("api/gyms", "POST", { name: `Fuerza Local ${RUN.slice(-4)}` });

const browser = spawn(browserPath, ["--headless=new", ...(process.platform === "linux" ? ["--no-sandbox"] : []), `--remote-debugging-port=${PORT}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), "setta-gym-check-"))}`, "--no-first-run", "--no-default-browser-check", "--disable-extensions", "about:blank"], { stdio: "ignore" });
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
  const reply = await send("Runtime.evaluate", { expression: `(async () => { const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); const text = (selector) => document.querySelector(selector)?.textContent.replace(/\\s+/g, " ").trim() ?? null; ${expression} })()`, awaitPromise: true, returnByValue: true });
  if (reply.result?.exceptionDetails) throw new Error(reply.result.exceptionDetails.exception?.description ?? JSON.stringify(reply.result.exceptionDetails));
  return reply.result?.result?.value;
};
const shot = async (name) => {
  if (!SHOTS) return;
  await sleep(450);
  const { result } = await send("Page.captureScreenshot", { format: "png" });
  writeFileSync(join(SHOTS, `${name}.png`), Buffer.from(result.data, "base64"));
};
const go = async (url) => { await send("Page.navigate", { url }); await sleep(2200); };

let failures = 0;
const expect = (label, ok, detail = "") => { if (!ok) failures += 1; console.log(`${ok ? "OK   " : "FALLA"} ${label}${detail !== "" ? ` -> ${detail}` : ""}`); };

try {
  await send("Runtime.enable");
  await send("Log.enable");
  await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });

  // 1. Invite link before signing in.
  await go(`${APP}?gym=${gym.inviteCode}`);
  const auth = JSON.parse(await evaluate(`return JSON.stringify({ notice: text(".gym-invite-notice") });`));
  expect("sin sesión, el acceso nombra al gimnasio que invita", auth.notice?.includes(gym.name), auth.notice);
  await shot("01-invitacion-acceso");

  // 2. The member signs up and lands on the join sheet.
  await evaluate(`
    const post = (path, method, body) => fetch(path, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    await post("/api/auth/register", "POST", ${JSON.stringify(member)});
    await post("/api/training-profile", "PUT", ${JSON.stringify(profile)});
    await post("/api/training-profile", "PATCH", { action: "complete_navigation_tutorial" });
  `);
  await go(`${APP}?gym=${gym.inviteCode}`);
  const sheet = JSON.parse(await evaluate(`return JSON.stringify({ title: text(".gym-modal h2"), notice: text(".gym-modal .notice"), url: location.search });`));
  expect("hoja para unirse con el nombre del gimnasio", sheet.title === `Unirte a ${gym.name}`, sheet.title);
  expect("la hoja explica qué verá el gimnasio", /no verán tus notas ni tus molestias/i.test(sheet.notice || ""), sheet.notice);
  await shot("02-unirse");
  const joined = JSON.parse(await evaluate(`
    document.querySelector("#gym-join-form button[type=submit]").click();
    await sleep(1500);
    const out = { toast: text("#toast"), modal: Boolean(document.querySelector(".gym-modal")), url: location.search, tabs: document.querySelectorAll(".mobile-nav button").length };
    document.querySelector(".avatar").click();
    await sleep(600);
    out.profileGym = text(".profile-gym");
    return JSON.stringify(out);
  `));
  expect("al confirmar se une y limpia el enlace", /Ya eres parte/.test(joined.toast) && !joined.modal && joined.url === "", `${joined.toast} · ${joined.url}`);
  expect("el socio no tiene la pestaña Gimnasio", joined.tabs === 4, joined.tabs);
  expect("el perfil muestra su gimnasio y su rol", joined.profileGym?.includes(gym.name) && joined.profileGym.includes("Socio"), joined.profileGym);
  await shot("03-perfil-socio");
  // Two sessions: a lighter one three weeks ago and a heavier one today, a record.
  await evaluate(`
    const day = (offset) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Guayaquil" }).format(new Date(Date.now() - offset * 86400000));
    for (const [offset, weight] of [[21, 70], [0, 75]]) {
      await fetch("/api/workouts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: "Pecho", workoutDate: day(offset), durationMinutes: 50, saveToken: "gymui-" + offset + "-" + Math.random(), sets: [{ exercise: "Press banca", muscleGroup: "Pecho", weight, reps: 8, rir: 2 }] }) });
    }
  `);

  // 3. The owner's gym tab.
  await evaluate(`await fetch("/api/auth/logout", { method: "POST" }); await fetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(${JSON.stringify({ email: owner.email, password: owner.password })}) });`);
  await go(APP);
  const panel = JSON.parse(await evaluate(`
    const out = { tabs: [...document.querySelectorAll(".mobile-nav button")].map((button) => button.textContent.trim()) };
    document.querySelector(".mobile-nav [data-tab=gym]").click();
    await sleep(1200);
    out.title = text(".page-title");
    out.stats = [...document.querySelectorAll(".gym-stats strong")].map((node) => node.textContent);
    out.riskEmpty = text(".member-list .empty");
    out.records = [...document.querySelectorAll(".record-row")].map((row) => row.textContent.replace(/\\s+/g, " ").trim());
    out.qr = document.querySelector(".invite-qr svg path")?.getAttribute("d").length || 0;
    out.code = text(".invite-code");
    document.querySelector("[data-action=gym-filter][data-filter=all]").click();
    await sleep(1000);
    out.members = [...document.querySelectorAll(".member-row strong")].map((node) => node.textContent);
    out.memberLine = [...document.querySelectorAll(".member-row")].find((row) => row.textContent.includes(${JSON.stringify(member.displayName)}))?.querySelector("small").textContent;
    out.overflow = document.documentElement.scrollWidth > innerWidth;
    window.scrollTo(0, 0);
    return JSON.stringify(out);
  `));
  expect("el dueño tiene la pestaña Gimnasio", panel.tabs.at(-1) === "Gimnasio" && panel.tabs.length === 5, panel.tabs.join(", "));
  expect("panel: socios, entrenaron, meta y riesgo", JSON.stringify(panel.stats) === JSON.stringify(["1", "1", "0", "0"]), panel.stats.join(" | "));
  expect("panel: nadie en riesgo", /Nadie lleva 10 días/.test(panel.riskEmpty || ""), panel.riskEmpty);
  expect("panel: récord de la semana del socio", panel.records.length === 1 && panel.records[0].includes(member.displayName) && panel.records[0].includes("Press de banca con barra"), panel.records.join(" | "));
  expect("fila del socio: última sesión y semana", panel.memberLine === "Entrenó hoy · 1 de 4 días esta semana", panel.memberLine);
  expect("QR y código de invitación", panel.qr > 500 && panel.code?.replace(" ", "") === gym.inviteCode, `${panel.code} · ${panel.qr}`);
  expect("la lista incluye al socio nuevo", panel.members.includes(member.displayName), panel.members.join(", "));
  expect("sin desborde horizontal", !panel.overflow);
  await shot("04-gimnasio-dueno");

  // 4. A routine from the catalog, assigned to the member.
  const routine = JSON.parse(await evaluate(`
    const type = (element, value) => { element.focus(); element.value = value; element.dispatchEvent(new Event("input", { bubbles: true })); };
    document.querySelector("[data-action=routine-new]").click();
    await sleep(600);
    const out = { title: text(".page-title") };
    type(document.querySelector("[data-routine-field=name]"), "Fuerza A");
    const query = document.querySelector("[data-template=query]");
    type(query, "sentadi");
    await sleep(200);
    out.suggestions = [...document.querySelectorAll(".template-exercise .exercise-suggestions strong")].map((node) => node.textContent);
    out.focusKept = document.activeElement === query;
    [...document.querySelectorAll(".template-exercise .exercise-suggestions button")].find((button) => button.textContent.includes("Sentadilla con barra")).click();
    await sleep(200);
    out.picked = document.querySelector("[data-template=query]").value;
    out.match = text(".template-match");
    type(document.querySelector("[data-template=sets]"), "4");
    type(document.querySelector("[data-template=reps]"), "6");
    document.querySelector("[data-action=routine-add-exercise]").click();
    await sleep(300);
    type(document.querySelector("[data-template=query][data-index='1']"), "Press banca");
    await sleep(200);
    out.alias = document.querySelectorAll(".template-match")[1].textContent;
    type(document.querySelector("[data-template=reps][data-index='1']"), "8");
    out.overflow = document.documentElement.scrollWidth > innerWidth;
    return JSON.stringify(out);
  `));
  await shot("06-rutina-editor");
  const assigned = JSON.parse(await evaluate(`
    document.querySelector("[data-action=routine-save]").click();
    await sleep(1500);
    const out = { sheet: text(".assign-modal h2"), rows: [...document.querySelectorAll(".assign-row strong")].map((node) => node.textContent) };
    [...document.querySelectorAll(".assign-row")].find((row) => row.textContent.includes(${JSON.stringify(member.displayName)})).click();
    await sleep(200);
    out.button = text("[data-action=assign-save]");
    return JSON.stringify(out);
  `));
  await shot("07-asignar");
  const afterAssign = JSON.parse(await evaluate(`
    document.querySelector("[data-action=assign-save]").click();
    await sleep(1500);
    return JSON.stringify({ toast: text("#toast"), row: text(".routine-row small") });
  `));
  expect("editor de rutina con sugerencias del catálogo", routine.title === "Nueva rutina" && routine.suggestions.includes("Sentadilla con barra") && routine.focusKept, routine.suggestions.join(", "));
  expect("elegir una sugerencia enlaza el ejercicio", routine.picked === "Sentadilla con barra" && routine.match.startsWith("Piernas"), routine.match);
  expect("un alias escrito a mano también se enlaza", routine.alias.startsWith("Pecho"), routine.alias);
  expect("el editor no desborda", !routine.overflow);
  expect("al guardar se abre la hoja para asignar", assigned.sheet === "Fuerza A" && assigned.rows.includes(member.displayName) && assigned.button === "Asignar a 1", JSON.stringify(assigned));
  expect("asignar actualiza la lista de rutinas", /asignada a 1/.test(afterAssign.toast) && afterAssign.row === "2 ejercicios · asignada a 1 persona", `${afterAssign.toast} · ${afterAssign.row}`);

  const role = JSON.parse(await evaluate(`
    [...document.querySelectorAll(".member-row")].find((row) => row.textContent.includes(${JSON.stringify(member.displayName)})).click();
    await sleep(500);
    const out = { sheet: text(".gym-modal h2"), disabled: document.querySelector("[data-action=gym-role-save]").disabled };
    document.querySelector("[data-action=gym-role-pick][data-role=coach]").click();
    await sleep(200);
    return JSON.stringify(out);
  `));
  await shot("05-rol");
  const saved = JSON.parse(await evaluate(`
    document.querySelector("[data-action=gym-role-save]").click();
    await sleep(1200);
    await sleep(600);
    const out = { toast: text("#toast"), row: [...document.querySelectorAll(".member-row")].find((row) => row.textContent.includes(${JSON.stringify(member.displayName)}))?.textContent, stats: [...document.querySelectorAll(".gym-stats strong")].map((node) => node.textContent) };
    document.querySelector("[data-action=gym-filter][data-filter=staff]").click();
    await sleep(1000);
    out.staff = [...document.querySelectorAll(".member-row strong")].map((node) => node.textContent);
    out.fatal = document.body.innerText.includes("Necesitamos recargar");
    return JSON.stringify(out);
  `));
  expect("la hoja de rol empieza sin cambios", role.sheet === member.displayName && role.disabled);
  expect("el dueño nombra entrenador al socio", /ahora es entrenador/.test(saved.toast) && saved.row?.includes("Entrenador"), saved.toast);
  expect("el panel se recalcula: un entrenador ya no cuenta como socio", saved.stats[0] === "0", saved.stats.join(" | "));
  expect("el filtro Equipo muestra dueño y entrenador", saved.staff.length === 2 && saved.staff.includes(member.displayName), saved.staff.join(", "));
  // 5. Brand: the owner picks a color; the app's accent tokens follow it.
  const brand = JSON.parse(await evaluate(`
    window.scrollTo(0, 0);
    const accent = () => getComputedStyle(document.documentElement).getPropertyValue("--color-accent").trim();
    const out = { before: accent(), chip: text(".gym-chip") };
    document.querySelector("[data-action=brand-pick][data-color='#3fa7ff']").click();
    await sleep(200);
    out.preview = getComputedStyle(document.querySelector(".brand-preview .section-label")).color;
    out.unchanged = accent();
    const picker = document.querySelector("[data-brand-field=color]");
    picker.value = "#1a237e";
    picker.dispatchEvent(new Event("input", { bubbles: true }));
    await sleep(200);
    out.adjusted = text(".brand-card .chart-note");
    document.querySelector("[data-action=brand-pick][data-color='#3fa7ff']").click();
    await sleep(200);
    document.querySelector(".brand-card").scrollIntoView();
    return JSON.stringify(out);
  `));
  await shot("10-marca");
  const branded = JSON.parse(await evaluate(`
    document.querySelector("[data-action=brand-save]").click();
    await sleep(1200);
    const styles = getComputedStyle(document.documentElement);
    return JSON.stringify({ toast: text("#toast"), accent: styles.getPropertyValue("--color-accent").trim(), soft: styles.getPropertyValue("--color-accent-soft").trim(), nav: getComputedStyle(document.querySelector(".mobile-nav .nav-liquid")).backgroundImage });
  `));
  expect("el gimnasio se nombra en la cabecera", brand.chip === gym.name, brand.chip);
  expect("la vista previa usa el color elegido sin cambiar aún la app", brand.preview === "rgb(63, 167, 255)" && brand.unchanged === "#ff9d2e", `${brand.preview} · ${brand.unchanged}`);
  expect("un color oscuro se aclara para leerse", /Aclaramos/.test(brand.adjusted || ""), brand.adjusted);
  expect("al guardar, los tokens de acento siguen a la marca", /Marca guardada/.test(branded.toast) && branded.accent === "#3fa7ff" && branded.soft === "rgba(63, 167, 255, .1)" && branded.nav.includes("rgb(63, 167, 255)"), `${branded.accent} · ${branded.soft}`);

  // 6. Finances: the scorecard, then a payment recorded from the form.
  const finance = JSON.parse(await evaluate(`
    window.scrollTo(0, 0);
    document.querySelector("[data-action=gym-view][data-view=finance]").click();
    await sleep(1500);
    const out = { kpis: document.querySelectorAll(".kpi-row").length, noData: [...document.querySelectorAll(".kpi-status.is-none")].length, notice: text(".view-shell .notice") || text("main .notice"), churn: text(".churn-card h2") };
    const type = (element, value) => { element.focus(); element.value = value; element.dispatchEvent(new Event("input", { bubbles: true })); };
    type(document.querySelector("[data-pay=query]"), "Mateo");
    await sleep(1200);
    document.querySelector("[data-action=pay-pick]")?.click();
    await sleep(200);
    type(document.querySelector("[data-pay=amount]"), "32,50");
    await sleep(200);
    out.enabled = !document.querySelector("[data-action=pay-save]").disabled;
    document.querySelector("[data-action=pay-save]").click();
    await sleep(1800);
    out.toast = text("#toast");
    out.row = text(".payment-row");
    out.fatal = document.body.innerText.includes("Necesitamos recargar");
    return JSON.stringify(out);
  `));
  await shot("11-finanzas");
  expect("Finanzas muestra los 9 indicadores del scorecard", finance.kpis === 9, finance.kpis);
  expect("sin pagos, la perspectiva financiera dice Sin datos", finance.noData >= 3, finance.noData);
  expect("registrar un pago desde el formulario", finance.enabled && /guardado/.test(finance.toast) && /32,50/.test(finance.row || ""), `${finance.toast} · ${finance.row}`);

  // 7. The member runs the routine with the regular editor and the Coach.
  await evaluate(`await fetch("/api/auth/logout", { method: "POST" }); await fetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(${JSON.stringify({ email: member.email, password: member.password })}) });`);
  await go(APP);
  const run = JSON.parse(await evaluate(`
    const type = (element, value) => { element.focus(); element.value = value; element.dispatchEvent(new Event("input", { bubbles: true })); };
    document.querySelector(".mobile-nav [data-tab=train]").click();
    await sleep(700);
    const out = { section: text(".assigned-routines h2"), card: text(".assigned-routines .routine-card strong"), accent: getComputedStyle(document.documentElement).getPropertyValue("--color-accent").trim(), chip: text(".gym-chip") };
    window.scrollTo(0, 0);
    return JSON.stringify(out);
  `));
  await shot("08-entrenar-asignada");
  const prepared = JSON.parse(await evaluate(`
    const type = (element, value) => { element.focus(); element.value = value; element.dispatchEvent(new Event("input", { bubbles: true })); };
    document.querySelector("[data-action=start-assigned]").click();
    await sleep(600);
    const out = { readiness: text(".page-title") };
    document.querySelector("[data-action=apply-routine]").click();
    await sleep(700);
    const sets = () => [...document.querySelectorAll(".set-row")].map((row) => [...row.querySelectorAll("input")].map((input) => input.value).join("x"));
    out.first = { name: document.querySelector("[data-exercise=exercise]").value, sets: sets(), note: text(".coach-note"), notice: text(".view-shell > .notice") };
    for (const input of document.querySelectorAll("[data-set=weight]")) type(input, "60");
    document.querySelector("[data-action=next-exercise]").click();
    await sleep(600);
    out.second = { name: document.querySelector("[data-exercise=exercise]").value, sets: sets(), note: text(".coach-note") };
    return JSON.stringify(out);
  `));
  await shot("09-rutina-coach");
  const finished = JSON.parse(await evaluate(`
    document.querySelector("[data-action=save-workout]").click();
    await sleep(1500);
    const workouts = (await (await fetch("/api/workouts")).json()).workouts;
    return JSON.stringify({ toast: text("#toast"), saved: workouts[0].name + ":" + workouts[0].sets.length, fatal: document.body.innerText.includes("Necesitamos recargar") });
  `));
  expect("el socio ve la marca del gimnasio", run.accent === "#3fa7ff" && run.chip === gym.name, `${run.accent} · ${run.chip}`);
  expect("Entrenar muestra la rutina del entrenador", run.section === "Rutinas de tu entrenador" && run.card === "Fuerza A", JSON.stringify(run));
  expect("pasa por el chequeo de cómo llega", prepared.readiness === "Antes de empezar Fuerza A", prepared.readiness);
  expect("sin historial: series y repeticiones del entrenador, peso en blanco", prepared.first.name === "Sentadilla con barra" && JSON.stringify(prepared.first.sets) === JSON.stringify(["x6x2", "x6x2", "x6x2", "x6x2"]) && /pide 4 × 6/.test(prepared.first.note), `${prepared.first.sets.join(" , ")} · ${prepared.first.note}`);
  expect("aviso de la rutina del entrenador", prepared.first.notice?.startsWith(`Rutina de tu entrenador · ${gym.name}`), prepared.first.notice);
  expect("con historial: el Coach pone el peso de la última vez", prepared.second.name === "Press de banca con barra" && JSON.stringify(prepared.second.sets) === JSON.stringify(["75x8x2", "75x8x2", "75x8x2"]) && /Repite el peso/.test(prepared.second.note), `${prepared.second.sets.join(" , ")} · ${prepared.second.note}`);
  expect("se guarda como una sesión normal", /Fuerza A confirmado: 7 series/.test(finished.toast) && finished.saved === "Fuerza A:7", `${finished.toast} · ${finished.saved}`);

  // 8. SETTA's administration: its own account sees only the business, never the training app.
  await evaluate(`await fetch("/api/auth/logout", { method: "POST" }); await fetch("/api/auth/register", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(${JSON.stringify({ ...owner, email: "local-admin-setta@example.test", displayName: "Equipo SETTA" })}) });`);
  await go(APP);
  const adminView = JSON.parse(await evaluate(`
    await sleep(1200);
    const out = { tabs: [...document.querySelectorAll(".mobile-nav button")].map((button) => button.textContent.trim()), chip: text(".gym-chip"), record: Boolean(document.querySelector("[data-action=new-workout]")), modal: Boolean(document.querySelector(".modal")), kpis: document.querySelectorAll(".kpi-row").length, title: text(".page-title") };
    out.lines = document.querySelectorAll(".line-chart").length;
    out.bars = document.querySelectorAll(".line-chart rect:not(.lc-future), .churn-chart").length;
    await fetch("/api/admin/market", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ items: { conservador: { gyms: 25, basis: "Pilotos" }, base: { gyms: 54, basis: "Demos" }, optimista: { gyms: 122, basis: "Contactados" } } }) });
    document.querySelector(".mobile-nav [data-tab=admin-forecast]").click();
    await sleep(1500);
    out.forecastTitle = text(".page-title");
    out.plan = document.querySelectorAll(".line-chart").length;
    document.querySelector("[data-action=admin-forecast-tech]")?.click();
    await sleep(600);
    out.scenarios = [...document.querySelectorAll(".scenario .scenario-tag")].map((node) => node.textContent.trim());
    out.forecastCharts = document.querySelectorAll(".line-chart").length;
    out.formula = Boolean(document.querySelector(".bass-formula"));
    out.marketInputs = document.querySelectorAll("[data-market]").length;
    document.querySelector(".mobile-nav [data-tab=admin-gyms]").click();
    await sleep(1200);
    const row = [...document.querySelectorAll(".admin-gym-row")].find((item) => item.textContent.includes(${JSON.stringify(gym.name)}));
    out.listed = Boolean(row);
    row?.click();
    await sleep(1200);
    out.detail = text(".page-title");
    const type = (element, value) => { element.focus(); element.value = value; element.dispatchEvent(new Event("input", { bubbles: true })); };
    type(document.querySelector("[data-contract=declaredUsers]"), "4000");
    await sleep(200);
    out.tier = text(".page-head ~ .card .muted b") || [...document.querySelectorAll(".card .muted")].map((node) => node.textContent).find((t) => t.includes("Tramo"));
    out.fatal = document.body.innerText.includes("Necesitamos recargar");
    return JSON.stringify(out);
  `));
  await shot("12-administracion");
  // The admin header keeps its logout button on a phone, and it really signs out.
  const adminLogout = JSON.parse(await evaluate(`
    const button = document.querySelector(".header-actions [data-action=logout]");
    const out = { visible: Boolean(button) && getComputedStyle(button).display !== "none" && button.getBoundingClientRect().right <= innerWidth };
    button?.click();
    await sleep(1200);
    out.me = (await fetch("/api/auth/me")).status;
    out.login = Boolean(document.querySelector("input[type=password]"));
    return JSON.stringify(out);
  `));
  expect("el administrador solo ve la administración", JSON.stringify(adminView.tabs) === JSON.stringify(["Resumen", "Proyección", "Gimnasios", "Cobros", "Costos"]) && !adminView.record && !adminView.modal && adminView.chip === "Administración SETTA", JSON.stringify(adminView));
  expect("el resumen muestra el scorecard de SETTA", adminView.kpis === 12 && adminView.title === "Resumen", adminView.kpis);
  expect("el resumen dibuja líneas, no barras", adminView.lines >= 1 && adminView.bars === 0, `${adminView.lines} · ${adminView.bars}`);
  expect("la proyección muestra el plan y, en el detalle técnico, Bass con sus tres escenarios en líneas", adminView.forecastTitle === "Proyección" && adminView.plan >= 2 && JSON.stringify(adminView.scenarios) === JSON.stringify(["Conservador", "Base", "Optimista"]) && adminView.forecastCharts >= 3 && adminView.formula && adminView.marketInputs === 6, JSON.stringify([adminView.forecastTitle, adminView.scenarios, adminView.forecastCharts, adminView.formula, adminView.marketInputs]));
  expect("el administrador puede salir desde el teléfono", adminLogout.visible && adminLogout.me === 401 && adminLogout.login, JSON.stringify(adminLogout));
  expect("el detalle del gimnasio calcula el tramo del contrato", adminView.listed && adminView.detail === "Gimnasio" && /800/.test(adminView.tier || ""), adminView.tier);

  const errors = consoleErrors.filter((entry) => !/401|Unauthorized/.test(entry));
  expect("sin pantalla de error ni errores en consola", !saved.fatal && !finished.fatal && !adminView.fatal && errors.length === 0, errors.join(" || "));
} finally {
  socket.close();
  browser.kill();
  cleanup();
}
console.log(failures ? `RESULTADO: ${failures} comprobacion(es) fallan` : "RESULTADO: todas las comprobaciones pasan");
process.exit(failures ? 1 : 0);
