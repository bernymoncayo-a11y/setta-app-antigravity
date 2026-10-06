// Check of gym isolation against `wrangler dev` + the local D1, through the
// API only. Two gyms with an owner, a coach and members each: nobody reaches a
// gym they do not belong to, a member never reaches another member's data, and
// only the owner changes roles.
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
  d1(`DELETE FROM gyms WHERE id IN (SELECT gm.gym_id FROM gym_members gm JOIN users u ON u.id = gm.user_id WHERE u.email LIKE 'local-gym-%@example.test')`);
  d1("DELETE FROM users WHERE email LIKE 'local-gym-%@example.test'");
}

let failures = 0;
const expect = (label, ok, detail = "") => {
  if (!ok) failures += 1;
  console.log(`${ok ? "OK   " : "FALLA"} ${label}${detail !== "" ? ` -> ${detail}` : ""}`);
};

async function account(name) {
  const response = await fetch(`${BASE}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: `local-gym-${name.toLowerCase()}-${RUN}@example.test`, displayName: `Prueba ${name}`, password: randomBytes(18).toString("base64url") }),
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
const daysAgo = (days) => new Date(Date.parse(`${today}T12:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10);
const workout = (name, weight, workoutDate = today) => ({
  name, workoutDate, durationMinutes: 45, saveToken: `${name}-${RUN}-${randomBytes(4).toString("hex")}`,
  sets: [{ exercise: "Press banca", exerciseSlug: "press-banca", muscleGroup: "Pecho", weight, reps: 8, rir: 2 }],
});

cleanup();
try {
  const [ana, bruno, carla, dario, elena, felix] = await Promise.all(
    ["Ana", "Bruno", "Carla", "Dario", "Elena", "Felix"].map(account),
  );
  // Gym 1: Ana owner, Elena coach, Bruno and Felix members. Gym 2: Carla owner, Dario member.
  const one = await ana.call("/api/gyms", "POST", { name: `Local Uno ${RUN}`, brandColor: "#3fa7ff" });
  expect("crear gimnasio 1", one.status === 201 && one.data.gym.role === "owner", one.status);
  const two = await carla.call("/api/gyms", "POST", { name: `Local Dos ${RUN}` });
  expect("crear gimnasio 2", two.status === 201, two.status);
  const gym1 = one.data.gym;
  const gym2 = two.data.gym;
  expect("el dueño ve el código", /^[A-Z2-9]{8}$/.test(gym1.inviteCode || ""), gym1.inviteCode);

  expect("color inválido rechazado", (await ana.call("/api/gyms", "POST", { name: "Local Mal", brandColor: "naranja" })).status === 400);
  expect("vista previa de la invitación sin sesión", (await (await fetch(`${BASE}/api/gyms/invite?code=${gym1.inviteCode}`)).json()).gym?.name === gym1.name);
  expect("código inexistente", (await bruno.call("/api/gyms/join", "POST", { code: "ZZZZZZZZ" })).status === 404);

  const joined = await bruno.call("/api/gyms/join", "POST", { code: gym1.inviteCode.toLowerCase() });
  expect("socio se une con el código (minúsculas)", joined.status === 200 && joined.data.gym.role === "member", joined.status);
  expect("el socio no ve el código", joined.data.gym?.inviteCode === null);
  expect("unirse dos veces no duplica", (await bruno.call("/api/gyms/join", "POST", { code: gym1.inviteCode })).status === 200);
  await felix.call("/api/gyms/join", "POST", { code: gym1.inviteCode });
  await elena.call("/api/gyms/join", "POST", { code: gym1.inviteCode });
  await dario.call("/api/gyms/join", "POST", { code: gym2.inviteCode });

  // Roles: only the owner changes them, and only inside their own gym.
  expect("el dueño nombra entrenadora", (await ana.call(`/api/gyms/${gym1.id}/members/${elena.id}`, "PATCH", { role: "coach" })).status === 200);
  expect("un socio no cambia roles", (await bruno.call(`/api/gyms/${gym1.id}/members/${bruno.id}`, "PATCH", { role: "owner" })).status === 403);
  expect("un entrenador no cambia roles", (await elena.call(`/api/gyms/${gym1.id}/members/${felix.id}`, "PATCH", { role: "coach" })).status === 403);
  expect("el dueño de otro gimnasio no cambia roles", (await carla.call(`/api/gyms/${gym1.id}/members/${bruno.id}`, "PATCH", { role: "coach" })).status === 404);
  expect("no se cambia el rol de alguien de otro gimnasio", (await ana.call(`/api/gyms/${gym1.id}/members/${dario.id}`, "PATCH", { role: "coach" })).status === 404);
  expect("rol inválido", (await ana.call(`/api/gyms/${gym1.id}/members/${bruno.id}`, "PATCH", { role: "admin" })).status === 400);
  expect("el único dueño no se quita el rol", (await ana.call(`/api/gyms/${gym1.id}/members/${ana.id}`, "PATCH", { role: "member" })).status === 409);

  // Member lists.
  const list = await ana.call(`/api/gyms/${gym1.id}/members`);
  const names = (list.data.members || []).map((member) => member.userId);
  expect("el dueño lista a sus socios", list.status === 200 && [ana, bruno, elena, felix].every((who) => names.includes(who.id)), names.length);
  expect("la lista no incluye a otro gimnasio", !names.includes(dario.id) && !names.includes(carla.id));
  expect("la lista no expone correos", (list.data.members || []).every((member) => !("email" in member)));
  expect("la entrenadora lista a los socios", (await elena.call(`/api/gyms/${gym1.id}/members`)).status === 200);
  expect("un socio no lista a los demás", (await bruno.call(`/api/gyms/${gym1.id}/members`)).status === 403);
  expect("el dueño de otro gimnasio no lista", (await carla.call(`/api/gyms/${gym1.id}/members`)).status === 404);
  expect("un socio de otro gimnasio no lista", (await dario.call(`/api/gyms/${gym1.id}/members`)).status === 404);
  const paged = await ana.call(`/api/gyms/${gym1.id}/members?limit=2`);
  expect("la lista se pagina", paged.data.members?.length === 2 && paged.data.nextOffset === 2, JSON.stringify({ n: paged.data.members?.length, next: paged.data.nextOffset }));

  // Workouts stay private to their owner, gym or no gym.
  const saved = await bruno.call("/api/workouts", "POST", workout("Pecho Bruno", 60));
  await dario.call("/api/workouts", "POST", workout("Pecho Dario", 70));
  const felixWorkouts = await felix.call("/api/workouts");
  expect("un socio no ve sesiones de otro socio", felixWorkouts.data.workouts?.length === 0);
  const anaWorkouts = await ana.call("/api/workouts");
  expect("el dueño no recibe sesiones de socios en /api/workouts", anaWorkouts.data.workouts?.length === 0);
  expect("nadie borra la sesión de un socio", (await ana.call(`/api/workouts?id=${saved.data.workout.id}`, "DELETE")).status === 404);

  // Panel: aggregated, only this gym's members, only staff.
  await bruno.call("/api/workouts", "POST", workout("Pecho Bruno", 55, daysAgo(20)));
  await felix.call("/api/workouts", "POST", workout("Pecho Felix", 40, daysAgo(15)));
  await dario.call("/api/workouts", "POST", workout("Pecho Dario", 50, daysAgo(20)));
  const panel = await ana.call(`/api/gyms/${gym1.id}/dashboard`);
  const summary = panel.data.summary || {};
  expect("panel: cuenta solo a los socios del gimnasio", summary.members === 2 && summary.sessionsThisWeek === 1, JSON.stringify(summary));
  expect("panel: quién entrenó y quién está en riesgo", summary.trainedThisWeek === 1 && summary.atRisk === 1, JSON.stringify(summary));
  expect("panel: récord de la semana de un socio", panel.data.records?.length === 1 && panel.data.records[0].userId === bruno.id && panel.data.records[0].exercise === "Press de banca con barra", JSON.stringify(panel.data.records));
  const panel2 = await carla.call(`/api/gyms/${gym2.id}/dashboard`);
  expect("panel del otro gimnasio: no mezcla socios", panel2.data.summary?.members === 1 && panel2.data.records?.length === 1 && panel2.data.records[0].userId === dario.id, JSON.stringify(panel2.data.summary));
  expect("panel: la entrenadora lo ve", (await elena.call(`/api/gyms/${gym1.id}/dashboard`)).status === 200);
  expect("panel: un socio no lo ve", (await bruno.call(`/api/gyms/${gym1.id}/dashboard`)).status === 403);
  expect("panel: el dueño de otro gimnasio no lo ve", (await carla.call(`/api/gyms/${gym1.id}/dashboard`)).status === 404);
  const risk = await ana.call(`/api/gyms/${gym1.id}/members?filter=risk`);
  expect("socios en riesgo: solo quien lleva 10 días o más", JSON.stringify(risk.data.members?.map((member) => member.userId)) === JSON.stringify([felix.id]), JSON.stringify(risk.data.members));
  const row = (await ana.call(`/api/gyms/${gym1.id}/members`)).data.members.find((member) => member.userId === bruno.id);
  expect("fila del socio: última sesión y semana contra su meta", row.lastWorkoutDate === today && row.weekDays === 1 && row.weekGoal === 3 && row.atRisk === false, JSON.stringify(row));
  expect("fila del socio: sin series, notas ni molestias", Object.keys(row).every((key) => ["userId", "displayName", "role", "joinedAt", "lastWorkoutDate", "weekDays", "weekGoal", "atRisk"].includes(key)), Object.keys(row).join(","));

  // Routines: built by staff from the catalog, assigned only inside the gym.
  const template = { name: "Fuerza A", notes: "Calienta 10 minutos.", exercises: [
    { exerciseSlug: "sentadilla-barra", sets: 4, reps: 6, rir: 2 },
    { exerciseSlug: "press-banca-barra", sets: 3, reps: 8, rir: 2 },
  ] };
  const created = await elena.call(`/api/gyms/${gym1.id}/routines`, "POST", template);
  const routine = created.data.routine;
  expect("la entrenadora crea una rutina con el catálogo", created.status === 201 && routine.exercises[0].exercise === "Sentadilla con barra" && routine.exercises[0].muscleGroup === "Piernas", created.status);
  expect("ejercicio fuera del catálogo rechazado", (await elena.call(`/api/gyms/${gym1.id}/routines`, "POST", { ...template, exercises: [{ exerciseSlug: "inventado", sets: 3, reps: 8, rir: 2 }] })).status === 400);
  expect("series fuera de rango rechazadas", (await elena.call(`/api/gyms/${gym1.id}/routines`, "POST", { ...template, exercises: [{ exerciseSlug: "prensa", sets: 11, reps: 8, rir: 2 }] })).status === 400);
  expect("un socio no crea rutinas", (await bruno.call(`/api/gyms/${gym1.id}/routines`, "POST", template)).status === 403);
  expect("un socio no lista las rutinas del gimnasio", (await bruno.call(`/api/gyms/${gym1.id}/routines`)).status === 403);
  expect("el dueño de otro gimnasio no crea rutinas aquí", (await carla.call(`/api/gyms/${gym1.id}/routines`, "POST", template)).status === 404);
  const assigned = await elena.call(`/api/gyms/${gym1.id}/routines/${routine.id}/assignments`, "PUT", { add: [bruno.id, felix.id] });
  expect("la entrenadora asigna a dos socios", assigned.status === 200 && assigned.data.userIds.length === 2, JSON.stringify(assigned.data));
  expect("no se asigna a alguien de otro gimnasio", (await elena.call(`/api/gyms/${gym1.id}/routines/${routine.id}/assignments`, "PUT", { add: [dario.id] })).status === 404);
  expect("otro gimnasio no asigna esta rutina por su ruta", (await carla.call(`/api/gyms/${gym2.id}/routines/${routine.id}/assignments`, "PUT", { add: [dario.id] })).status === 404);
  expect("otro gimnasio no borra esta rutina por su ruta", (await carla.call(`/api/gyms/${gym2.id}/routines/${routine.id}`, "DELETE")).status === 404);
  expect("otro gimnasio no edita esta rutina por su ruta", (await carla.call(`/api/gyms/${gym2.id}/routines/${routine.id}`, "PUT", template)).status === 404);
  const mine = await bruno.call("/api/gyms/routines");
  expect("el socio ve su rutina asignada con sus ejercicios", mine.data.routines?.length === 1 && mine.data.routines[0].exercises.length === 2 && mine.data.routines[0].gymName === gym1.name, JSON.stringify(mine.data.routines?.map((item) => item.name)));
  expect("un socio de otro gimnasio no la ve", (await dario.call("/api/gyms/routines")).data.routines?.length === 0);
  const listed = await ana.call(`/api/gyms/${gym1.id}/routines`);
  expect("el dueño ve la rutina y a cuántos está asignada", listed.data.routines?.[0]?.assignedCount === 2, JSON.stringify(listed.data.routines?.map((item) => item.assignedCount)));
  const edited = await elena.call(`/api/gyms/${gym1.id}/routines/${routine.id}`, "PUT", { ...template, name: "Fuerza A2", exercises: template.exercises.slice(0, 1) });
  expect("editar reemplaza la rutina", edited.status === 200 && edited.data.routine.name === "Fuerza A2" && edited.data.routine.exercises.length === 1);
  const search = await ana.call(`/api/gyms/${gym1.id}/members?q=bru`);
  expect("buscar socios por nombre", JSON.stringify(search.data.members?.map((member) => member.userId)) === JSON.stringify([bruno.id]), JSON.stringify(search.data.members?.map((member) => member.displayName)));
  expect("la búsqueda trata % como texto", (await ana.call(`/api/gyms/${gym1.id}/members?q=%25`)).data.members?.length === 0);

  // Brand: name and color, owner only.
  expect("la entrenadora no cambia la marca", (await elena.call(`/api/gyms/${gym1.id}`, "PATCH", { name: "Otro", brandColor: "#22d3ee" })).status === 403);
  expect("un socio no cambia la marca", (await bruno.call(`/api/gyms/${gym1.id}`, "PATCH", { name: "Otro", brandColor: "#22d3ee" })).status === 403);
  expect("otro dueño no cambia la marca", (await carla.call(`/api/gyms/${gym1.id}`, "PATCH", { name: "Otro", brandColor: "#22d3ee" })).status === 404);
  expect("color de marca inválido", (await ana.call(`/api/gyms/${gym1.id}`, "PATCH", { name: gym1.name, brandColor: "#22d3e" })).status === 400);
  const branded = await ana.call(`/api/gyms/${gym1.id}`, "PATCH", { name: `${gym1.name} Centro`, brandColor: "#22D3EE" });
  expect("el dueño cambia nombre y color", branded.status === 200 && branded.data.gym.brandColor === "#22d3ee", JSON.stringify(branded.data.gym?.brandColor));
  const seen = (await bruno.call("/api/gyms")).data.gyms[0];
  expect("el socio ve la marca nueva", seen.name === `${gym1.name} Centro` && seen.brandColor === "#22d3ee", seen.name);

  // Invite code rotation and leaving.
  expect("una entrenadora no renueva el código", (await elena.call(`/api/gyms/${gym1.id}/invite`, "POST")).status === 403);
  const rotated = await ana.call(`/api/gyms/${gym1.id}/invite`, "POST");
  expect("el dueño renueva el código", rotated.status === 200 && rotated.data.gym.inviteCode !== gym1.inviteCode);
  expect("el código anterior deja de servir", (await carla.call("/api/gyms/join", "POST", { code: gym1.inviteCode })).status === 404);
  expect("el único dueño no puede salir", (await ana.call(`/api/gyms/${gym1.id}/leave`, "POST")).status === 409);
  expect("un socio sale", (await felix.call(`/api/gyms/${gym1.id}/leave`, "POST")).status === 200);
  const afterLeave = (await ana.call(`/api/gyms/${gym1.id}/members`)).data.members.map((member) => member.userId);
  expect("quien sale desaparece de la lista", !afterLeave.includes(felix.id));
  expect("quien sale ya no tiene el gimnasio", (await felix.call("/api/gyms")).data.gyms.length === 0);
  expect("quien sale no reaparece por la ruta del gimnasio", (await felix.call(`/api/gyms/${gym1.id}/members`)).status === 404);
  expect("quien sale deja de ver las rutinas del gimnasio", (await felix.call("/api/gyms/routines")).data.routines?.length === 0);
  expect("y deja de contar en la asignación", JSON.stringify((await ana.call(`/api/gyms/${gym1.id}/routines/${routine.id}/assignments`)).data.userIds) === JSON.stringify([bruno.id]));
  expect("borrar la rutina se la quita al socio", (await ana.call(`/api/gyms/${gym1.id}/routines/${routine.id}`, "DELETE")).status === 200 && (await bruno.call("/api/gyms/routines")).data.routines?.length === 0);
  expect("dario solo ve su gimnasio", JSON.stringify((await dario.call("/api/gyms")).data.gyms.map((gym) => gym.id)) === JSON.stringify([gym2.id]));
} finally {
  cleanup();
}

console.log(failures ? `RESULTADO: ${failures} caso(s) fallan` : "RESULTADO: todos los casos pasan");
process.exit(failures ? 1 : 0);
