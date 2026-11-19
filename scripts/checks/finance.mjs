// Check of the owner's finance view against `wrangler dev` + the local D1,
// through the API only: payments one by one and from a CSV, costs, the
// scorecard and churn computed from what was recorded, and nobody but the
// gym's owner reaching any of it.
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";

const BASE = (process.env.SETTA_URL || "http://127.0.0.1:8787").replace(/\/$/, "");
const REPO = fileURLToPath(new URL("../..", import.meta.url));
const WRANGLER = `${REPO}/node_modules/wrangler/bin/wrangler.js`;
const RUN = `${Date.now()}-${randomBytes(3).toString("hex")}`;

function d1(sql) {
  execFileSync(process.execPath, [WRANGLER, "d1", "execute", "SETTA_DB", "--local", "--json", "--command", sql], {
    cwd: REPO, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"],
  });
}

function cleanup() {
  d1(`DELETE FROM gyms WHERE id IN (SELECT gm.gym_id FROM gym_members gm JOIN users u ON u.id = gm.user_id WHERE u.email LIKE 'local-fin-%@example.test')`);
  d1("DELETE FROM users WHERE email LIKE 'local-fin-%@example.test'");
}

let failures = 0;
const expect = (label, ok, detail = "") => {
  if (!ok) failures += 1;
  console.log(`${ok ? "OK   " : "FALLA"} ${label}${detail !== "" ? ` -> ${detail}` : ""}`);
};

async function account(name) {
  const email = `local-fin-${name.toLowerCase()}-${RUN}@example.test`;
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
  return { name, id: user.id, email, call };
}

const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Guayaquil" }).format(new Date());
const month = (delta) => {
  const [y, m] = today.slice(0, 7).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + delta, 1)).toISOString().slice(0, 7);
};
const workout = (date) => ({
  name: "Fuerza", workoutDate: date, durationMinutes: 45, saveToken: `fin-${RUN}-${randomBytes(4).toString("hex")}`,
  sets: [{ exercise: "Press banca", exerciseSlug: "press-banca-barra", muscleGroup: "Pecho", weight: 50, reps: 8, rir: 2 }],
});

cleanup();
try {
  const [owner, coach, ana, beto, ciro, other] = await Promise.all(["Owner", "Coach", "Ana", "Beto", "Ciro", "Other"].map(account));
  const created = await owner.call("/api/gyms", "POST", { name: `Local Finanzas ${RUN}` });
  const gym = created.data.gym;
  const otherGym = (await other.call("/api/gyms", "POST", { name: `Local Otro ${RUN}` })).data.gym;
  for (const person of [coach, ana, beto, ciro]) await person.call("/api/gyms/join", "POST", { code: gym.inviteCode });
  await owner.call(`/api/gyms/${gym.id}/members/${coach.id}`, "PATCH", { role: "coach" });
  // Members joined three months ago; Ana and Beto trained two months ago, only Ana came back last month.
  d1(`UPDATE gym_members SET joined_at = '${month(-3)}-01 10:00:00' WHERE gym_id = ${gym.id}`);
  const twoAgo = `${month(-2)}-10`;
  const lastMonth = `${month(-1)}-10`;
  await ana.call("/api/workouts", "POST", workout(twoAgo));
  await beto.call("/api/workouts", "POST", workout(twoAgo));
  await ana.call("/api/workouts", "POST", workout(lastMonth));

  // Only the owner reaches the finance routes.
  expect("la entrenadora no ve finanzas", (await coach.call(`/api/gyms/${gym.id}/finance`)).status === 403);
  expect("un socio no ve finanzas", (await ana.call(`/api/gyms/${gym.id}/finance`)).status === 403);
  expect("otro dueño no ve finanzas", (await other.call(`/api/gyms/${gym.id}/finance`)).status === 404);
  expect("la entrenadora no registra pagos", (await coach.call(`/api/gyms/${gym.id}/payments`, "POST", { rows: [{ userId: ana.id, paidOn: lastMonth, amount: "32" }] })).status === 403);
  expect("otro dueño no registra costos", (await other.call(`/api/gyms/${gym.id}/expenses`, "PUT", { month: month(-1), items: { arriendo: "100" } })).status === 404);

  const empty = await owner.call(`/api/gyms/${gym.id}/finance`);
  expect("sin pagos, la cobranza no se inventa", empty.status === 200 && empty.data.kpis.find((k) => k.id === "collection").value === null, JSON.stringify(empty.data.kpis?.find((k) => k.id === "collection")));

  const one = await owner.call(`/api/gyms/${gym.id}/payments`, "POST", { rows: [{ userId: ana.id, paidOn: lastMonth, amount: "32,50", plan: "mensual" }] });
  expect("pago uno por uno", one.status === 201 && one.data.saved === 1, JSON.stringify(one.data));
  const csv = await owner.call(`/api/gyms/${gym.id}/payments`, "POST", { rows: [
    { email: beto.email.toUpperCase(), paidOn: lastMonth, amount: "87", plan: "trimestral", months: "3", status: "pagado" },
    { email: ciro.email, paidOn: lastMonth, amount: "32", status: "pendiente" },
    { email: other.email, paidOn: lastMonth, amount: "32" },
    { email: ana.email, paidOn: "2026-13-40", amount: "32" },
    { email: ana.email, paidOn: lastMonth, amount: "-5" },
  ] });
  expect("CSV: guarda las válidas", csv.status === 201 && csv.data.saved === 2, JSON.stringify(csv.data));
  expect("CSV: rechaza a quien no es socio, fecha y monto inválidos", csv.data.rejectedCount === 3 && csv.data.rejected.map((r) => r.row).join() === "3,4,5", JSON.stringify(csv.data.rejected));
  expect("un pago de otro gimnasio no se acepta", (await other.call(`/api/gyms/${otherGym.id}/payments`, "POST", { rows: [{ userId: ana.id, paidOn: lastMonth, amount: "10" }] })).status === 400);
  expect("costo inválido", (await owner.call(`/api/gyms/${gym.id}/expenses`, "PUT", { month: month(-1), items: { arriendo: "mil" } })).status === 400);
  expect("categoría inválida", (await owner.call(`/api/gyms/${gym.id}/expenses`, "PUT", { month: month(-1), items: { yates: "10" } })).status === 400);
  expect("costos del mes", (await owner.call(`/api/gyms/${gym.id}/expenses`, "PUT", { month: month(-1), items: { arriendo: "60", nomina: "40,00" } })).status === 200);

  const fin = (await owner.call(`/api/gyms/${gym.id}/finance`)).data;
  const kpi = (id) => fin.kpis.find((k) => k.id === id);
  const row = fin.months.find((m) => m.month === month(-1));
  expect("ingresos cobrados del mes", row.revenue === 119.5, row.revenue);
  expect("pendiente del mes", row.pending === 32, row.pending);
  expect("cobranza = cobrado ÷ (cobrado + pendiente)", Math.abs(kpi("collection").value - 119.5 / 151.5) < 1e-9, kpi("collection").value);
  expect("margen = (ingresos − costos) ÷ ingresos", Math.abs(kpi("margin").value - (119.5 - 100) / 119.5) < 1e-9, kpi("margin").value);
  expect("ingreso por socio activo (1 activo el mes pasado)", kpi("revenuePerMember").value === 119.5, kpi("revenuePerMember").value);
  expect("churn: 1 de 2 no volvió", kpi("churn").value === 0.5 && row.churned === 1, JSON.stringify({ churn: kpi("churn").value, churned: row.churned }));
  expect("hábito: nadie con 8+ sesiones", kpi("habit").value === 0);
  expect("cada meta dice de dónde sale", fin.kpis.every((k) => k.basis && k.note));
  expect("el costo queda por categoría", fin.expenses.filter((e) => e.month === month(-1)).length === 2);
  expect("lista de pagos con nombres", fin.recentPayments.length === 3 && fin.recentPayments.every((p) => p.displayName));

  const payment = fin.recentPayments[0];
  expect("otro dueño no borra el pago", (await other.call(`/api/gyms/${gym.id}/payments/${payment.id}`, "DELETE")).status === 404);
  expect("el dueño borra un pago", (await owner.call(`/api/gyms/${gym.id}/payments/${payment.id}`, "DELETE")).status === 200);
  expect("borrar quitar el costo vacío", (await owner.call(`/api/gyms/${gym.id}/expenses`, "PUT", { month: month(-1), items: { nomina: "" } })).status === 200
    && (await owner.call(`/api/gyms/${gym.id}/finance`)).data.expenses.filter((e) => e.month === month(-1)).length === 1);
} finally {
  cleanup();
}

console.log(failures ? `RESULTADO: ${failures} caso(s) fallan` : "RESULTADO: todos los casos pasan");
process.exit(failures ? 1 : 0);
