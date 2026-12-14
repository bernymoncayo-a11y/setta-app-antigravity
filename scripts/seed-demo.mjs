// Simulated first year of SETTA as a company (selling the app to gyms), for the
// demo deployment and the class presentation. Small on purpose: one founder,
// 14 gyms contacted into pilots over 12 months, 12 that start paying (at least
// one new paying gym every month), 1 that cancels, 1 pilot that did not convert
// and 1 pilot still running. It prints SQL; nothing here is real data.
//
//   node scripts/seed-demo.mjs > seed.sql                 # year ending last month
//   node scripts/seed-demo.mjs 2026-12-10 > seed.sql      # fixed "today"
//
// Accounts are <slug>-<n>@demo.setta.test without a password: nobody can sign
// in with them. IDs start high so they never collide with real sign-ups.

// --refresh-from=N: the base already holds the first N gyms of an earlier seed (same order and ids).
// Rewrite only SETTA's business tables and add the gyms from N on, with ids that cannot collide.
// It writes a few thousand rows instead of the whole year (D1's free tier caps daily row writes).
const args = process.argv.slice(2);
// --reseed: the base holds a mix of earlier seeds. Delete every simulated account and gym (cascading their
// sessions, members and routines) and load the whole year again, with ids above any real sign-up.
const reseed = args.includes("--reseed");
const refreshFrom = Number((args.find((a) => a.startsWith("--refresh-from=")) || "").split("=")[1]) || 0;
const today = args.find((a) => /^\d{4}-\d{2}-\d{2}$/.test(a)) || new Date().toISOString().slice(0, 10);
const current = today.slice(0, 7);

let seed = 20261210;
const rand = () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};
const pick = (list) => list[Math.floor(rand() * list.length)];
const q = (value) => (value === null ? "NULL" : typeof value === "number" ? String(value) : `'${String(value).replace(/'/g, "''")}'`);

function monthShift(ym, delta) {
  const [y, m] = ym.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1 + delta, 1));
  return date.toISOString().slice(0, 7);
}
const day = (ym, d) => `${ym}-${String(d).padStart(2, "0")}`;
const monthEnd = (ym) => new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)), 0)).toISOString().slice(0, 10);
const addDays = (date, n) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
// Month 1 of the simulated year is 12 months before the current one.
const M = (n) => monthShift(current, n - 13);

// The simulated first year of SETTA, calibrated to the market (see docs/PRODUCT_ROADMAP.md, «Mercado de Quito»):
// only Quito; gyms of 1.500 to 9.500 users a month (the two real pilots have about 3.000 and 6.000);
// 28 pilots, of which 11 pay (about 40 %, the range of sales-assisted B2B pilots, 30–50 %);
// 2 cancellations in the year (about 3 % a month, the low end of SMB SaaS, 3–7 %).
// pilot: month the free pilot starts (1..13); pays: month it starts paying; ends: last day paying;
// cancelled: the pilot ended without paying. coach: share of new members whose trainer assigns a routine.
// late: the last closed month's fee is still pending.
const GYMS = [
  { name: "Fuerza Norte", users: 3000, pilot: [1, 6], pays: [2, 6] },
  { name: "Titán Gym Sur", users: 6000, pilot: [1, 20], pays: [3, 3] },
  { name: "Cuerpo Activo", users: 1800, pilot: [2, 10], cancelled: [3, 10], coach: 0.2 },
  { name: "Power House La Carolina", users: 4100, pilot: [2, 24], cancelled: [3, 24], coach: 0.25 },
  { name: "Iron Box Cumbayá", users: 2400, pilot: [3, 2], pays: [4, 2] },
  { name: "Zona Fit Valle", users: 3800, pilot: [3, 25], pays: [5, 6], ends: [9, 30], coach: 0.15 },
  { name: "Olimpo Gym", users: 2200, pilot: [4, 8], cancelled: [5, 8], coach: 0.2 },
  { name: "Spartan Fit Calderón", users: 2900, pilot: [4, 20], cancelled: [5, 20], coach: 0.3 },
  { name: "Box Andino", users: 2600, pilot: [5, 4], pays: [6, 4] },
  { name: "Kinetic Club", users: 7500, pilot: [5, 22], pays: [7, 1] },
  { name: "Gym Forma", users: 1600, pilot: [6, 3], cancelled: [7, 3], coach: 0.2 },
  { name: "Atlas Training Carcelén", users: 4200, pilot: [6, 15], pays: [8, 1], ends: [11, 30], coach: 0.15 },
  { name: "Alpha Strength", users: 3300, pilot: [7, 1], cancelled: [8, 1], coach: 0.3 },
  { name: "Movimiento Gym Conocoto", users: 3500, pilot: [7, 20], pays: [9, 2], coach: 0.3 },
  { name: "Barrio Fit San Rafael", users: 1900, pilot: [8, 5], cancelled: [9, 5], coach: 0.2 },
  { name: "Endurance Club", users: 5200, pilot: [8, 18], cancelled: [9, 18], coach: 0.25 },
  { name: "Ritmo Cross Tumbaco", users: 1900, pilot: [9, 1], pays: [10, 1] },
  { name: "Mega Fit El Inca", users: 4600, pilot: [9, 12], cancelled: [10, 12], coach: 0.2 },
  { name: "Rocca Gym", users: 2300, pilot: [9, 24], cancelled: [10, 24], coach: 0.3 },
  { name: "Vértice Fitness", users: 6500, pilot: [10, 1], pays: [11, 3] },
  { name: "Templo Fitness", users: 2700, pilot: [10, 10], cancelled: [11, 10], coach: 0.2 },
  { name: "Factor Fit", users: 3100, pilot: [10, 22], cancelled: [11, 22], coach: 0.25 },
  { name: "Núcleo Gym Quitumbe", users: 2800, pilot: [11, 3], pays: [12, 3], late: true },
  { name: "Bloque Gym", users: 2000, pilot: [11, 14], cancelled: [12, 14], coach: 0.2 },
  { name: "Vital Sport Cotocollao", users: 3600, pilot: [11, 25], cancelled: [12, 25], coach: 0.3 },
  { name: "Prime Fitness", users: 9500, pilot: [12, 1], cancelled: [13, 1], coach: 0.25 },
  { name: "Pura Energía", users: 3900, pilot: [12, 9] },
  { name: "Cima Gym Pomasqui", users: 2500, pilot: [13, 2] },
];
const COLORS = ["#ff9d2e", "#3fb6a8", "#e2504c", "#8a7dff", "#f2c14e", "#4c9be8", "#5cc46f", "#ff6fa3", "#2fc4e0", "#d98b3a", "#7bc96f", "#b07cf2", "#f28c6b", "#5ab4f0"];
GYMS.forEach((gym, i) => { gym.city = "Quito"; gym.color = COLORS[i % COLORS.length]; gym.coach ??= 0.6; });
const LICENSE = (users) => (users <= 6000 ? 800 : users <= 9000 ? 1150 : 1500);
const FEE = 300;
const FIRST = ["Andrea", "Carlos", "Daniela", "Diego", "Gabriela", "José", "Karla", "Luis", "María", "Mateo", "Paula", "Santiago", "Sofía", "Valeria", "Juan", "Camila", "Esteban", "Fernanda", "Nicolás", "Isabel"];
const LAST = ["Andrade", "Benítez", "Cevallos", "Espinoza", "Guerrero", "Herrera", "Jaramillo", "Mora", "Naranjo", "Ortiz", "Paredes", "Quintero", "Rivas", "Salazar", "Torres", "Vásquez", "Yépez", "Zambrano"];
const ROUTINES = ["Fuerza tren superior", "Pierna y glúteo", "Full body principiante", "Empuje / tirón", "Hipertrofia 4 días"];
const WORKOUT_NAMES = ["Pecho y tríceps", "Espalda y bíceps", "Pierna", "Hombro y core", "Full body", "Glúteo y femoral", "Empuje", "Tirón"];

const out = ["-- SETTA demo: simulated first year (generated by scripts/seed-demo.mjs)", "PRAGMA foreign_keys = ON;"];
const users = [];
const members = [];
const workouts = [];
let userId = reseed ? 2000000 : 900000;
let currentFresh = true;
const newUser = (slug, n, createdAt) => {
  userId += 1;
  users.push([userId, `${slug}-${n}@demo.setta.test`, `${pick(FIRST)} ${pick(LAST)}`, createdAt]);
  if (currentFresh) freshUsers.add(userId);
  return userId;
};

const contracts = [];
const charges = [];
const routines = [];
const coachUsage = [];
const monthsFrom = (a, b) => (Number(b.slice(0, 4)) - Number(a.slice(0, 4))) * 12 + Number(b.slice(5, 7)) - Number(a.slice(5, 7));
const assignments = [];
let routineId = reseed ? 2000000 : 90000;

const freshUsers = new Set();
GYMS.forEach((gym, index) => {
  const gymId = 9000 + index + 1;
  const fresh = !refreshFrom || index >= refreshFrom;
  if (refreshFrom && index === refreshFrom) { userId = 950000; routineId = 95000; }
  currentFresh = fresh;
  const slug = gym.name.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const pilotStart = day(M(gym.pilot[0]), gym.pilot[1]);
  if (pilotStart > today) return;
  const startDate = gym.pays && day(M(gym.pays[0]), gym.pays[1]) <= today ? day(M(gym.pays[0]), gym.pays[1]) : null;
  const endDate = gym.ends ? (gym.ends[1] === 31 ? monthEnd(M(gym.ends[0])) : day(M(gym.ends[0]), gym.ends[1]))
    : gym.cancelled ? day(M(gym.cancelled[0]), gym.cancelled[1]) : null;
  const status = endDate && endDate <= today ? "cancelado" : startDate ? "activo" : "piloto";
  const ownerId = newUser(slug, "dueno", `${pilotStart} 09:00:00`);
  if (fresh) out.push(`INSERT INTO gyms (id, name, slug, invite_code, brand_color, created_by_user_id, created_at) VALUES (${gymId}, ${q(gym.name)}, ${q(`${slug}-demo`)}, ${q(`DEMO${String(index + 1).padStart(4, "0")}`)}, ${q(gym.color)}, ${ownerId}, ${q(`${pilotStart} 09:00:00`)});`);
  members.push([gymId, ownerId, "owner", "active", `${pilotStart} 09:00:00`, `${pilotStart} 09:00:00`]);
  const coaches = [1, 2].map((n) => newUser(slug, `coach${n}`, `${pilotStart} 10:00:00`));
  coaches.forEach((id) => members.push([gymId, id, "coach", "active", `${pilotStart} 10:00:00`, `${pilotStart} 10:00:00`]));
  contracts.push([gymId, status, gym.users, LICENSE(gym.users) * 100, FEE * 100, gym.city, pilotStart, startDate, endDate]);

  // Charges: the license the month it starts paying, the fee each month it pays.
  if (startDate) {
    const startYm = startDate.slice(0, 7);
    const lastYm = (endDate || today).slice(0, 7);
    charges.push([gymId, "licencia", startYm, LICENSE(gym.users) * 100, "pagado", addDays(startDate, 3)]);
    for (let ym = startYm; ym <= lastYm && ym <= current; ym = monthShift(ym, 1)) {
      const due = day(ym, 5);
      if (due > today) break;
      // The newest gym pays late: last month's fee is still pending.
      const pending = ym === M(12) && gym.late;
      charges.push([gymId, "fee", ym, FEE * 100, pending ? "pendiente" : "pagado", pending ? null : addDays(due, Math.floor(rand() * 8))]);
    }
  }

  const gymRoutines = ROUTINES.slice(0, 3).map((name) => {
    routineId += 1;
    routines.push([routineId, gymId, name, coaches[0], `${addDays(pilotStart, 2)} 11:00:00`]);
    return routineId;
  });

  // Members sign up over time. About 4 % of the declared users end up with
  // the app after a year; a few leave each month.
  const lastActive = endDate && endDate < today ? endDate : today;
  let n = 0;
  let age = 0;
  for (let ym = pilotStart.slice(0, 7); ym <= lastActive.slice(0, 7); ym = monthShift(ym, 1), age += 1) {
    // The launch month brings most sign-ups; then a steady trickle.
    const joins = Math.round(gym.users * (age === 0 ? 0.012 : 0.0028) * (0.7 + rand() * 0.6));
    // Not every month a coach of the gym assigns routines.
    const coachActive = age === 0 || rand() < 0.6;
    for (let k = 0; k < joins; k += 1) {
      const joinDay = day(ym, 1 + Math.floor(rand() * 28));
      if (joinDay > lastActive || joinDay < pilotStart) continue;
      n += 1;
      const id = newUser(slug, n, `${joinDay} 18:00:00`);
      const frequency = pick([1, 1, 2, 2, 2, 3, 3, 4]) / 7; // sessions per day
      // Drivers of member churn as the sector reports them: a routine from a trainer keeps members
      // (about 86 % stay against 70 % without one), most who leave do it in their first 3 months,
      // and they train less in the weeks before leaving.
      const routine = coachActive && rand() < gym.coach;
      const stays = rand() < (routine ? 0.86 : 0.7);
      const leaves = stays ? null : addDays(joinDay, 20 + Math.floor(rand() ** 2 * 160));
      const left = leaves && leaves < lastActive;
      members.push([gymId, id, "member", left ? "left" : "active", `${joinDay} 18:00:00`, `${left ? leaves : joinDay} 18:00:00`]);
      const activates = rand() < 0.5;
      let date = activates ? addDays(joinDay, Math.floor(rand() * 6)) : addDays(joinDay, 8 + Math.floor(rand() * 20));
      const end = left ? leaves : lastActive;
      const fading = leaves ? addDays(leaves, -35) : null;
      while (date <= end) {
        workouts.push([id, pick(WORKOUT_NAMES), date, 45 + Math.floor(rand() * 40)]);
        const rate = fading && date >= fading ? frequency / 2.5 : frequency;
        date = addDays(date, Math.max(1, Math.round(-Math.log(1 - rand()) / rate)));
      }
      if (routine) {
        const assigned = addDays(joinDay, Math.floor(rand() * 10));
        if (assigned <= end) assignments.push([pick(gymRoutines), id, pick(coaches), `${assigned} 12:00:00`]);
      }
      // The Coach with AI arrives in month 9; about 1 in 10 active members uses it each month.
      if (M(9) <= end.slice(0, 7)) {
        for (let cm = M(9); cm <= end.slice(0, 7) && cm <= current; cm = monthShift(cm, 1)) {
          if (cm < joinDay.slice(0, 7) || rand() >= 0.07 + 0.01 * (monthsFrom(M(9), cm))) continue;
          const d = day(cm, 1 + Math.floor(rand() * 27));
          if (d > end || d > today || d < joinDay) continue;
          const msgs = 1 + Math.floor(rand() * 5);
          coachUsage.push([id, d, msgs, msgs * (1800 + Math.floor(rand() * 600)), msgs * (180 + Math.floor(rand() * 120))]);
        }
      }
    }
  }
});

// SETTA's costs: one founder with a salary of US$ 1.000, half of it product and support (nómina) and half
// selling (ventas, so the CAC carries it); Cloudflare Workers Paid and D1, GitHub, Figma, the Claude API
// (development plus the Coach per client gym), Meta campaigns, visits to gyms, and an accountant for the SRI.
const costs = [];
for (let i = 1; i <= 13; i += 1) {
  const ym = M(i);
  if (ym > current) break;
  const clients = contracts.filter((c) => c[7] && c[7] <= monthEnd(ym) && !(c[8] && c[8] < `${ym}-01`)).length;
  const newPilots = contracts.filter((c) => c[6].slice(0, 7) === ym).length;
  costs.push([ym, "nomina", 500 * 100]);
  costs.push([ym, "ventas", (500 + 35 * newPilots) * 100]);
  costs.push([ym, "infraestructura", (5 + 2 * clients) * 100]);
  costs.push([ym, "herramientas", (4 + 16 + 60 + 9 * clients) * 100]);
  costs.push([ym, "marketing", (i <= 3 ? 100 : 180) * 100]);
  costs.push([ym, "otros", 60 * 100]);
}

const chunk = (rows, size = 200) => Array.from({ length: Math.ceil(rows.length / size) }, (_, i) => rows.slice(i * size, i * size + size));
const insert = (table, columns, rows) => {
  for (const part of chunk(rows)) out.push(`INSERT INTO ${table} (${columns}) VALUES\n${part.map((r) => `(${r.map(q).join(", ")})`).join(",\n")};`);
};
// Users first (gyms reference their owner), so move the gym inserts after them.
const gymLines = out.splice(2);
const freshGym = (row) => !refreshFrom || row[0] > 9000 + refreshFrom;
const freshUser = (id) => !refreshFrom || freshUsers.has(id);
if (reseed) out.push(
  "DELETE FROM workouts WHERE user_id IN (SELECT id FROM users WHERE email LIKE '%@demo.setta.test');",
  "DELETE FROM coach_usage WHERE user_id IN (SELECT id FROM users WHERE email LIKE '%@demo.setta.test');",
  "DELETE FROM setta_charges; DELETE FROM setta_contracts; DELETE FROM setta_costs; DELETE FROM setta_market;",
  "DELETE FROM gyms WHERE id BETWEEN 9001 AND 9100;",
  "DELETE FROM users WHERE email LIKE '%@demo.setta.test';",
);
if (refreshFrom) out.push("DELETE FROM setta_charges WHERE gym_id BETWEEN 9001 AND 9100;", "DELETE FROM setta_contracts WHERE gym_id BETWEEN 9001 AND 9100;", "DELETE FROM setta_costs;", "DELETE FROM setta_market;");
insert("users", "id, email, display_name, created_at", users.filter((u) => freshUser(u[0])));
out.push(...gymLines);
insert("gym_members", "gym_id, user_id, role, status, joined_at, updated_at", members.filter(freshGym));
insert("gym_routines", "id, gym_id, name, created_by_user_id, created_at", routines.filter((r) => !refreshFrom || r[1] > 9000 + refreshFrom));
insert("gym_routine_assignments", "routine_id, user_id, assigned_by_user_id, assigned_at", assignments.filter((r) => freshUser(r[1])));
insert("workouts", "user_id, name, workout_date, duration_minutes", workouts.filter((w) => freshUser(w[0])));
insert("setta_contracts", "gym_id, status, declared_users, license_cents, monthly_fee_cents, city, pilot_start, start_date, end_date", contracts);
insert("setta_charges", "gym_id, concept, period, amount_cents, status, paid_on", charges);
insert("setta_costs", "month, category, amount_cents", costs);
// Quito's market for SETTA: about 700 gyms before the pandemic and about 400 after it (El Comercio, 2021);
// licences doubled between 2019 and 2024 and tripled in 2025 (Primicias), so about 800 to 1.000 today.
// SETTA sells to independent weight-training gyms with 1.500 users a month or more.
insert("setta_market", "scenario, gyms, basis", [
  ["conservador", 100, "Quito: unos 800 gimnasios hoy y 1 de cada 8 independiente de musculación con 1.500 usuarios o más"],
  ["base", 150, "Quito: unos 1.000 gimnasios hoy (400 en 2021 según El Comercio; licencias duplicadas 2019–2024 según Primicias) y 15 % de nuestro tamaño"],
  ["optimista", 220, "Quito: unos 1.000 gimnasios hoy y 22 % de nuestro tamaño, sumando cadenas pequeñas de 2 o 3 sedes"],
]);
insert("coach_usage", "user_id, day, messages, input_tokens, output_tokens", coachUsage.filter((r) => freshUser(r[0])));

// --count: only the number of contracts this seed writes today (the deploy compares it with the base).
if (args.includes("--count")) console.log(contracts.length);
else console.log(out.join("\n"));
console.error(`seed: ${GYMS.length} gimnasios, ${users.length} cuentas, ${workouts.length} sesiones, ${charges.length} cobros, hoy ${today}`);
