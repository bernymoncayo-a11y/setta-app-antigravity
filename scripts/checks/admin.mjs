// Check of SETTA's administration against `wrangler dev` + the local D1,
// through the API only. `npm run dev` passes SETTA_ADMIN_EMAILS with the
// admin account used here. Only that account reaches /api/admin; contracts,
// charges and costs give the right MRR, churn, collection and coverage; and a
// gym's members only ever appear as counts.
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";

const BASE = (process.env.SETTA_URL || "http://127.0.0.1:8787").replace(/\/$/, "");
const REPO = fileURLToPath(new URL("../..", import.meta.url));
const WRANGLER = `${REPO}/node_modules/wrangler/bin/wrangler.js`;
const RUN = `${Date.now()}-${randomBytes(3).toString("hex")}`;
const ADMIN_EMAIL = "local-admin-setta@example.test";

function d1(sql) {
  execFileSync(process.execPath, [WRANGLER, "d1", "execute", "SETTA_DB", "--local", "--json", "--command", sql], {
    cwd: REPO, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"],
  });
}

function cleanup() {
  d1(`DELETE FROM gyms WHERE id IN (SELECT gm.gym_id FROM gym_members gm JOIN users u ON u.id = gm.user_id WHERE u.email LIKE 'local-adm-%@example.test')`);
  d1(`DELETE FROM users WHERE email LIKE 'local-adm-%@example.test' OR email = '${ADMIN_EMAIL}'`);
  d1("DELETE FROM setta_costs");
  d1("DELETE FROM setta_market");
}

let failures = 0;
const expect = (label, ok, detail = "") => {
  if (!ok) failures += 1;
  console.log(`${ok ? "OK   " : "FALLA"} ${label}${detail !== "" ? ` -> ${detail}` : ""}`);
};

async function account(name, email = `local-adm-${name.toLowerCase()}-${RUN}@example.test`) {
  const response = await fetch(`${BASE}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, displayName: `Prueba ${name}`, password: randomBytes(18).toString("base64url") }),
  });
  if (response.status !== 201) throw new Error(`register ${name} -> ${response.status}`);
  const cookie = response.headers.getSetCookie()[0].split(";")[0];
  const { user } = await response.json();
  const call = async (path, method = "GET", body) => {
    const reply = await fetch(`${BASE}${path}`, {
      method,
      headers: { Cookie: cookie, Connection: "close", ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: reply.status, data: await reply.json().catch(() => ({})) };
  };
  return { name, id: user.id, call };
}

const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Guayaquil" }).format(new Date());
const month = (delta) => {
  const [y, m] = today.slice(0, 7).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + delta, 1)).toISOString().slice(0, 7);
};
const workout = (date) => ({
  name: "Fuerza", workoutDate: date, durationMinutes: 45, saveToken: `adm-${RUN}-${randomBytes(4).toString("hex")}`,
  sets: [{ exercise: "Press banca", exerciseSlug: "press-banca-barra", muscleGroup: "Pecho", weight: 50, reps: 8, rir: 2 }],
});

cleanup();
try {
  const admin = await account("Admin", ADMIN_EMAIL);
  const [owner, owner2, ana, beto] = await Promise.all(["Owner", "Owner2", "Ana", "Beto"].map((name) => account(name)));
  const gym = (await owner.call("/api/gyms", "POST", { name: `Local Cliente ${RUN}` })).data.gym;
  const gym2 = (await owner2.call("/api/gyms", "POST", { name: `Local Piloto ${RUN}` })).data.gym;
  for (const person of [ana, beto]) await person.call("/api/gyms/join", "POST", { code: gym.inviteCode });
  d1(`UPDATE gym_members SET joined_at = '${month(-2)}-03 10:00:00' WHERE gym_id = ${gym.id}`);
  await ana.call("/api/workouts", "POST", workout(`${month(-1)}-05`));
  await ana.call("/api/workouts", "POST", workout(`${month(-2)}-05`));

  // Who sees the administration.
  expect("el administrador se reconoce en /me", (await admin.call("/api/auth/me")).data.user?.isAdmin === true);
  expect("un dueño no es administrador", (await owner.call("/api/auth/me")).data.user?.isAdmin === false);
  expect("un dueño no entra a la administración", (await owner.call("/api/admin/overview")).status === 403);
  expect("un socio no entra a la administración", (await ana.call("/api/admin/gyms")).status === 403);
  expect("un dueño no cambia contratos", (await owner.call(`/api/admin/gyms/${gym.id}/contract`, "PUT", { status: "activo", declaredUsers: 100, startDate: today })).status === 403);
  expect("sin sesión no hay administración", (await fetch(`${BASE}/api/admin/overview`)).status === 401);

  const list = await admin.call("/api/admin/gyms");
  const listed = list.data.gyms?.find((g) => g.id === gym.id);
  expect("el administrador ve todos los gimnasios", list.status === 200 && listed && list.data.gyms.some((g) => g.id === gym2.id));
  expect("del gimnasio llegan cifras, no socios", listed.members === 2 && listed.ownerName === "Prueba Owner" && !JSON.stringify(list.data).includes("Prueba Ana"), JSON.stringify(listed));

  // Contracts.
  expect("piloto sin fecha rechazado", (await admin.call(`/api/admin/gyms/${gym2.id}/contract`, "PUT", { status: "piloto", declaredUsers: 3000 })).status === 400);
  expect("activo sin fecha de pago rechazado", (await admin.call(`/api/admin/gyms/${gym.id}/contract`, "PUT", { status: "activo", declaredUsers: 7000 })).status === 400);
  const pilot = await admin.call(`/api/admin/gyms/${gym2.id}/contract`, "PUT", { status: "piloto", declaredUsers: 3000, city: "Quito", pilotStart: `${month(-3)}-01` });
  expect("piloto con su tramo de precio", pilot.status === 200 && pilot.data.contract.license === 800 && pilot.data.contract.fee === 300, JSON.stringify(pilot.data.contract));
  const active = await admin.call(`/api/admin/gyms/${gym.id}/contract`, "PUT", { status: "activo", declaredUsers: 7000, city: "Quito", pilotStart: `${month(-4)}-01`, startDate: `${month(-2)}-01` });
  expect("activo: tramo de 6.001 a 9.000", active.status === 200 && active.data.contract.license === 1150 && active.data.contract.fee === 300, JSON.stringify(active.data.contract));
  expect("emite la licencia en el mes de inicio", active.data.charges.some((c) => c.concept === "licencia" && c.period === month(-2) && c.amount === 1150));
  expect("guardar otra vez no duplica la licencia", (await admin.call(`/api/admin/gyms/${gym.id}/contract`, "PUT", { status: "activo", declaredUsers: 7000, pilotStart: `${month(-4)}-01`, startDate: `${month(-2)}-01` })).data.charges.filter((c) => c.concept === "licencia").length === 1);

  // Charges.
  const fees = await admin.call("/api/admin/charges/generate", "POST", { month: month(-1) });
  expect("emite el fee del mes a quien paga", fees.status === 200 && fees.data.created === 1, JSON.stringify(fees.data));
  expect("no lo duplica", (await admin.call("/api/admin/charges/generate", "POST", { month: month(-1) })).data.created === 0);
  expect("un piloto no recibe fee", (await admin.call(`/api/admin/gyms/${gym2.id}`)).data.charges.length === 0);
  const pending = (await admin.call("/api/admin/charges?status=pendiente")).data.charges.filter((c) => c.gymId === gym.id);
  expect("cobros pendientes con el nombre del gimnasio", pending.length === 2 && pending.every((c) => c.gymName === gym.name));
  const fee = pending.find((c) => c.concept === "fee");
  expect("fecha de pago obligatoria", (await admin.call(`/api/admin/charges/${fee.id}`, "PATCH", { status: "pagado" })).status === 400);
  expect("marcar pagado", (await admin.call(`/api/admin/charges/${fee.id}`, "PATCH", { status: "pagado", paidOn: `${month(-1)}-10` })).status === 200);

  // Costs and the scorecard.
  expect("categoría de costo inválida", (await admin.call("/api/admin/costs", "PUT", { month: month(-1), items: { yates: "1" } })).status === 400);
  expect("costos del mes", (await admin.call("/api/admin/costs", "PUT", { month: month(-1), items: { nomina: "100", ventas: "300", infraestructura: "60,00" } })).status === 200);
  const overview = (await admin.call("/api/admin/overview")).data;
  const last = overview.months.find((m) => m.month === month(-1));
  const kpi = (id) => overview.kpis.find((k) => k.id === id);
  expect("MRR = fee de los que pagan", last.mrr === 300 && overview.totals.mrr === 300, last.mrr);
  expect("gimnasios pagando y en piloto", last.payingGyms === 1 && last.pilotGyms === 1, `${last.payingGyms} · ${last.pilotGyms}`);
  expect("cobranza del mes en la tabla mensual", last.collection === 1);
  // CAC: 300 de ventas en los últimos 3 meses ÷ 1 gimnasio que empezó a pagar = 300; ÷ fee de 300 = 1 mes.
  expect("CAC payback = (ventas + marketing) ÷ clientes nuevos ÷ fee", kpi("cacPayback").value === 1 && kpi("cacPayback").cac === 300 && kpi("cacPayback").met === true, JSON.stringify(kpi("cacPayback")));
  expect("la tasa de cobranza ya no es un indicador del scorecard", !kpi("collection"));
  const year = overview.totals.year;
  expect("ingresos del año = licencias + fees cobrados en 12 meses", year.revenue === year.licenses + year.fees && year.fees === 300 && year.costs === 460, JSON.stringify(year));
  expect("ingresos del año frente a costos", kpi("yearRevenue").perspective === "Financiera" && kpi("yearRevenue").value === year.revenue && kpi("yearRevenue").target === 460 * 1.25, JSON.stringify([kpi("yearRevenue").value, kpi("yearRevenue").target]));
  expect("margen bruto = (cobrado − infraestructura y herramientas) ÷ cobrado", kpi("grossMargin").value === (year.revenue - 60) / year.revenue, kpi("grossMargin").value);
  expect("crecimiento del MRR necesita 3 meses con MRR", kpi("mrrGrowth").value === null, kpi("mrrGrowth").value);
  expect("cada indicador dice qué decidir", overview.kpis.every((k) => typeof k.decision === "string" && k.decision.length > 20));
  expect("mapa estratégico: estrategia y objetivos con sus causas", typeof overview.strategy === "string" && overview.objectives.length === 8
    && overview.objectives.every((o) => o.drives.every((id) => overview.objectives.some((x) => x.id === id))), JSON.stringify(overview.objectives?.map((o) => o.id)));
  expect("cada indicador mide un objetivo y es de resultado o impulsor", overview.kpis.every((k) => overview.objectives.some((o) => o.id === k.objective && o.perspective === k.perspective) && ["Resultado", "Impulsor"].includes(k.kind)));
  expect("cada objetivo tiene al menos un indicador", overview.objectives.every((o) => overview.kpis.some((k) => k.objective === o.id)));
  expect("el scorecard es del negocio de SETTA: sin churn de gimnasios, cobertura, activación ni adopción", ["churn", "coverage", "activation", "adoption", "coaches"].every((id) => !kpi(id)));
  expect("gimnasios nuevos pagando en el trimestre", kpi("newGyms").value === 1 && kpi("newGyms").unit === "count" && kpi("newGyms").met === false, kpi("newGyms").value);
  expect("costo de servir por gimnasio = (infraestructura + herramientas) ÷ clientes", kpi("servingCost").value === 30 && kpi("servingCost").met === true, kpi("servingCost").value);
  expect("NRR sin cohorte de hace 6 meses queda sin datos", kpi("nrr").value === null, kpi("nrr").value);
  expect("gimnasio sano: sin rutinas asignadas en el mes queda en riesgo", kpi("healthyGyms").value === 0 && kpi("healthyGyms").atRisk.includes(gym.name), JSON.stringify(kpi("healthyGyms")));
  expect("resultado = cobrado − costos", last.result === -160, last.result);
  expect("uso: socios activos del cliente", last.activeUsers === 1 && last.declaredUsers === 10000, `${last.activeUsers} · ${last.declaredUsers}`);
  expect("conversión de pilotos: 1 de 1 terminado", kpi("conversion").value === 1, kpi("conversion").count);
  expect("cada meta dice de dónde sale", overview.kpis.every((k) => k.basis && k.note));

  // Forecast: Bass in three market sizes, the other three models as a comparison, the sales goal and the backtest.
  expect("un dueño no ve la proyección", (await owner.call("/api/admin/forecast")).status === 403);
  expect("un dueño no cambia el mercado", (await owner.call("/api/admin/market", "PUT", { items: { base: { gyms: 10 } } })).status === 403);
  expect("mercado inválido rechazado", (await admin.call("/api/admin/market", "PUT", { items: { base: { gyms: "muchos" } } })).status === 400);
  expect("tamaños del mercado guardados", (await admin.call("/api/admin/market", "PUT", { items: {
    conservador: { gyms: 1, basis: "Menor que los que ya adoptaron" }, base: { gyms: 10, basis: "Demos" }, optimista: { gyms: 40, basis: "Contactados" } } })).status === 200);
  const forecast = await admin.call("/api/admin/forecast");
  const fc = forecast.data;
  const bass = (key) => fc.models?.find((m) => m.key === key);
  const model = (id) => fc.comparison?.find((m) => m.id === id);
  const near = (a, b) => Math.abs(a - b) < 0.01;
  expect("proyección: histórico hasta el último mes completo", forecast.status === 200 && fc.history.at(-1).month === month(-1) && fc.history.at(-1).mrr === 300 && fc.history[0].month === month(-4), JSON.stringify(fc.history?.map((h) => [h.month, h.mrr])));
  expect("Bass cuenta las adopciones por mes", JSON.stringify(fc.history.map((h) => h.adopters)) === JSON.stringify([0, 0, 1, 0]) && fc.bass.adopted === 1, JSON.stringify(fc.history.map((h) => h.adopters)));
  expect("un mercado que no supera a los que ya adoptaron se rechaza", Boolean(bass("conservador")?.error) && !bass("conservador").months, bass("conservador")?.error);
  const b10 = bass("base");
  expect("Bass ajusta p y q y proyecta 12 meses", b10 && !b10.error && b10.params.p > 0 && b10.params.q >= 0 && b10.months.length === 12 && b10.market === 10 && b10.basis === "Demos", JSON.stringify(b10?.params));
  expect("Bass nunca pasa del mercado", [b10, bass("optimista")].every((m) => m.months.every((r) => r.adopters >= 0 && r.cumulative <= m.market + 1e-9)));
  const r0 = b10.months[0];
  expect("Bass: MRR = (pagando + nuevos) × fee y licencias = nuevos × licencia", near(r0.mrr, (1 + r0.adopters) * 300) && near(r0.licenses, r0.adopters * 1150), JSON.stringify(r0));
  expect("churn: sin cancelaciones no se pierde ningún gimnasio", b10.lostGyms === 0 && b10.months.every((r) => near(r.withoutChurn, r.clients)), b10.lostGyms);
  expect("más mercado, más gimnasios nuevos", bass("optimista").newGyms > b10.newGyms, [b10.newGyms, bass("optimista").newGyms].join(" · "));
  expect("comparación: lineal, Holt y embudo", ["linear", "holt", "funnel"].every((id) => model(id)?.months.length === 12), JSON.stringify(fc.comparison?.map((m) => m.id)));
  expect("lineal: MRR plano si no creció", near(model("linear").endMrr, 300), model("linear").endMrr);
  const fpar = model("funnel").params;
  const firstConverts = (fc.history.at(-1).pilotGyms / fpar.lag) * fpar.conversion;
  expect("embudo: el retraso del piloto sale de los datos (1 a 3 meses)", [1, 2, 3].includes(fpar.lag), JSON.stringify(fpar));
  expect("embudo: el primer mes convierte la parte de los pilotos que decide ese mes", near(model("funnel").months[0].mrr, 300 + firstConverts * 300) && near(model("funnel").months[0].licenses, firstConverts * 1150), JSON.stringify([model("funnel").months[0], fpar]));
  expect("meta de ventas = 1,3 × lo facturado en 12 meses", fc.goal.lastYearSales === 1450 && near(fc.goal.target, 1885) && fc.goal.factor === 1.3, JSON.stringify(fc.goal));
  expect("equilibrio: MRR ≥ costos del último mes", fc.costsAhead === 460 && model("linear").breakeven === null, [fc.costsAhead, model("linear").breakeven].join(" · "));
  const fsc = (id) => fc.funnelScenarios?.find((x) => x.scenario === id);
  expect("embudo en tres escenarios: conservador ≤ base ≤ optimista", ["conservador", "base", "optimista"].every((id) => fsc(id)?.months.length === 12)
    && fsc("conservador").endMrr <= fsc("base").endMrr + 1e-9 && fsc("base").endMrr <= fsc("optimista").endMrr + 1e-9, JSON.stringify(fc.funnelScenarios?.map((x) => x.endMrr)));
  expect("escenario base = modelo de embudo", near(fsc("base").endMrr, model("funnel").endMrr), fsc("base").endMrr);
  expect("churn del embudo: con churn + perdidos = sin churn", fsc("base").months.every((r) => near(r.clients + r.lostSoFar, r.withoutChurn)));
  expect("sin historia suficiente no hay prueba hacia atrás", fc.backtest.cut === null && [...fc.comparison, b10].every((m) => m.mape === null));

  // Churn model (Random Forest): admin only, aggregates per gym, never members.
  expect("un dueño no ve el modelo de churn", (await owner.call("/api/admin/churn")).status === 403);
  const churn = await admin.call("/api/admin/churn");
  const cd = churn.data;
  expect("churn: responde con churn de gimnasios, socios y gimnasios", churn.status === 200 && Array.isArray(cd.gymChurn) && "members" in cd && Array.isArray(cd.gyms), JSON.stringify(Object.keys(cd || {})));
  expect("churn: el gimnasio cliente aparece solo con cifras", cd.gyms.every((g) => Object.keys(g).every((k) => ["gymId", "name", "active", "expectedLeaving", "predictedRate", "lastRate", "trend", "score", "reasons", "risk", "criteria"].includes(k))), JSON.stringify(cd.gyms[0]));
  expect("churn: ningún correo de socio en la respuesta", !JSON.stringify(cd).includes("@example.test"));
  expect("churn: el riesgo es alto, medio o bajo", cd.gyms.every((g) => ["alto", "medio", "bajo"].includes(g.risk)));
  expect("churn: 4 criterios explícitos con su regla", cd.criteria?.length === 4 && cd.criteria.every((c) => c.label && c.rule), JSON.stringify(cd.criteria));
  expect("churn: alto = pago atrasado o 2 criterios; medio = 1; bajo = 0", cd.gyms.every((g) => {
    const met = g.criteria.filter((c) => c.met);
    return g.risk === (met.some((c) => c.id === "payment") || met.length >= 2 ? "alto" : met.length ? "medio" : "bajo");
  }));
  expect("churn: sin datos suficientes, el modelo lo dice en vez de inventar", cd.model ? cd.model.kind === "Random Forest" && cd.model.importance.length === 8 : typeof cd.note === "string", JSON.stringify(cd.model || cd.note));

  // Asesor with generative AI: admin only; the request carries the aggregates, not members.
  const { createServer } = await import("node:http");
  let seen = null;
  const sim = createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      seen = JSON.parse(body);
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ id: "msg_sim", type: "message", role: "assistant", model: seen.model, stop_reason: "end_turn",
        content: [{ type: "text", text: "**Decisión de esta semana:** visita al gimnasio en riesgo." }],
        usage: { input_tokens: 1000, output_tokens: 80, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } }));
    });
  });
  await new Promise((resolve) => sim.listen(8790, "127.0.0.1", resolve));
  try {
    expect("un dueño no usa el asesor", (await owner.call("/api/admin/advisor", "POST", { messages: [{ role: "user", content: "¿Qué hago?" }] })).status === 403);
    expect("asesor: mensaje inválido rechazado", (await admin.call("/api/admin/advisor", "POST", { messages: [{ role: "system", content: "x" }] })).status === 400);
    const asked = await admin.call("/api/admin/advisor", "POST", { messages: [{ role: "user", content: "¿Qué gimnasio se nos puede ir?" }] });
    const sent = JSON.stringify(seen || {});
    expect("asesor: responde con el texto del modelo", asked.status === 200 && asked.data.reply?.includes("Decisión de esta semana"), JSON.stringify(asked.data));
    expect("asesor: le pasa al modelo el scorecard y el churn", sent.includes("Churn de gimnasios") && sent.includes("Mapa estrat"), sent.slice(-400));
    expect("asesor: nunca le pasa correos de socios", !sent.includes("@example.test"));
  } finally {
    sim.close();
  }

  // A cancellation drops the MRR; churn stays out of SETTA's scorecard.
  await admin.call(`/api/admin/gyms/${gym.id}/contract`, "PUT", { status: "cancelado", declaredUsers: 7000, pilotStart: `${month(-4)}-01`, startDate: `${month(-2)}-01`, endDate: `${month(-1)}-20` });
  const after = (await admin.call("/api/admin/overview")).data;
  expect("una cancelación no suma un indicador de churn al scorecard", !after.kpis.some((k) => k.id === "churn"));
  expect("quien cancela ya no suma MRR hoy", after.totals.mrr === 0 && after.totals.payingGyms === 0);
  expect("borrar un cobro", (await admin.call(`/api/admin/charges/${fee.id}`, "DELETE")).status === 200);
} finally {
  cleanup();
}

console.log(failures ? `RESULTADO: ${failures} caso(s) fallan` : "RESULTADO: todos los casos pasan");
process.exit(failures ? 1 : 0);
