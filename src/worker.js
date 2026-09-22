import { scrypt as nodeScrypt } from "node:crypto";
import { promisify } from "node:util";

const SESSION_COOKIE = "setta_session";
const SESSION_DAYS = 30;
const PBKDF2_ITERATIONS = 210_000;
const PASSWORD_SCHEME = "scrypt-v1";
const SCRYPT_KEY_LENGTH = 32;
const scrypt = promisify(nodeScrypt);

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    try {
      if (url.pathname.startsWith("/api/")) {
        return await handleApi(request, env, url);
      }

      return secureAssetResponse(await env.ASSETS.fetch(request));
    } catch (error) {
      console.error("SETTA request failed", error);
      return json({ error: "SETTA no pudo completar la solicitud." }, 500);
    }
  },
};

async function handleApi(request, env, url) {
  if (request.method === "POST" && url.pathname === "/api/auth/register") {
    return register(request, env);
  }
  if (request.method === "POST" && url.pathname === "/api/auth/login") {
    return login(request, env);
  }
  if (request.method === "POST" && url.pathname === "/api/auth/logout") {
    return logout(request, env);
  }

  const user = await requireUser(request, env);
  if (user instanceof Response) return user;

  if (request.method === "GET" && url.pathname === "/api/auth/me") {
    return json({ user: publicUser(user) });
  }

  if (url.pathname === "/api/training-profile") {
    if (request.method === "GET") return getTrainingProfile(env, user.id);
    if (request.method === "PUT") return putTrainingProfile(request, env, user.id);
    if (request.method === "PATCH") return patchTrainingProfile(request, env, user.id);
  }

  if (url.pathname === "/api/workouts") {
    if (request.method === "GET") return listWorkouts(env, user.id);
    if (request.method === "POST") return createWorkout(request, env, user.id);
    if (request.method === "PUT") return updateWorkout(request, env, user.id);
    if (request.method === "DELETE") return deleteWorkout(env, user.id, url.searchParams.get("id"));
  }

  return json({ error: "Ruta no encontrada." }, 404);
}

function secureAssetResponse(response) {
  const headers = new Headers(response.headers);
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("X-Frame-Options", "DENY");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  headers.set(
    "Content-Security-Policy",
    "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; manifest-src 'self'; worker-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
  );
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

async function register(request, env) {
  const body = await readJson(request);
  const email = normalizeEmail(body.email);
  const displayName = String(body.displayName || "").trim();
  const password = String(body.password || "");

  if (!email || !displayName || password.length < 10) {
    return json({ error: "Usa un correo válido, tu nombre y una contraseña de al menos 10 caracteres." }, 400);
  }

  const salt = randomToken(16);
  const passwordHash = await hashPassword(password, salt);

  try {
    const created = await env.SETTA_DB.prepare(
      `INSERT INTO users (email, display_name, password_hash, password_salt)
       VALUES (?, ?, ?, ?) RETURNING id, email, display_name, created_at`,
    ).bind(email, displayName, passwordHash, salt).first();

    const response = json({ user: publicUser(created) }, 201);
    return issueSession(response, env, created.id);
  } catch (error) {
    if (String(error).toLowerCase().includes("unique")) {
      return json({ error: "Ese correo ya tiene una cuenta en SETTA." }, 409);
    }
    throw error;
  }
}

async function login(request, env) {
  const body = await readJson(request);
  const email = normalizeEmail(body.email);
  const password = String(body.password || "");
  const user = await env.SETTA_DB.prepare(
    `SELECT id, email, display_name, password_hash, password_salt, created_at
     FROM users WHERE email = ? COLLATE NOCASE`,
  ).bind(email).first();

  if (!user?.password_hash || !user?.password_salt) {
    return json({ error: "Correo o contraseña incorrectos." }, 401);
  }

  const validPassword = await verifyPassword(password, user.password_salt, user.password_hash);
  if (!validPassword) {
    return json({ error: "Correo o contraseña incorrectos." }, 401);
  }

  const response = json({ user: publicUser(user) });
  return issueSession(response, env, user.id);
}

async function logout(request, env) {
  const token = readCookie(request, SESSION_COOKIE);
  if (token) {
    await env.SETTA_DB.prepare("DELETE FROM sessions WHERE token_hash = ?")
      .bind(await sha256(token))
      .run();
  }

  const response = json({ ok: true });
  response.headers.append("Set-Cookie", `${SESSION_COOKIE}=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0`);
  return response;
}

async function requireUser(request, env) {
  const token = readCookie(request, SESSION_COOKIE);
  if (!token) return json({ error: "Inicia sesión para continuar." }, 401);

  const user = await env.SETTA_DB.prepare(
    `SELECT u.id, u.email, u.display_name, u.created_at
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ? AND s.expires_at > CURRENT_TIMESTAMP`,
  ).bind(await sha256(token)).first();

  return user || json({ error: "Tu sesión venció. Inicia sesión nuevamente." }, 401);
}

async function issueSession(response, env, userId) {
  const token = randomToken(32);
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86400_000).toISOString();
  await env.SETTA_DB.prepare(
    "INSERT INTO sessions (user_id, token_hash, expires_at) VALUES (?, ?, ?)",
  ).bind(userId, await sha256(token), expiresAt).run();

  response.headers.append(
    "Set-Cookie",
    `${SESSION_COOKIE}=${token}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${SESSION_DAYS * 86400}`,
  );
  return response;
}

async function getTrainingProfile(env, userId) {
  const profile = await env.SETTA_DB.prepare(
    "SELECT * FROM training_profiles WHERE user_id = ?",
  ).bind(userId).first();
  return json({ profile: profile ? serializeProfile(profile) : null });
}

async function putTrainingProfile(request, env, userId) {
  const body = await readJson(request);
  const profile = validateProfile(body);
  if (profile.error) return json({ error: profile.error }, 400);

  await env.SETTA_DB.prepare(
    `INSERT INTO training_profiles (
      user_id, age, weight_kg, height_cm, has_trained_before, training_months,
      rir_familiarity, primary_goal, days_per_week, session_minutes, equipment,
      sleep_hours, has_limitations, limitations_note, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(user_id) DO UPDATE SET
      age = excluded.age,
      weight_kg = excluded.weight_kg,
      height_cm = excluded.height_cm,
      has_trained_before = excluded.has_trained_before,
      training_months = excluded.training_months,
      rir_familiarity = excluded.rir_familiarity,
      primary_goal = excluded.primary_goal,
      days_per_week = excluded.days_per_week,
      session_minutes = excluded.session_minutes,
      equipment = excluded.equipment,
      sleep_hours = excluded.sleep_hours,
      has_limitations = excluded.has_limitations,
      limitations_note = excluded.limitations_note,
      updated_at = CURRENT_TIMESTAMP`,
  ).bind(
    userId,
    profile.age,
    profile.weightKg,
    profile.heightCm,
    boolInt(profile.hasTrainedBefore),
    profile.trainingMonths,
    profile.rirFamiliarity,
    profile.primaryGoal,
    profile.daysPerWeek,
    profile.sessionMinutes,
    profile.equipment,
    profile.sleepHours,
    boolInt(profile.hasLimitations),
    profile.limitationsNote,
  ).run();

  return getTrainingProfile(env, userId);
}

async function patchTrainingProfile(request, env, userId) {
  const body = await readJson(request);
  if (body.action !== "complete_navigation_tutorial") {
    return json({ error: "Acción de perfil no reconocida." }, 400);
  }

  await env.SETTA_DB.prepare(
    `UPDATE training_profiles
     SET navigation_tutorial_completed_at = COALESCE(navigation_tutorial_completed_at, CURRENT_TIMESTAMP),
         updated_at = CURRENT_TIMESTAMP
     WHERE user_id = ?`,
  ).bind(userId).run();
  return getTrainingProfile(env, userId);
}

async function listWorkouts(env, userId) {
  const workouts = await env.SETTA_DB.prepare(
    `SELECT * FROM workouts
     WHERE user_id = ?
     ORDER BY workout_date DESC, id DESC`,
  ).bind(userId).all();

  if (!workouts.results.length) return json({ workouts: [] });
  const placeholders = workouts.results.map(() => "?").join(",");
  const sets = await env.SETTA_DB.prepare(
    `SELECT * FROM workout_sets
     WHERE workout_id IN (${placeholders})
     ORDER BY workout_id, set_order, id`,
  ).bind(...workouts.results.map((item) => item.id)).all();

  const grouped = new Map();
  for (const set of sets.results) {
    const list = grouped.get(set.workout_id) || [];
    list.push(serializeSet(set));
    grouped.set(set.workout_id, list);
  }

  return json({
    workouts: workouts.results.map((workout) => serializeWorkout(workout, grouped.get(workout.id) || [])),
  });
}

async function createWorkout(request, env, userId) {
  const body = await readJson(request);
  const workout = validateWorkout(body);
  if (workout.error) return json({ error: workout.error }, 400);

  if (workout.saveToken) {
    const existing = await env.SETTA_DB.prepare(
      "SELECT id FROM workouts WHERE user_id = ? AND save_token = ?",
    ).bind(userId, workout.saveToken).first();
    if (existing) return getWorkoutResponse(env, userId, existing.id);
  }

  const readiness = workout.readiness || {};
  const workoutId = Number(`${Date.now()}${String(crypto.getRandomValues(new Uint16Array(1))[0] % 1000).padStart(3, "0")}`);
  const statements = [env.SETTA_DB.prepare(
    `INSERT INTO workouts (
      id, user_id, name, workout_date, duration_minutes, notes, save_token,
      energy_level, recovery_level, issue_type, issue_area, issue_note
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).bind(
    workoutId,
    userId,
    workout.name,
    workout.workoutDate,
    workout.durationMinutes,
    workout.notes,
    workout.saveToken,
    readiness.energyLevel ?? null,
    readiness.recoveryLevel ?? null,
    readiness.issueType ?? null,
    readiness.issueArea ?? null,
    readiness.issueNote ?? null,
  ), ...workout.sets.map((set, index) => (
    env.SETTA_DB.prepare(
      `INSERT INTO workout_sets
       (workout_id, exercise, muscle_group, set_order, weight, reps, rir)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).bind(workoutId, set.exercise, set.muscleGroup, index, set.weight, set.reps, set.rir)
  ))];

  try {
    await env.SETTA_DB.batch(statements);
  } catch (error) {
    if (workout.saveToken && String(error).toLowerCase().includes("unique")) {
      const existing = await env.SETTA_DB.prepare(
        "SELECT id FROM workouts WHERE user_id = ? AND save_token = ?",
      ).bind(userId, workout.saveToken).first();
      if (existing) return getWorkoutResponse(env, userId, existing.id);
    }
    throw error;
  }

  return getWorkoutResponse(env, userId, workoutId, 201);
}

async function updateWorkout(request, env, userId) {
  const body = await readJson(request);
  const ids = Array.isArray(body.ids) ? [...new Set(body.ids.map(Number).filter(Number.isInteger))] : [];
  const workout = validateWorkout(body);
  if (!ids.length || workout.error) {
    return json({ error: workout.error || "No se indicó la sesión que debe actualizarse." }, 400);
  }

  const owned = await env.SETTA_DB.prepare(
    `SELECT id FROM workouts WHERE user_id = ? AND id IN (${ids.map(() => "?").join(",")}) ORDER BY id LIMIT 1`,
  ).bind(userId, ...ids).first();
  if (!owned) return json({ error: "Entrenamiento no encontrado." }, 404);

  const readiness = workout.readiness || {};
  const statements = [
    env.SETTA_DB.prepare(
      `UPDATE workouts SET name = ?, workout_date = ?, duration_minutes = ?, notes = ?,
       save_token = COALESCE(?, save_token), energy_level = ?, recovery_level = ?,
       issue_type = ?, issue_area = ?, issue_note = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ? AND user_id = ?`,
    ).bind(
      workout.name,
      workout.workoutDate,
      workout.durationMinutes,
      workout.notes,
      workout.saveToken,
      readiness.energyLevel ?? null,
      readiness.recoveryLevel ?? null,
      readiness.issueType ?? null,
      readiness.issueArea ?? null,
      readiness.issueNote ?? null,
      owned.id,
      userId,
    ),
    env.SETTA_DB.prepare("DELETE FROM workout_sets WHERE workout_id = ?").bind(owned.id),
    ...workout.sets.map((set, index) => env.SETTA_DB.prepare(
      `INSERT INTO workout_sets
       (workout_id, exercise, muscle_group, set_order, weight, reps, rir)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).bind(owned.id, set.exercise, set.muscleGroup, index, set.weight, set.reps, set.rir)),
  ];

  for (const id of ids.filter((id) => id !== owned.id)) {
    statements.push(env.SETTA_DB.prepare("DELETE FROM workouts WHERE id = ? AND user_id = ?").bind(id, userId));
  }
  await env.SETTA_DB.batch(statements);

  return getWorkoutResponse(env, userId, owned.id);
}

async function deleteWorkout(env, userId, rawId) {
  const id = Number(rawId);
  if (!Number.isInteger(id)) return json({ error: "ID de entrenamiento inválido." }, 400);
  const result = await env.SETTA_DB.prepare(
    "DELETE FROM workouts WHERE id = ? AND user_id = ?",
  ).bind(id, userId).run();
  if (!result.meta.changes) return json({ error: "Entrenamiento no encontrado." }, 404);
  return json({ ok: true });
}

async function getWorkoutResponse(env, userId, workoutId, status = 200) {
  const workout = await env.SETTA_DB.prepare(
    "SELECT * FROM workouts WHERE id = ? AND user_id = ?",
  ).bind(workoutId, userId).first();
  if (!workout) return json({ error: "Entrenamiento no encontrado." }, 404);
  const sets = await env.SETTA_DB.prepare(
    "SELECT * FROM workout_sets WHERE workout_id = ? ORDER BY set_order, id",
  ).bind(workoutId).all();
  return json({ workout: serializeWorkout(workout, sets.results.map(serializeSet)) }, status);
}

function validateProfile(body) {
  const profile = {
    age: Number(body.age),
    weightKg: Number(body.weightKg),
    heightCm: Number(body.heightCm),
    hasTrainedBefore: Boolean(body.hasTrainedBefore),
    trainingMonths: Math.round(Number(body.trainingMonths || 0)),
    rirFamiliarity: String(body.rirFamiliarity || "new"),
    primaryGoal: String(body.primaryGoal || "hypertrophy"),
    daysPerWeek: Number(body.daysPerWeek),
    sessionMinutes: Number(body.sessionMinutes),
    equipment: String(body.equipment || "commercial_gym"),
    sleepHours: Number(body.sleepHours),
    hasLimitations: Boolean(body.hasLimitations),
    limitationsNote: String(body.limitationsNote || "").trim().slice(0, 300),
  };

  if (!Number.isInteger(profile.age) || profile.age < 13 || profile.age > 90) profile.error = "Edad inválida.";
  else if (profile.weightKg < 25 || profile.weightKg > 350) profile.error = "Peso inválido.";
  else if (profile.heightCm < 100 || profile.heightCm > 250) profile.error = "Altura inválida.";
  else if (!Number.isInteger(profile.daysPerWeek) || profile.daysPerWeek < 1 || profile.daysPerWeek > 7) profile.error = "Frecuencia inválida.";
  else if (!Number.isInteger(profile.sessionMinutes) || profile.sessionMinutes < 15 || profile.sessionMinutes > 240) profile.error = "Duración de sesión inválida.";
  else if (profile.sleepHours < 3 || profile.sleepHours > 14) profile.error = "Horas de sueño inválidas.";
  else if (!["new", "basic", "confident"].includes(profile.rirFamiliarity)) profile.error = "Nivel de RIR inválido.";
  else if (!["strength", "hypertrophy", "recomposition", "general"].includes(profile.primaryGoal)) profile.error = "Objetivo inválido.";
  else if (!["commercial_gym", "home_gym", "bodyweight"].includes(profile.equipment)) profile.error = "Equipamiento inválido.";
  return profile;
}

function validateWorkout(body) {
  const workout = {
    name: String(body.name || "").trim(),
    workoutDate: String(body.workoutDate || ""),
    durationMinutes: Number(body.durationMinutes),
    notes: String(body.notes || "").trim(),
    saveToken: body.saveToken ? String(body.saveToken) : null,
    readiness: body.readiness || body.preparedReadiness || null,
    sets: Array.isArray(body.sets) ? body.sets.map((set) => ({
      exercise: String(set.exercise || "").trim(),
      muscleGroup: String(set.muscleGroup || "").trim(),
      weight: Number(set.weight),
      reps: Number(set.reps),
      rir: Number(set.rir),
    })) : [],
  };

  if (!workout.name || !/^\d{4}-\d{2}-\d{2}$/.test(workout.workoutDate)) workout.error = "Nombre o fecha inválidos.";
  else if (!Number.isInteger(workout.durationMinutes) || workout.durationMinutes < 1) workout.error = "Duración inválida.";
  else if (!workout.sets.length) workout.error = "Registra al menos una serie.";
  else if (workout.sets.some((set) => !set.exercise || !set.muscleGroup || set.weight < 0 || !Number.isInteger(set.reps) || set.reps < 1 || set.rir < 0 || set.rir > 5)) workout.error = "Hay una serie incompleta o inválida.";
  else if (workout.readiness && (
    ![1, 2, 3, 4, 5].includes(Number(workout.readiness.energyLevel)) ||
    ![1, 2, 3, 4, 5].includes(Number(workout.readiness.recoveryLevel)) ||
    !["none", "soreness", "discomfort"].includes(String(workout.readiness.issueType))
  )) workout.error = "El chequeo de recuperación es inválido.";
  return workout;
}

function serializeProfile(row) {
  return {
    userId: row.user_id,
    age: row.age,
    weightKg: row.weight_kg,
    heightCm: row.height_cm,
    hasTrainedBefore: Boolean(row.has_trained_before),
    trainingMonths: row.training_months,
    rirFamiliarity: row.rir_familiarity,
    primaryGoal: row.primary_goal,
    daysPerWeek: row.days_per_week,
    sessionMinutes: row.session_minutes,
    equipment: row.equipment,
    sleepHours: row.sleep_hours,
    hasLimitations: Boolean(row.has_limitations),
    limitationsNote: row.limitations_note,
    navigationTutorialCompletedAt: row.navigation_tutorial_completed_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function serializeWorkout(row, sets) {
  return {
    id: row.id,
    name: row.name,
    workoutDate: row.workout_date,
    durationMinutes: row.duration_minutes,
    notes: row.notes,
    saveToken: row.save_token,
    readiness: row.energy_level == null ? null : {
      energyLevel: row.energy_level,
      recoveryLevel: row.recovery_level,
      issueType: row.issue_type,
      issueArea: row.issue_area,
      issueNote: row.issue_note,
    },
    sets,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function serializeSet(row) {
  return {
    id: row.id,
    exercise: row.exercise,
    muscleGroup: row.muscle_group,
    weight: row.weight,
    reps: row.reps,
    rir: row.rir,
  };
}

function publicUser(user) {
  return {
    id: user.id,
    email: user.email,
    displayName: user.display_name,
    createdAt: user.created_at,
  };
}

async function readJson(request) {
  try {
    return await request.json();
  } catch {
    return {};
  }
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

function normalizeEmail(value) {
  const email = String(value || "").trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : "";
}

function readCookie(request, name) {
  const cookies = request.headers.get("Cookie") || "";
  for (const part of cookies.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return rest.join("=");
  }
  return null;
}

function randomToken(bytes) {
  const data = crypto.getRandomValues(new Uint8Array(bytes));
  return toBase64Url(data);
}

async function hashPassword(password, salt) {
  const derivedKey = await scrypt(
    password,
    fromBase64Url(salt),
    SCRYPT_KEY_LENGTH,
  );
  return PASSWORD_SCHEME + "$" + toBase64Url(new Uint8Array(derivedKey));
}

async function verifyPassword(password, salt, storedHash) {
  let candidate;

  if (storedHash.startsWith(PASSWORD_SCHEME + "$")) {
    candidate = await hashPassword(password, salt);
  } else {
    candidate = await hashLegacyPassword(password, salt);
  }

  return timingSafeEqual(candidate, storedHash);
}

async function hashLegacyPassword(password, salt) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      salt: fromBase64Url(salt),
      iterations: PBKDF2_ITERATIONS,
    },
    key,
    256,
  );
  return toBase64Url(new Uint8Array(bits));
}

async function sha256(value) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return toBase64Url(new Uint8Array(digest));
}

function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let index = 0; index < a.length; index += 1) {
    difference |= a.charCodeAt(index) ^ b.charCodeAt(index);
  }
  return difference === 0;
}

function toBase64Url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64Url(value) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=");
  const binary = atob(padded);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function boolInt(value) {
  return value ? 1 : 0;
}
