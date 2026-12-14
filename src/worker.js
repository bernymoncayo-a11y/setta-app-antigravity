import { scrypt as nodeScrypt } from "node:crypto";
import { promisify } from "node:util";
import Anthropic from "@anthropic-ai/sdk";
import exerciseCatalog from "../public/exercises.json";

const SESSION_COOKIE = "setta_session";
const SESSION_DAYS = 30;
const PBKDF2_ITERATIONS = 210_000;
const PASSWORD_SCHEME = "scrypt-v1";
const SCRYPT_KEY_LENGTH = 32;
const scrypt = promisify(nodeScrypt);
const SITES_MIGRATION_AUDIENCE = "setta-production";
const SITES_DEMO_ORIGIN = "https://bernardo-gym.javarea12039.chatgpt.site";
const SETTA_PRODUCTION_ORIGIN = "https://setta-app.setta-bernymoncayo.workers.dev";
const MAX_MIGRATION_TOKEN_LENGTH = 500_000;
const SITES_MIGRATION_PUBLIC_JWK = {
  kty: "EC",
  crv: "P-256",
  x: "HRrnnljCwHbemwfu7NSGgBQAC1onWB1IlmPCFV3bUUA",
  y: "BNPaIynZVJLHGgGVcZ6mRMaqlc-s5tS-FjeRfdnrtFw",
};

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    try {
      if (url.pathname.startsWith("/api/")) {
        return await handleApi(request, env, url, ctx);
      }

      return secureAssetResponse(await env.ASSETS.fetch(request));
    } catch (error) {
      console.error("SETTA request failed", error);
      return json({ error: "SETTA no pudo completar la solicitud." }, 500);
    }
  },
};

async function handleApi(request, env, url, ctx) {
  if (request.method === "POST" && url.pathname === "/api/auth/register") {
    return register(request, env);
  }
  if (request.method === "POST" && url.pathname === "/api/auth/login") {
    return login(request, env);
  }
  if (request.method === "POST" && url.pathname === "/api/auth/logout") {
    return logout(request, env);
  }
  if (request.method === "POST" && url.pathname === "/api/auth/password/forgot") {
    return requestPasswordReset(request, env, url, ctx);
  }
  if (request.method === "POST" && url.pathname === "/api/auth/password/reset") {
    return resetPassword(request, env);
  }

  if (url.pathname === "/api/migrations/sites/prepare") {
    if (request.method === "OPTIONS") return prepareSitesMigrationOptions(request);
    if (request.method === "POST") return prepareSitesMigration(request, env);
  }

  // The invite link is opened before signing in, so it can name the gym.
  if (request.method === "GET" && url.pathname === "/api/gyms/invite") {
    return previewGymInvite(request, env, url.searchParams.get("code"));
  }

  const user = await requireUser(request, env);

  // Signed in or not, the answer says whether this deployment can send the
  // recovery mail, so the sign-in screen only offers it when it works.
  if (request.method === "GET" && url.pathname === "/api/auth/me") {
    const passwordRecovery = mailConfigured(env);
    if (user instanceof Response) return json({ ...(await user.json()), passwordRecovery }, user.status);
    return json({ user: { ...publicUser(user), isAdmin: isSettaAdmin(env, user) }, passwordRecovery, coach: true, coachMode: coachConfigured(env) ? "ai" : "rules" });
  }
  if (user instanceof Response) return user;

  if (url.pathname.startsWith("/api/admin/")) {
    if (!isSettaAdmin(env, user)) return json({ error: "Solo el equipo de SETTA puede ver esto." }, 403);
    const response = await handleAdmin(request, env, url, user);
    if (response) return response;
  }

  if (request.method === "POST" && url.pathname === "/api/coach/chat") {
    return coachChat(request, env, user);
  }
  if (request.method === "GET" && url.pathname === "/api/coach/insights") {
    return coachInsights(env, user);
  }

  if (request.method === "POST" && url.pathname === "/api/migrations/sites/claim") {
    return claimSitesMigration(request, env, user);
  }

  if (url.pathname === "/api/training-profile") {
    if (request.method === "GET") return getTrainingProfile(env, user.id);
    if (request.method === "PUT") return putTrainingProfile(request, env, user.id);
    if (request.method === "PATCH") return patchTrainingProfile(request, env, user.id);
  }

  if (url.pathname === "/api/workouts") {
    if (request.method === "GET") return listWorkouts(env, user.id, url.searchParams);
    if (request.method === "POST") return createWorkout(request, env, user.id);
    if (request.method === "PUT") return updateWorkout(request, env, user.id);
    if (request.method === "DELETE") return deleteWorkout(env, user.id, url.searchParams.get("id"));
  }

  if (url.pathname === "/api/gyms" || url.pathname.startsWith("/api/gyms/")) {
    const response = await handleGyms(request, env, url, user);
    if (response) return response;
  }

  return json({ error: "Ruta no encontrada." }, 404);
}

function secureAssetResponse(response) {
  const headers = new Headers(response.headers);
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("X-Frame-Options", "DENY");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  // app.js templates still use style="…" attributes, so those stay allowed while
  // inline <style> blocks do not. style-src is the fallback for browsers that
  // ignore style-src-elem/style-src-attr.
  headers.set(
    "Content-Security-Policy",
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; style-src-elem 'self'; style-src-attr 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; manifest-src 'self'; worker-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
  );
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

async function register(request, env) {
  // Every sign-up counts, so one network cannot mass-create accounts or test
  // which emails already have one.
  const limits = await rateSubjects(request, { "register-ip": "ip" });
  const blocked = await rateLimited(env, limits);
  if (blocked) return blocked;
  await countAttempt(env, limits);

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
  // Only failures count: per email against guessing one password, and per IP
  // against trying many emails.
  const limits = await rateSubjects(request, { "login-email": email ? `email:${email}` : null, "login-ip": "ip" });
  const blocked = await rateLimited(env, limits);
  if (blocked) return blocked;
  const user = await env.SETTA_DB.prepare(
    `SELECT id, email, display_name, password_hash, password_salt, created_at
     FROM users WHERE email = ? COLLATE NOCASE`,
  ).bind(email).first();

  if (!user?.password_hash || !user?.password_salt) {
    await countAttempt(env, limits);
    return json({ error: "Correo o contraseña incorrectos." }, 401);
  }

  const validPassword = await verifyPassword(password, user.password_salt, user.password_hash);
  if (!validPassword) {
    await countAttempt(env, limits);
    return json({ error: "Correo o contraseña incorrectos." }, 401);
  }

  await clearAttempts(env, limits.filter(([rule]) => rule === "login-email"));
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

// Password recovery. The link in the mail carries a random token that works
// once and for RESET_MINUTES; the database keeps only its SHA-256.
const RESET_MINUTES = 60;

async function requestPasswordReset(request, env, url, ctx) {
  if (!mailConfigured(env)) return json({ error: "La recuperación por correo todavía no está activa." }, 503);
  const body = await readJson(request);
  const email = normalizeEmail(body.email);
  if (!email) return json({ error: "Escribe un correo válido." }, 400);

  // Every request counts and gets the same answer, with or without an
  // account, so nothing here tells which emails are registered.
  const limits = await rateSubjects(request, { "forgot-email": `email:${email}`, "forgot-ip": "ip" });
  const blocked = await rateLimited(env, limits);
  if (blocked) return blocked;
  await countAttempt(env, limits);

  const user = await env.SETTA_DB.prepare(
    "SELECT id, email, display_name FROM users WHERE email = ? COLLATE NOCASE",
  ).bind(email).first();
  if (user) {
    const token = randomToken(32);
    await env.SETTA_DB.prepare(
      `INSERT INTO password_resets (user_id, token_hash, expires_at) VALUES (?1, ?2, ?3)
       ON CONFLICT(user_id) DO UPDATE SET token_hash = excluded.token_hash, expires_at = excluded.expires_at, created_at = CURRENT_TIMESTAMP`,
    ).bind(user.id, await sha256(token), sqliteTimestamp(Date.now() + RESET_MINUTES * 60_000)).run();
    // Sent after the answer, so a slow mail provider does not delay it.
    ctx.waitUntil(
      sendMail(env, passwordResetMail(user, `${url.origin}/?reset=${token}`))
        .catch((error) => console.error("SETTA password reset mail failed", error)),
    );
  }
  return json({ ok: true });
}

async function resetPassword(request, env) {
  const limits = await rateSubjects(request, { "reset-ip": "ip" });
  const blocked = await rateLimited(env, limits);
  if (blocked) return blocked;

  const body = await readJson(request);
  const token = typeof body.token === "string" ? body.token : "";
  const password = String(body.password || "");
  if (password.length < 10) return json({ error: "La contraseña necesita al menos 10 caracteres." }, 400);

  const invalid = () => json({ error: "Este enlace ya no sirve. Pide uno nuevo." }, 400);
  const tokenHash = token && token.length <= 100 ? await sha256(token) : null;
  const reset = tokenHash ? await env.SETTA_DB.prepare(
    `SELECT u.id, u.email, u.display_name, u.created_at
     FROM password_resets r
     JOIN users u ON u.id = r.user_id
     WHERE r.token_hash = ? AND datetime(r.expires_at) > CURRENT_TIMESTAMP`,
  ).bind(tokenHash).first() : null;
  if (!reset) {
    await countAttempt(env, limits);
    return invalid();
  }
  // The link works once: only the request that deletes it goes on.
  const claimed = await env.SETTA_DB.prepare(
    "DELETE FROM password_resets WHERE user_id = ? AND token_hash = ?",
  ).bind(reset.id, tokenHash).run();
  if (!claimed.meta.changes) return invalid();

  const salt = randomToken(16);
  const passwordHash = await hashPassword(password, salt);
  // Whoever knew the old password is signed out everywhere.
  await env.SETTA_DB.batch([
    env.SETTA_DB.prepare(
      "UPDATE users SET password_hash = ?, password_salt = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
    ).bind(passwordHash, salt, reset.id),
    env.SETTA_DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(reset.id),
  ]);
  // A sign-in blocked by wrong passwords opens again with the new one.
  await clearAttempts(env, await rateSubjects(request, { "login-email": `email:${reset.email.toLowerCase()}` }));

  return issueSession(json({ user: publicUser(reset) }), env, reset.id);
}

// Mail goes out through Resend's HTTP API with two Worker secrets:
// RESEND_API_KEY and MAIL_FROM (an address on a domain verified there).
// Without them recovery stays off. MAIL_API_URL only exists so local
// development can point at a stand-in server.
const MAIL_API_URL = "https://api.resend.com/emails";

function mailConfigured(env) {
  return Boolean(env.RESEND_API_KEY && env.MAIL_FROM);
}

async function sendMail(env, { to, subject, text, html }) {
  const response = await fetch(env.MAIL_API_URL || MAIL_API_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: env.MAIL_FROM, to: [to], subject, text, html }),
  });
  if (!response.ok) throw new Error(`Mail provider answered ${response.status}: ${(await response.text()).slice(0, 300)}`);
}

function passwordResetMail(user, link) {
  const name = user.display_name.trim().split(/\s+/)[0];
  const lead = "Recibimos una solicitud para cambiar la contraseña de tu cuenta de SETTA.";
  const fine = `El enlace sirve una sola vez y caduca en ${RESET_MINUTES} minutos. Si no lo pediste, ignora este correo: tu contraseña sigue siendo la misma.`;
  const font = "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
  return {
    to: user.email,
    subject: "Elige una contraseña nueva para SETTA",
    text: `Hola, ${name}:\n\n${lead} Abre este enlace para elegir una nueva:\n\n${link}\n\n${fine}\n\nSETTA by VENTOR`,
    html: `<!doctype html><html lang="es"><body style="margin:0;padding:32px 16px;background:#08090c;${font}">
<div style="max-width:440px;margin:0 auto;padding:28px 24px;border:1px solid #20252d;border-radius:20px;background:#111419;color:#c5c9d0;font-size:15px;line-height:1.55">
<p style="margin:0;color:#ff9d2e;font-size:11px;font-weight:700;letter-spacing:.12em">SETTA</p>
<h1 style="margin:8px 0 0;color:#f7f4ef;font-size:24px;line-height:1.2">Elige una contraseña nueva</h1>
<p style="margin:16px 0 0">Hola, ${escapeHtml(name)}. ${lead}</p>
<p style="margin:24px 0 0"><a href="${link}" style="display:inline-block;padding:14px 22px;border-radius:14px;background:#ff9d2e;color:#1a0c02;font-weight:700;text-decoration:none">Cambiar mi contraseña</a></p>
<p style="margin:24px 0 0;color:#8f959f;font-size:13px">${fine}</p>
<p style="margin:12px 0 0;color:#8f959f;font-size:13px;word-break:break-all">Si el botón no abre, copia este enlace en tu navegador:<br>${link}</p>
</div>
<p style="margin:16px 0 0;color:#8f959f;font-size:11px;text-align:center;letter-spacing:.12em">SETTA BY VENTOR</p>
</body></html>`,
  };
}

function escapeHtml(value) {
  return String(value ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#039;");
}

// Attempt limits. Each rule allows max hits per subject in a fixed window of
// minutes; past that the route answers 429 until the window ends. Members of
// a gym often share its Wi-Fi, so the per-IP rules leave room for a whole
// class signing up at once.
const RATE_LIMITS = {
  "login-email": { max: 5, minutes: 15 },
  "login-ip": { max: 50, minutes: 15 },
  "register-ip": { max: 60, minutes: 60 },
  "invite-ip": { max: 20, minutes: 15 },
  "join-user": { max: 10, minutes: 15 },
  "forgot-email": { max: 3, minutes: 60 },
  "forgot-ip": { max: 30, minutes: 60 },
  "reset-ip": { max: 20, minutes: 15 },
};

// [rule, subject hash] pairs. "ip" stands for the caller's CF-Connecting-IP; a
// rule without a value (no header, no email) is skipped.
async function rateSubjects(request, rules) {
  const pairs = [];
  for (const [rule, value] of Object.entries(rules)) {
    const subject = value === "ip" ? request.headers.get("CF-Connecting-IP") && `ip:${request.headers.get("CF-Connecting-IP")}` : value;
    if (subject) pairs.push([rule, await sha256(`${rule}|${subject}`)]);
  }
  return pairs;
}

async function rateLimited(env, pairs) {
  for (const [rule, subject] of pairs) {
    const { max, minutes } = RATE_LIMITS[rule];
    const row = await env.SETTA_DB.prepare(
      `SELECT hits, CAST((julianday(window_start) - julianday('now')) * 86400 AS INTEGER) + ?3 AS retry_after
       FROM rate_limits WHERE rule = ?1 AND subject = ?2 AND window_start > datetime('now', ?4)`,
    ).bind(rule, subject, minutes * 60, `-${minutes} minutes`).first();
    if (row && row.hits >= max) {
      const wait = Math.max(1, row.retry_after);
      const response = json({ error: `Demasiados intentos. Espera ${Math.ceil(wait / 60)} ${wait > 60 ? "minutos" : "minuto"} y vuelve a intentarlo.` }, 429);
      response.headers.set("Retry-After", String(wait));
      return response;
    }
  }
  return null;
}

// A window that ended starts again with this attempt.
async function countAttempt(env, pairs) {
  for (const [rule, subject] of pairs) {
    const window = `-${RATE_LIMITS[rule].minutes} minutes`;
    await env.SETTA_DB.prepare(
      `INSERT INTO rate_limits (rule, subject) VALUES (?1, ?2)
       ON CONFLICT(rule, subject) DO UPDATE SET
         hits = CASE WHEN rate_limits.window_start > datetime('now', ?3) THEN rate_limits.hits + 1 ELSE 1 END,
         window_start = CASE WHEN rate_limits.window_start > datetime('now', ?3) THEN rate_limits.window_start ELSE CURRENT_TIMESTAMP END`,
    ).bind(rule, subject, window).run();
  }
  // Now and then, forget windows that ended long ago.
  if (Math.random() < 0.02) await env.SETTA_DB.prepare("DELETE FROM rate_limits WHERE window_start < datetime('now', '-1 day')").run();
}

async function clearAttempts(env, pairs) {
  for (const [rule, subject] of pairs) {
    await env.SETTA_DB.prepare("DELETE FROM rate_limits WHERE rule = ? AND subject = ?").bind(rule, subject).run();
  }
}

function prepareSitesMigrationOptions(request) {
  if (request.headers.get("Origin") !== SITES_DEMO_ORIGIN) {
    return json({ error: "Origen no autorizado." }, 403);
  }
  return migrationCors(new Response(null, { status: 204 }));
}

async function prepareSitesMigration(request, env) {
  if (request.headers.get("Origin") !== SITES_DEMO_ORIGIN) {
    return json({ error: "Origen no autorizado." }, 403);
  }
  const contentLength = Number(request.headers.get("Content-Length") || 0);
  if (contentLength > MAX_MIGRATION_TOKEN_LENGTH + 1_000) {
    return migrationCors(json({ error: "La transferencia es demasiado grande." }, 413));
  }

  const body = await readJson(request);
  const token = String(body.token || "");
  if (!token || token.length > MAX_MIGRATION_TOKEN_LENGTH) {
    return migrationCors(json({ error: "La transferencia no es válida." }, 400));
  }
  const claims = await verifySitesMigrationToken(token);
  if (!claims) {
    return migrationCors(json({ error: "El enlace de migración venció o no es válido. Vuelve a generarlo desde la demo." }, 400));
  }

  const claimId = randomToken(32);
  const expiresAt = sqliteTimestamp(Date.now() + 24 * 60 * 60 * 1000);
  await env.SETTA_DB.batch([
    env.SETTA_DB.prepare(
      "DELETE FROM site_import_claims WHERE expires_at <= datetime('now')",
    ),
    env.SETTA_DB.prepare(
      `INSERT INTO site_import_claims (
        claim_id, sites_account_subject, payload_json, expires_at
      ) VALUES (?, ?, ?, ?)`,
    ).bind(claimId, claims.sub, JSON.stringify(claims.snapshot), expiresAt),
  ]);

  const destination = new URL(SETTA_PRODUCTION_ORIGIN);
  destination.searchParams.set("sites_migration", claimId);
  return migrationCors(json({ url: destination.toString() }));
}

async function claimSitesMigration(request, env, user) {
  const body = await readJson(request);
  const claimId = String(body.claimId || "");
  if (!/^[A-Za-z0-9_-]{32,100}$/.test(claimId)) {
    return json({ error: "El enlace de migración no es válido. Vuelve a generarlo desde la demo." }, 400);
  }

  const claim = await env.SETTA_DB.prepare(
    `SELECT * FROM site_import_claims
     WHERE claim_id = ? AND expires_at > datetime('now')`,
  ).bind(claimId).first();
  if (!claim) return json({ error: "El enlace de migración venció. Vuelve a generarlo desde la demo." }, 404);

  if (claim.claimed_by_user_id != null) {
    if (Number(claim.claimed_by_user_id) !== Number(user.id)) {
      return json({ error: "Estos datos ya fueron vinculados a otra cuenta." }, 409);
    }
    return json({ imported: false, alreadyImported: true, profile: false, workouts: 0, sets: 0 });
  }

  const existingLink = await env.SETTA_DB.prepare(
    "SELECT target_user_id FROM migration_identity_links WHERE sites_account_subject = ?",
  ).bind(claim.sites_account_subject).first();
  if (existingLink) {
    if (Number(existingLink.target_user_id) !== Number(user.id)) {
      return json({ error: "Esta identidad de Sites ya está vinculada a otra cuenta." }, 409);
    }
    await env.SETTA_DB.prepare(
      `UPDATE site_import_claims
       SET claimed_by_user_id = ?, claimed_at = CURRENT_TIMESTAMP, payload_json = '{}'
       WHERE claim_id = ? AND claimed_by_user_id IS NULL`,
    ).bind(user.id, claimId).run();
    return json({ imported: false, alreadyImported: true, profile: false, workouts: 0, sets: 0 });
  }

  const snapshot = validateMigrationSnapshot(safeJsonParse(claim.payload_json));
  if (!snapshot) return json({ error: "Los datos preparados para esta migración no son válidos." }, 400);

  if (snapshot.profile) {
    const profile = snapshot.profile;
    const age = new Date().getUTCFullYear() - profile.birthYear;
    await env.SETTA_DB.prepare(
      `INSERT INTO training_profiles (
        user_id, age, weight_kg, height_cm, has_trained_before, training_months,
        rir_familiarity, primary_goal, days_per_week, session_minutes, equipment,
        sleep_hours, has_limitations, limitations_note, navigation_tutorial_completed_at,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(?, CURRENT_TIMESTAMP), COALESCE(?, CURRENT_TIMESTAMP))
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
        navigation_tutorial_completed_at = excluded.navigation_tutorial_completed_at,
        updated_at = excluded.updated_at`,
    ).bind(
      user.id,
      age,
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
      profile.navigationTutorialCompletedAt,
      profile.createdAt,
      profile.updatedAt,
    ).run();
  }

  let importedSets = 0;
  for (const sourceWorkout of snapshot.workouts) {
    const saveToken = `sites-transfer-${sourceWorkout.sourceId}`;
    await env.SETTA_DB.prepare(
      `INSERT INTO workouts (
        user_id, name, workout_date, duration_minutes, notes, save_token, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, COALESCE(?, CURRENT_TIMESTAMP), COALESCE(?, CURRENT_TIMESTAMP))
      ON CONFLICT(user_id, save_token) DO UPDATE SET
        name = excluded.name,
        workout_date = excluded.workout_date,
        duration_minutes = excluded.duration_minutes,
        notes = excluded.notes,
        updated_at = excluded.updated_at`,
    ).bind(
      user.id,
      sourceWorkout.name,
      sourceWorkout.workoutDate,
      sourceWorkout.durationMinutes,
      sourceWorkout.notes,
      saveToken,
      sourceWorkout.createdAt,
      sourceWorkout.createdAt,
    ).run();

    const targetWorkout = await env.SETTA_DB.prepare(
      "SELECT id FROM workouts WHERE user_id = ? AND save_token = ?",
    ).bind(user.id, saveToken).first();
    if (!targetWorkout) throw new Error("Could not resolve imported workout");

    const setStatements = [env.SETTA_DB.prepare(
      "DELETE FROM workout_sets WHERE workout_id = ?",
    ).bind(targetWorkout.id)];
    for (const set of sourceWorkout.sets) {
      setStatements.push(env.SETTA_DB.prepare(
        `INSERT INTO workout_sets (workout_id, exercise, muscle_group, set_order, weight, reps, rir)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      ).bind(targetWorkout.id, set.exercise, set.muscleGroup, set.setOrder, set.weight, set.reps, set.rir));
    }
    await env.SETTA_DB.batch(setStatements);
    importedSets += sourceWorkout.sets.length;
  }

  await env.SETTA_DB.batch([
    env.SETTA_DB.prepare(
      `INSERT INTO migration_identity_links (sites_account_subject, target_user_id, migration_note)
       VALUES (?, ?, ?)`,
    ).bind(claim.sites_account_subject, user.id, "Imported through the signed SETTA Sites transfer flow."),
    env.SETTA_DB.prepare(
      `UPDATE site_import_claims
       SET claimed_by_user_id = ?, claimed_at = CURRENT_TIMESTAMP, payload_json = '{}'
       WHERE claim_id = ? AND claimed_by_user_id IS NULL`,
    ).bind(user.id, claimId),
  ]);

  return json({
    imported: true,
    alreadyImported: false,
    profile: Boolean(snapshot.profile),
    workouts: snapshot.workouts.length,
    sets: importedSets,
  });
}

async function verifySitesMigrationToken(token) {
  const parts = token.split(".");
  if (parts.length !== 3 || parts.some((part) => !part)) return null;

  try {
    const header = JSON.parse(new TextDecoder().decode(fromBase64Url(parts[0])));
    const claims = JSON.parse(new TextDecoder().decode(fromBase64Url(parts[1])));
    if (header.alg !== "ES256" || header.typ !== "JWT") return null;

    const key = await crypto.subtle.importKey(
      "jwk",
      SITES_MIGRATION_PUBLIC_JWK,
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["verify"],
    );
    const valid = await crypto.subtle.verify(
      { name: "ECDSA", hash: "SHA-256" },
      key,
      fromBase64Url(parts[2]),
      new TextEncoder().encode(`${parts[0]}.${parts[1]}`),
    );
    const now = Math.floor(Date.now() / 1000);
    if (!valid || claims.aud !== SITES_MIGRATION_AUDIENCE || typeof claims.sub !== "string" || claims.sub.length > 200 || !normalizeEmail(claims.email)) return null;
    if (!Number.isInteger(claims.iat) || !Number.isInteger(claims.exp) || claims.iat > now + 60 || claims.exp <= now || claims.exp - claims.iat > 20 * 60) return null;
    const snapshot = validateMigrationSnapshot(claims.snapshot);
    if (!snapshot) return null;
    return { sub: claims.sub, email: normalizeEmail(claims.email), snapshot };
  } catch {
    return null;
  }
}

function validateMigrationSnapshot(value) {
  if (!value || typeof value !== "object" || !Array.isArray(value.workouts) || value.workouts.length > 100) return null;

  let profile = null;
  if (value.profile != null) {
    const item = value.profile;
    const currentYear = new Date().getUTCFullYear();
    const allowedRir = ["new", "basic", "confident"];
    const allowedGoals = ["strength", "hypertrophy", "recomposition", "general"];
    const allowedEquipment = ["commercial_gym", "home_gym", "bodyweight"];
    if (
      !integerIn(item.birthYear, currentYear - 90, currentYear - 13) ||
      !numberIn(item.weightKg, 25, 350) ||
      !numberIn(item.heightCm, 100, 250) ||
      !integerIn(item.trainingMonths, 0, 720) ||
      !allowedRir.includes(item.rirFamiliarity) ||
      !allowedGoals.includes(item.primaryGoal) ||
      !integerIn(item.daysPerWeek, 1, 7) ||
      !integerIn(item.sessionMinutes, 15, 240) ||
      !allowedEquipment.includes(item.equipment) ||
      !numberIn(item.sleepHours, 3, 14)
    ) return null;
    profile = {
      birthYear: item.birthYear,
      weightKg: item.weightKg,
      heightCm: item.heightCm,
      hasTrainedBefore: Boolean(item.hasTrainedBefore),
      trainingMonths: item.trainingMonths,
      rirFamiliarity: item.rirFamiliarity,
      primaryGoal: item.primaryGoal,
      daysPerWeek: item.daysPerWeek,
      sessionMinutes: item.sessionMinutes,
      equipment: item.equipment,
      sleepHours: item.sleepHours,
      hasLimitations: Boolean(item.hasLimitations),
      limitationsNote: cleanText(item.limitationsNote, 300),
      navigationTutorialCompletedAt: optionalTimestamp(item.navigationTutorialCompletedAt),
      createdAt: optionalTimestamp(item.createdAt),
      updatedAt: optionalTimestamp(item.updatedAt),
    };
  }

  let setCount = 0;
  const sourceIds = new Set();
  const workouts = [];
  for (const item of value.workouts) {
    if (!item || typeof item !== "object" || !integerIn(item.sourceId, 1, Number.MAX_SAFE_INTEGER) || sourceIds.has(item.sourceId)) return null;
    if (typeof item.name !== "string" || !item.name.trim() || item.name.length > 100) return null;
    if (typeof item.workoutDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(item.workoutDate)) return null;
    if (!integerIn(item.durationMinutes, 1, 600) || !Array.isArray(item.sets) || item.sets.length > 200) return null;
    sourceIds.add(item.sourceId);

    const sets = [];
    for (const set of item.sets) {
      if (!set || typeof set !== "object" || typeof set.exercise !== "string" || !set.exercise.trim() || set.exercise.length > 120) return null;
      if (typeof set.muscleGroup !== "string" || !set.muscleGroup.trim() || set.muscleGroup.length > 80) return null;
      if (!integerIn(set.setOrder, 0, 10_000) || !numberIn(set.weight, 0, 2_000) || !integerIn(set.reps, 1, 1_000) || !numberIn(set.rir, 0, 5)) return null;
      sets.push({
        exercise: set.exercise.trim(),
        muscleGroup: set.muscleGroup.trim(),
        setOrder: set.setOrder,
        weight: set.weight,
        reps: set.reps,
        rir: set.rir,
      });
      setCount += 1;
      if (setCount > 2_000) return null;
    }
    workouts.push({
      sourceId: item.sourceId,
      name: item.name.trim(),
      workoutDate: item.workoutDate,
      durationMinutes: item.durationMinutes,
      notes: cleanText(item.notes, 2_000),
      createdAt: optionalTimestamp(item.createdAt),
      sets,
    });
  }

  return { profile, workouts };
}

function migrationCors(response) {
  const headers = new Headers(response.headers);
  headers.set("Access-Control-Allow-Origin", SITES_DEMO_ORIGIN);
  headers.set("Access-Control-Allow-Methods", "POST, OPTIONS");
  headers.set("Access-Control-Allow-Headers", "Content-Type");
  headers.set("Access-Control-Max-Age", "86400");
  headers.append("Vary", "Origin");
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

function sqliteTimestamp(value) {
  return new Date(value).toISOString().replace("T", " ").replace("Z", "");
}

function safeJsonParse(value) {
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

function numberIn(value, minimum, maximum) {
  return Number.isFinite(value) && value >= minimum && value <= maximum;
}

function integerIn(value, minimum, maximum) {
  return Number.isInteger(value) && value >= minimum && value <= maximum;
}

function cleanText(value, maximumLength) {
  return typeof value === "string" ? value.trim().slice(0, maximumLength) : "";
}

function optionalTimestamp(value) {
  if (value == null || value === "") return null;
  if (typeof value !== "string" || value.length > 40 || Number.isNaN(Date.parse(value))) return null;
  return value;
}

async function requireUser(request, env) {
  const token = readCookie(request, SESSION_COOKIE);
  if (!token) return json({ error: "Inicia sesión para continuar." }, 401);

  // datetime() also normalizes the ISO values stored by sessions issued before
  // issueSession() switched to sqliteTimestamp().
  const user = await env.SETTA_DB.prepare(
    `SELECT u.id, u.email, u.display_name, u.created_at
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ? AND datetime(s.expires_at) > CURRENT_TIMESTAMP`,
  ).bind(await sha256(token)).first();

  return user || json({ error: "Tu sesión venció. Inicia sesión nuevamente." }, 401);
}

async function issueSession(response, env, userId) {
  const token = randomToken(32);
  const expiresAt = sqliteTimestamp(Date.now() + SESSION_DAYS * 86400_000);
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
      sleep_hours, has_limitations, limitations_note, weight_unit, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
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
      weight_unit = excluded.weight_unit,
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
    profile.weightUnit,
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

// History comes in pages, newest first. `before` is the cursor of the last
// session already loaded ("YYYY-MM-DD_<id>"). The sets are read through a
// subquery, never a list of bound ids: D1 refuses more than 100 parameters.
const WORKOUT_PAGE = 60;
const MAX_WORKOUT_PAGE = 100;

async function listWorkouts(env, userId, params) {
  const limit = Math.min(MAX_WORKOUT_PAGE, Math.max(1, Number.parseInt(params.get("limit"), 10) || WORKOUT_PAGE));
  const rawCursor = params.get("before");
  const cursor = rawCursor ? /^(\d{4}-\d{2}-\d{2})_(\d{1,20})$/.exec(rawCursor) : null;
  if (rawCursor && !cursor) return json({ error: "Cursor de historial inválido." }, 400);
  const older = cursor ? "AND (workout_date < ? OR (workout_date = ? AND id < ?))" : "";
  const olderBinds = cursor ? [cursor[1], cursor[1], Number(cursor[2])] : [];

  const workouts = await env.SETTA_DB.prepare(
    `SELECT * FROM workouts
     WHERE user_id = ? ${older}
     ORDER BY workout_date DESC, id DESC
     LIMIT ?`,
  ).bind(userId, ...olderBinds, limit + 1).all();
  const page = workouts.results.slice(0, limit);
  if (!page.length) return json({ workouts: [], nextCursor: null, olderBests: {} });

  const sets = await env.SETTA_DB.prepare(
    `SELECT ws.* FROM workout_sets ws
     WHERE ws.workout_id IN (
       SELECT id FROM workouts
       WHERE user_id = ? ${older}
       ORDER BY workout_date DESC, id DESC
       LIMIT ?
     )
     ORDER BY ws.workout_id, ws.set_order, ws.id`,
  ).bind(userId, ...olderBinds, limit).all();

  const grouped = new Map();
  for (const set of sets.results) {
    const list = grouped.get(set.workout_id) || [];
    list.push(serializeSet(set));
    grouped.set(set.workout_id, list);
  }

  const last = page.at(-1);
  const more = workouts.results.length > limit;
  return json({
    workouts: page.map((workout) => serializeWorkout(workout, grouped.get(workout.id) || [])),
    nextCursor: more ? `${last.workout_date}_${last.id}` : null,
    olderBests: more ? await olderExerciseBests(env, userId, last) : {},
  });
}

// Best marks per exercise in the sessions older than the page, so the app can
// tell a real record from one that only beats what it has loaded. Keyed like
// exerciseIdentity() in public/app.js; same 1RM formula as estimate1rm().
async function olderExerciseBests(env, userId, last) {
  const rows = await env.SETTA_DB.prepare(
    `SELECT ws.exercise_slug, ws.exercise,
       MAX(CASE WHEN ws.reps <= 1 THEN ws.weight ELSE ws.weight * (1 + MIN(ws.reps, 12) / 30.0) END) AS best_1rm,
       MAX(ws.reps) AS top_reps,
       MAX(ws.weight) AS top_weight
     FROM workout_sets ws
     JOIN workouts w ON w.id = ws.workout_id
     WHERE w.user_id = ? AND (w.workout_date < ? OR (w.workout_date = ? AND w.id < ?))
     GROUP BY ws.exercise_slug, lower(trim(ws.exercise))`,
  ).bind(userId, last.workout_date, last.workout_date, last.id).all();
  const bests = {};
  for (const row of rows.results) {
    const key = resolveExerciseSlug(row.exercise_slug, row.exercise) || `name:${exerciseKey(row.exercise)}`;
    const current = bests[key] || { best1rm: 0, topReps: 0, topWeight: 0 };
    bests[key] = {
      best1rm: Math.max(current.best1rm, Math.round(row.best_1rm * 100) / 100),
      topReps: Math.max(current.topReps, row.top_reps),
      topWeight: Math.max(current.topWeight, row.top_weight),
    };
  }
  return bests;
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
       (workout_id, exercise, exercise_slug, muscle_group, set_order, weight, reps, rir)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(workoutId, set.exercise, set.exerciseSlug, set.muscleGroup, index, set.weight, set.reps, set.rir)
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
       (workout_id, exercise, exercise_slug, muscle_group, set_order, weight, reps, rir)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(owned.id, set.exercise, set.exerciseSlug, set.muscleGroup, index, set.weight, set.reps, set.rir)),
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

// Gyms. Every query above is scoped to the signed-in user; the gym endpoints
// are the only place where one account reads another account's data, and they
// all pass through gymAccess() first.
const GYM_ROLES = ["owner", "coach", "member"];
const GYM_STAFF = ["owner", "coach"];
const INVITE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const DEFAULT_BRAND_COLOR = "#ff9d2e";
const MAX_OWNED_GYMS = 5;

async function handleGyms(request, env, url, user) {
  const method = request.method;
  if (url.pathname === "/api/gyms") {
    if (method === "GET") return listMyGyms(env, user.id);
    if (method === "POST") return createGym(request, env, user.id);
    return null;
  }
  if (url.pathname === "/api/gyms/join" && method === "POST") return joinGym(request, env, user.id);
  // The routines assigned to the signed-in user, from every gym they belong to.
  if (url.pathname === "/api/gyms/routines" && method === "GET") return listAssignedRoutines(env, user.id);

  const gymPath = url.pathname.match(/^\/api\/gyms\/(\d+)$/);
  if (gymPath && method === "PATCH") return updateGym(request, env, user.id, Number(gymPath[1]));

  const match = url.pathname.match(/^\/api\/gyms\/(\d+)\/([a-z]+)(?:\/(\d+)(?:\/([a-z]+))?)?$/);
  if (!match) return null;
  const gymId = Number(match[1]);
  const section = match[2];
  const itemId = match[3] ? Number(match[3]) : null;
  const action = match[4] || null;

  if (section === "routines") {
    if (itemId === null && method === "GET") return listGymRoutines(env, user.id, gymId);
    if (itemId === null && method === "POST") return saveGymRoutine(request, env, user.id, gymId, null);
    if (itemId !== null && !action && method === "PUT") return saveGymRoutine(request, env, user.id, gymId, itemId);
    if (itemId !== null && !action && method === "DELETE") return deleteGymRoutine(env, user.id, gymId, itemId);
    if (itemId !== null && action === "assignments" && method === "GET") return listRoutineAssignments(env, user.id, gymId, itemId);
    if (itemId !== null && action === "assignments" && method === "PUT") return updateRoutineAssignments(request, env, user.id, gymId, itemId);
    return null;
  }
  if (action) return null;

  if (section === "dashboard" && itemId === null && method === "GET") return gymDashboard(env, user.id, gymId);
  if (section === "finance" && itemId === null && method === "GET") return gymFinance(env, user.id, gymId);
  if (section === "payments" && itemId === null && method === "POST") return recordPayments(request, env, user.id, gymId);
  if (section === "payments" && itemId !== null && method === "DELETE") return deletePayment(env, user.id, gymId, itemId);
  if (section === "expenses" && itemId === null && method === "PUT") return saveExpenses(request, env, user.id, gymId);
  if (section === "members" && itemId === null && method === "GET") return listGymMembers(env, user.id, gymId, url.searchParams);
  if (section === "members" && itemId !== null && method === "PATCH") return changeGymRole(request, env, user.id, gymId, itemId);
  if (section === "leave" && itemId === null && method === "POST") return leaveGym(env, user.id, gymId);
  if (section === "invite" && itemId === null && method === "POST") return rotateGymInvite(env, user.id, gymId);
  return null;
}

// The single membership rule. The actor must be an active member of the gym
// with one of `roles`, and every account in `memberIds` must be an active
// member of that same gym. Returns { gym, role } or the error response.
async function gymAccess(env, actorId, gymId, { roles = GYM_ROLES, memberIds = [] } = {}) {
  if (!Number.isSafeInteger(gymId)) return json({ error: "Gimnasio no encontrado." }, 404);
  const gym = await env.SETTA_DB.prepare(
    `SELECT g.*, gm.role FROM gym_members gm
     JOIN gyms g ON g.id = gm.gym_id
     WHERE gm.gym_id = ? AND gm.user_id = ? AND gm.status = 'active'`,
  ).bind(gymId, actorId).first();
  if (!gym) return json({ error: "Gimnasio no encontrado." }, 404);
  if (!roles.includes(gym.role)) return json({ error: "Tu rol en este gimnasio no permite esta acción." }, 403);

  const ids = [...new Set(memberIds)];
  if (ids.length) {
    if (ids.length > 100 || ids.some((id) => !Number.isSafeInteger(id))) return json({ error: "Socios inválidos." }, 400);
    const found = await env.SETTA_DB.prepare(
      `SELECT COUNT(*) AS total FROM gym_members
       WHERE gym_id = ? AND status = 'active' AND user_id IN (${ids.map(() => "?").join(",")})`,
    ).bind(gymId, ...ids).first();
    if (found.total !== ids.length) return json({ error: "Esa persona no pertenece a este gimnasio." }, 404);
  }
  return { gym, role: gym.role };
}

async function listMyGyms(env, userId) {
  const rows = await env.SETTA_DB.prepare(
    `SELECT g.*, gm.role, gm.joined_at FROM gym_members gm
     JOIN gyms g ON g.id = gm.gym_id
     WHERE gm.user_id = ? AND gm.status = 'active'
     ORDER BY gm.joined_at, g.id`,
  ).bind(userId).all();
  return json({ gyms: rows.results.map(serializeGym) });
}

async function createGym(request, env, userId) {
  const body = await readJson(request);
  const gym = validateGym(body);
  if (gym.error) return json({ error: gym.error }, 400);

  const owned = await env.SETTA_DB.prepare(
    "SELECT COUNT(*) AS total FROM gym_members WHERE user_id = ? AND role = 'owner' AND status = 'active'",
  ).bind(userId).first();
  if (owned.total >= MAX_OWNED_GYMS) return json({ error: `Puedes administrar hasta ${MAX_OWNED_GYMS} gimnasios.` }, 409);

  const named = slugify(gym.name);
  const baseSlug = named.length >= 2 ? named : "gimnasio";
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const slug = attempt ? `${baseSlug}-${randomToken(3).toLowerCase().replace(/[^a-z0-9]/g, "x")}` : baseSlug;
    try {
      // One transaction: a gym never exists without its owner.
      const [created] = await env.SETTA_DB.batch([
        env.SETTA_DB.prepare(
          `INSERT INTO gyms (name, slug, invite_code, brand_color, created_by_user_id)
           VALUES (?, ?, ?, ?, ?) RETURNING id`,
        ).bind(gym.name, slug, inviteCode(), gym.brandColor || DEFAULT_BRAND_COLOR, userId),
        env.SETTA_DB.prepare(
          "INSERT INTO gym_members (gym_id, user_id, role) VALUES ((SELECT id FROM gyms WHERE slug = ?), ?, 'owner')",
        ).bind(slug, userId),
      ]);
      return gymResponse(env, userId, created.results[0].id, 201);
    } catch (error) {
      if (!String(error).toLowerCase().includes("unique")) throw error;
    }
  }
  return json({ error: "No se pudo crear el gimnasio. Inténtalo de nuevo." }, 409);
}

// The invite code is the only barrier to a gym, so codes that miss count
// against the caller.
async function previewGymInvite(request, env, rawCode) {
  const limits = await rateSubjects(request, { "invite-ip": "ip" });
  const blocked = await rateLimited(env, limits);
  if (blocked) return blocked;
  const code = normalizeInviteCode(rawCode);
  const gym = code && await env.SETTA_DB.prepare(
    "SELECT name, brand_color FROM gyms WHERE invite_code = ?",
  ).bind(code).first();
  if (!gym) {
    await countAttempt(env, limits);
    return code ? json({ error: "No encontramos un gimnasio con ese código." }, 404) : json({ error: "El código de invitación no es válido." }, 400);
  }
  return json({ gym: { name: gym.name, brandColor: gym.brand_color } });
}

async function joinGym(request, env, userId) {
  const limits = await rateSubjects(request, { "invite-ip": "ip", "join-user": `user:${userId}` });
  const blocked = await rateLimited(env, limits);
  if (blocked) return blocked;
  const body = await readJson(request);
  const code = normalizeInviteCode(body.code);
  const gym = code && await env.SETTA_DB.prepare("SELECT id FROM gyms WHERE invite_code = ?").bind(code).first();
  if (!gym) {
    await countAttempt(env, limits);
    return code ? json({ error: "No encontramos un gimnasio con ese código." }, 404) : json({ error: "El código de invitación no es válido." }, 400);
  }

  // Joining again keeps the role of an active member; someone who left comes
  // back as a member.
  await env.SETTA_DB.prepare(
    `INSERT INTO gym_members (gym_id, user_id, role, status) VALUES (?, ?, 'member', 'active')
     ON CONFLICT(gym_id, user_id) DO UPDATE SET
       role = CASE WHEN gym_members.status = 'active' THEN gym_members.role ELSE 'member' END,
       joined_at = CASE WHEN gym_members.status = 'active' THEN gym_members.joined_at ELSE CURRENT_TIMESTAMP END,
       status = 'active',
       updated_at = CURRENT_TIMESTAMP`,
  ).bind(gym.id, userId).run();
  return gymResponse(env, userId, gym.id);
}

async function leaveGym(env, userId, gymId) {
  const access = await gymAccess(env, userId, gymId);
  if (access instanceof Response) return access;
  if (access.role === "owner" && !(await hasAnotherOwner(env, gymId, userId))) {
    return json({ error: "Nombra a otro dueño antes de salir del gimnasio." }, 409);
  }
  await env.SETTA_DB.batch([
    env.SETTA_DB.prepare(
      `UPDATE gym_members SET status = 'left', updated_at = CURRENT_TIMESTAMP
       WHERE gym_id = ? AND user_id = ?`,
    ).bind(gymId, userId),
    env.SETTA_DB.prepare(
      `DELETE FROM gym_routine_assignments
       WHERE user_id = ? AND routine_id IN (SELECT id FROM gym_routines WHERE gym_id = ?)`,
    ).bind(userId, gymId),
  ]);
  return json({ ok: true });
}

async function changeGymRole(request, env, userId, gymId, memberId) {
  const body = await readJson(request);
  const role = String(body.role || "");
  if (!GYM_ROLES.includes(role)) return json({ error: "Rol inválido." }, 400);
  const access = await gymAccess(env, userId, gymId, { roles: ["owner"], memberIds: [memberId] });
  if (access instanceof Response) return access;
  if (memberId === userId && role !== "owner" && !(await hasAnotherOwner(env, gymId, userId))) {
    return json({ error: "El gimnasio necesita al menos un dueño." }, 409);
  }
  await env.SETTA_DB.prepare(
    `UPDATE gym_members SET role = ?, updated_at = CURRENT_TIMESTAMP
     WHERE gym_id = ? AND user_id = ? AND status = 'active'`,
  ).bind(role, gymId, memberId).run();
  return json({ ok: true, userId: memberId, role });
}

// Name and brand color, shown to every member of the gym.
async function updateGym(request, env, userId, gymId) {
  const gym = validateGym(await readJson(request));
  if (gym.error) return json({ error: gym.error }, 400);
  const access = await gymAccess(env, userId, gymId, { roles: ["owner"] });
  if (access instanceof Response) return access;
  await env.SETTA_DB.prepare(
    "UPDATE gyms SET name = ?, brand_color = COALESCE(?, brand_color), updated_at = CURRENT_TIMESTAMP WHERE id = ?",
  ).bind(gym.name, gym.brandColor, gymId).run();
  return gymResponse(env, userId, gymId);
}

async function rotateGymInvite(env, userId, gymId) {
  const access = await gymAccess(env, userId, gymId, { roles: ["owner"] });
  if (access instanceof Response) return access;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      await env.SETTA_DB.prepare(
        "UPDATE gyms SET invite_code = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
      ).bind(inviteCode(), gymId).run();
      return gymResponse(env, userId, gymId);
    } catch (error) {
      if (!String(error).toLowerCase().includes("unique")) throw error;
    }
  }
  return json({ error: "No se pudo generar un código nuevo." }, 409);
}

// One row per active member with what the panel needs: last session, days
// trained this week and the weekly goal from their profile. Never the sessions.
// Bound parameters: ?1 gym, ?2 today, ?3 week start, ?4 week end.
const GYM_ROSTER = `
  SELECT gm.user_id, gm.role, gm.joined_at, u.display_name,
    COALESCE(tp.days_per_week, 3) AS goal,
    (SELECT MAX(w.workout_date) FROM workouts w WHERE w.user_id = gm.user_id AND w.workout_date <= ?2) AS last_date,
    (SELECT COUNT(DISTINCT w.workout_date) FROM workouts w WHERE w.user_id = gm.user_id AND w.workout_date BETWEEN ?3 AND ?4) AS week_days,
    (SELECT COUNT(*) FROM workouts w WHERE w.user_id = gm.user_id AND w.workout_date BETWEEN ?3 AND ?4) AS week_sessions
  FROM gym_members gm
  JOIN users u ON u.id = gm.user_id
  LEFT JOIN training_profiles tp ON tp.user_id = gm.user_id
  WHERE gm.gym_id = ?1 AND gm.status = 'active'`;
// A member is at risk after RISK_DAYS without a session; someone who never
// logged one counts from the day they joined. ?5 is the cut-off date.
const RISK_DAYS = 10;
const AT_RISK = "COALESCE(last_date, date(joined_at)) <= ?5";
const RECORD_LOOKBACK_DAYS = 365;

// The gym's week runs Monday to Sunday in Ecuador, like the app.
function gymCalendar(now = Date.now()) {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Guayaquil" }).format(new Date(now));
  const noon = Date.parse(`${today}T12:00:00Z`);
  const weekday = (new Date(noon).getUTCDay() + 6) % 7;
  const shift = (days) => new Date(noon + days * 86_400_000).toISOString().slice(0, 10);
  return { today, weekStart: shift(-weekday), weekEnd: shift(6 - weekday), riskDate: shift(-RISK_DAYS), lookback: shift(-RECORD_LOOKBACK_DAYS) };
}

async function gymDashboard(env, userId, gymId) {
  const access = await gymAccess(env, userId, gymId, { roles: GYM_STAFF });
  if (access instanceof Response) return access;
  const calendar = gymCalendar();
  const { today, weekStart, weekEnd, riskDate, lookback } = calendar;

  const summary = await env.SETTA_DB.prepare(
    `SELECT COUNT(*) AS members,
       COALESCE(SUM(week_days > 0), 0) AS trained,
       COALESCE(SUM(week_days >= goal), 0) AS met_goal,
       COALESCE(SUM(${AT_RISK}), 0) AS at_risk,
       COALESCE(SUM(week_sessions), 0) AS sessions
     FROM (${GYM_ROSTER} AND gm.role = 'member')`,
  ).bind(gymId, today, weekStart, weekEnd, riskDate).first();

  // Best estimated 1RM of each exercise this week against the best of the
  // previous year, only for members who trained this week. Same formula as
  // estimate1rm() in public/app.js.
  const records = await env.SETTA_DB.prepare(
    `WITH active AS (
       SELECT DISTINCT w.user_id FROM gym_members gm
       JOIN workouts w ON w.user_id = gm.user_id
       WHERE gm.gym_id = ?1 AND gm.status = 'active' AND gm.role = 'member' AND w.workout_date BETWEEN ?2 AND ?3
     ),
     best AS (
       SELECT w.user_id,
         COALESCE(ws.exercise_slug, 'name:' || lower(trim(ws.exercise))) AS exercise_key,
         w.workout_date >= ?2 AS this_week,
         MAX(CASE WHEN ws.reps <= 1 THEN ws.weight ELSE ws.weight * (1 + MIN(ws.reps, 12) / 30.0) END) AS best,
         MAX(ws.exercise) AS exercise
       FROM active a
       JOIN workouts w ON w.user_id = a.user_id
       JOIN workout_sets ws ON ws.workout_id = w.id
       WHERE ws.weight > 0 AND w.workout_date BETWEEN ?4 AND ?3
       GROUP BY w.user_id, exercise_key, this_week
     )
     SELECT cur.user_id, u.display_name, cur.exercise_key, cur.exercise, cur.best, prev.best AS previous,
       COUNT(*) OVER () AS total
     FROM best cur
     JOIN best prev ON prev.user_id = cur.user_id AND prev.exercise_key = cur.exercise_key AND prev.this_week = 0
     JOIN users u ON u.id = cur.user_id
     WHERE cur.this_week = 1 AND cur.best > prev.best
     ORDER BY (cur.best - prev.best) / prev.best DESC, cur.user_id
     LIMIT 10`,
  ).bind(gymId, weekStart, weekEnd, lookback).all();

  return json({
    week: { today, start: weekStart, end: weekEnd, riskDays: RISK_DAYS },
    summary: {
      members: summary.members,
      trainedThisWeek: summary.trained,
      metGoal: summary.met_goal,
      atRisk: summary.at_risk,
      sessionsThisWeek: summary.sessions,
    },
    records: records.results.map((row) => ({
      userId: row.user_id,
      displayName: row.display_name,
      exercise: exerciseBySlug.get(row.exercise_key)?.name || row.exercise,
      best: Math.round(row.best * 10) / 10,
      previous: Math.round(row.previous * 10) / 10,
    })),
    recordCount: records.results[0]?.total || 0,
  });
}

// Finances: the payments the owner records for each member and the gym's
// monthly costs, read together with what SETTA already knows (who trains, who
// joined, who stopped). Owner only. Nothing here is estimated: a figure
// without data comes back as null and the page says what to record.
const PAYMENT_PLANS = ["mensual", "trimestral", "semestral", "anual", "otro"];
const PAYMENT_STATUSES = ["pagado", "pendiente"];
const EXPENSE_CATEGORIES = ["arriendo", "nomina", "servicios", "mantenimiento", "marketing", "otros"];
const MAX_PAYMENT_ROWS = 2000;
const FINANCE_MONTHS = 12;
// The scorecard's targets, the same for every gym. `basis` is shown next to
// each one so the owner sees where it comes from.
const FINANCE_TARGETS = {
  collection: { target: 0.95, better: "higher", basis: "Estándar de SETTA: menos de 1 de cada 20 cuotas sin cobrar." },
  margin: { target: 0.25, better: "higher", basis: "Cadenas grandes reportan 30–40 % de margen EBITDA (Smart Fit 31,6 % y clubes propios de Planet Fitness 37,6 % en 2024)." },
  revenuePerMember: { target: null, better: "higher", basis: "Que no baje del promedio de los 3 meses anteriores." },
  churn: { target: 0.034, better: "lower", basis: "La industria retiene 66,4 % de sus socios al año (Health & Fitness Association, 2025), unos 3,4 % de bajas al mes." },
  retention90: { target: 0.7, better: "higher", basis: "Estándar de SETTA: la mitad de los socios nuevos se va en sus primeros 6 meses (IHRSA); a 90 días deberían seguir 7 de cada 10." },
  activation: { target: 0.8, better: "higher", basis: "Estándar de SETTA: 8 de cada 10 socios nuevos entrenan en su primera semana." },
  atRisk: { target: 0.15, better: "lower", basis: `Estándar de SETTA: menos de 15 % de los socios con ${RISK_DAYS} días o más sin registrar.` },
  routines: { target: 0.5, better: "higher", basis: "Estándar de SETTA: la mitad de los socios con una rutina asignada por el equipo." },
  habit: { target: 0.5, better: "higher", basis: "Estándar de SETTA: la mitad de los socios activos registra 2 o más sesiones por semana (8 al mes)." },
};

function monthShift(month, delta) {
  const [year, number] = month.split("-").map(Number);
  return new Date(Date.UTC(year, number - 1 + delta, 1)).toISOString().slice(0, 7);
}

function monthEnd(month) {
  const [year, number] = month.split("-").map(Number);
  return new Date(Date.UTC(year, number, 0)).toISOString().slice(0, 10);
}

function isCalendarDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(`${value}T00:00:00Z`);
  return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === value;
}

function parseMoneyCents(value) {
  const text = String(value ?? "").trim().replace(/\s|\$/g, "").replace(",", ".");
  return text === "" || !/^\d+(\.\d{1,2})?$/.test(text) ? NaN : Math.round(Number(text) * 100);
}

function validatePayment(row) {
  const payment = {
    userId: row.userId == null || row.userId === "" ? null : Number(row.userId),
    email: row.email ? normalizeEmail(row.email) : "",
    paidOn: String(row.paidOn ?? "").trim(),
    amountCents: parseMoneyCents(row.amount),
    plan: String(row.plan || "mensual").trim().toLowerCase(),
    months: row.months == null || row.months === "" ? 1 : Number(row.months),
    status: String(row.status || "pagado").trim().toLowerCase(),
  };
  if (payment.userId === null && !payment.email) payment.error = "Falta el socio: su correo de SETTA.";
  else if (payment.userId !== null && !Number.isSafeInteger(payment.userId)) payment.error = "Socio inválido.";
  else if (!isCalendarDate(payment.paidOn)) payment.error = "La fecha debe ser AAAA-MM-DD.";
  else if (!integerIn(payment.amountCents, 1, 10_000_000)) payment.error = "El monto debe estar entre 0,01 y 100000, con punto o coma para los centavos.";
  else if (!PAYMENT_PLANS.includes(payment.plan)) payment.error = `El plan debe ser ${PAYMENT_PLANS.join(", ")}.`;
  else if (!integerIn(payment.months, 1, 12)) payment.error = "Los meses cubiertos van de 1 a 12.";
  else if (!PAYMENT_STATUSES.includes(payment.status)) payment.error = "El estado debe ser pagado o pendiente.";
  return payment;
}

// One payment from the form, or many from a CSV. Members are matched by id or
// by e-mail, and only among the gym's active members.
async function recordPayments(request, env, userId, gymId) {
  const access = await gymAccess(env, userId, gymId, { roles: ["owner"] });
  if (access instanceof Response) return access;
  const body = await readJson(request);
  const rows = Array.isArray(body.rows) ? body.rows : [];
  if (!rows.length || rows.length > MAX_PAYMENT_ROWS) return json({ error: `Envía entre 1 y ${MAX_PAYMENT_ROWS} pagos a la vez.` }, 400);
  const payments = rows.map((row) => validatePayment(row && typeof row === "object" ? row : {}));

  const members = new Map();
  const emails = [...new Set(payments.filter((p) => !p.error && p.userId === null).map((p) => p.email))];
  for (let i = 0; i < emails.length; i += 50) {
    const chunk = emails.slice(i, i + 50);
    const found = await env.SETTA_DB.prepare(
      `SELECT u.id, u.email FROM users u
       JOIN gym_members gm ON gm.user_id = u.id AND gm.gym_id = ? AND gm.status = 'active'
       WHERE u.email IN (${chunk.map(() => "?").join(",")})`,
    ).bind(gymId, ...chunk).all();
    for (const row of found.results) members.set(`email:${row.email.toLowerCase()}`, row.id);
  }
  const ids = [...new Set(payments.filter((p) => !p.error && p.userId !== null).map((p) => p.userId))];
  for (let i = 0; i < ids.length; i += 50) {
    const chunk = ids.slice(i, i + 50);
    const found = await env.SETTA_DB.prepare(
      `SELECT user_id FROM gym_members WHERE gym_id = ? AND status = 'active' AND user_id IN (${chunk.map(() => "?").join(",")})`,
    ).bind(gymId, ...chunk).all();
    for (const row of found.results) members.set(`id:${row.user_id}`, row.user_id);
  }

  const statements = [];
  const rejected = [];
  payments.forEach((payment, index) => {
    const memberId = payment.error ? null : members.get(payment.userId !== null ? `id:${payment.userId}` : `email:${payment.email}`);
    if (!payment.error && !memberId) payment.error = "Esa persona no es socia activa de este gimnasio.";
    if (payment.error) {
      rejected.push({ row: index + 1, error: payment.error });
      return;
    }
    statements.push(env.SETTA_DB.prepare(
      `INSERT INTO gym_payments (gym_id, user_id, paid_on, amount_cents, plan, months_covered, status, created_by_user_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(gymId, memberId, payment.paidOn, payment.amountCents, payment.plan, payment.months, payment.status, userId));
  });
  for (let i = 0; i < statements.length; i += 100) await env.SETTA_DB.batch(statements.slice(i, i + 100));
  const result = { saved: statements.length, rejectedCount: rejected.length, rejected: rejected.slice(0, 20) };
  return statements.length ? json(result, 201) : json({ ...result, error: "No se guardó ningún pago. Revisa las filas con error." }, 400);
}

async function deletePayment(env, userId, gymId, paymentId) {
  const access = await gymAccess(env, userId, gymId, { roles: ["owner"] });
  if (access instanceof Response) return access;
  const result = await env.SETTA_DB.prepare("DELETE FROM gym_payments WHERE id = ? AND gym_id = ?").bind(paymentId, gymId).run();
  if (!result.meta.changes) return json({ error: "Pago no encontrado." }, 404);
  return json({ ok: true });
}

// The month's costs by category. An empty value removes that category.
async function saveExpenses(request, env, userId, gymId) {
  const access = await gymAccess(env, userId, gymId, { roles: ["owner"] });
  if (access instanceof Response) return access;
  const body = await readJson(request);
  const month = String(body.month || "");
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return json({ error: "El mes debe ser AAAA-MM." }, 400);
  const entries = body.items && typeof body.items === "object" ? Object.entries(body.items) : [];
  if (!entries.length) return json({ error: "Escribe al menos un costo." }, 400);
  const statements = [];
  for (const [category, value] of entries) {
    if (!EXPENSE_CATEGORIES.includes(category)) return json({ error: "Categoría de costo inválida." }, 400);
    if (value === null || String(value).trim() === "") {
      statements.push(env.SETTA_DB.prepare("DELETE FROM gym_expenses WHERE gym_id = ? AND month = ? AND category = ?").bind(gymId, month, category));
      continue;
    }
    const cents = parseMoneyCents(value);
    if (!integerIn(cents, 0, 1_000_000_000)) return json({ error: "Cada costo debe ser un monto entre 0 y 10000000, con punto o coma para los centavos." }, 400);
    statements.push(env.SETTA_DB.prepare(
      `INSERT INTO gym_expenses (gym_id, month, category, amount_cents, updated_by_user_id) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(gym_id, month, category) DO UPDATE SET
         amount_cents = excluded.amount_cents, updated_by_user_id = excluded.updated_by_user_id, updated_at = CURRENT_TIMESTAMP`,
    ).bind(gymId, month, category, cents, userId));
  }
  await env.SETTA_DB.batch(statements);
  return json({ ok: true });
}

async function gymFinance(env, userId, gymId) {
  const access = await gymAccess(env, userId, gymId, { roles: ["owner"] });
  if (access instanceof Response) return access;
  const { today, weekStart, weekEnd, riskDate } = gymCalendar();
  const current = today.slice(0, 7);
  const months = Array.from({ length: FINANCE_MONTHS }, (_, i) => monthShift(current, i - FINANCE_MONTHS + 1));
  // One month before the window, so the first month's churn has a base.
  const from = `${monthShift(months[0], -1)}-01`;
  const db = env.SETTA_DB;

  const [activity, joins, money, costs, roster, routines, recent] = await Promise.all([
    // Members who trained each month, those with 8+ sessions, and how many of
    // them trained again the next month. Only sessions while they were members.
    db.prepare(
      `WITH s AS (
         SELECT w.user_id, substr(w.workout_date, 1, 7) AS ym, COUNT(*) AS n
         FROM gym_members gm JOIN workouts w ON w.user_id = gm.user_id
         WHERE gm.gym_id = ?1 AND gm.role = 'member' AND w.workout_date BETWEEN ?2 AND ?3
           AND w.workout_date >= substr(gm.joined_at, 1, 10)
           AND (gm.status = 'active' OR w.workout_date <= substr(gm.updated_at, 1, 10))
         GROUP BY w.user_id, ym)
       SELECT a.ym, COUNT(*) AS active, SUM(a.n >= 8) AS habit, COUNT(b.user_id) AS kept_next
       FROM s a LEFT JOIN s b ON b.user_id = a.user_id AND b.ym = strftime('%Y-%m', a.ym || '-01', '+1 month')
       GROUP BY a.ym`,
    ).bind(gymId, from, today).all(),
    // Members who joined each month, trained in their first week, and were still training 90 days later.
    db.prepare(
      `SELECT substr(gm.joined_at, 1, 7) AS ym, COUNT(*) AS joined,
         SUM(EXISTS (SELECT 1 FROM workouts w WHERE w.user_id = gm.user_id
           AND w.workout_date BETWEEN substr(gm.joined_at, 1, 10) AND date(gm.joined_at, '+7 days'))) AS activated,
         SUM(EXISTS (SELECT 1 FROM workouts w WHERE w.user_id = gm.user_id
           AND w.workout_date >= date(gm.joined_at, '+90 days')
           AND (gm.status = 'active' OR w.workout_date <= substr(gm.updated_at, 1, 10)))) AS kept90
       FROM gym_members gm
       WHERE gm.gym_id = ?1 AND gm.role = 'member' AND gm.joined_at >= ?2
       GROUP BY ym`,
    ).bind(gymId, from).all(),
    db.prepare(
      `SELECT substr(paid_on, 1, 7) AS ym,
         SUM(CASE WHEN status = 'pagado' THEN amount_cents ELSE 0 END) AS paid,
         SUM(CASE WHEN status = 'pendiente' THEN amount_cents ELSE 0 END) AS pending,
         COUNT(*) AS payments
       FROM gym_payments WHERE gym_id = ?1 AND paid_on BETWEEN ?2 AND ?3 GROUP BY ym`,
    ).bind(gymId, from, monthEnd(current)).all(),
    db.prepare("SELECT month, category, amount_cents FROM gym_expenses WHERE gym_id = ?1 AND month BETWEEN ?2 AND ?3")
      .bind(gymId, months[0], current).all(),
    db.prepare(`SELECT COUNT(*) AS members, COALESCE(SUM(${AT_RISK}), 0) AS at_risk FROM (${GYM_ROSTER} AND gm.role = 'member')`)
      .bind(gymId, today, weekStart, weekEnd, riskDate).first(),
    db.prepare(
      `SELECT COUNT(DISTINCT a.user_id) AS assigned FROM gym_routine_assignments a
       JOIN gym_routines r ON r.id = a.routine_id AND r.gym_id = ?1
       JOIN gym_members gm ON gm.gym_id = ?1 AND gm.user_id = a.user_id AND gm.status = 'active' AND gm.role = 'member'`,
    ).bind(gymId).first(),
    db.prepare(
      `SELECT p.id, p.paid_on, p.amount_cents, p.plan, p.months_covered, p.status, u.display_name
       FROM gym_payments p JOIN users u ON u.id = p.user_id
       WHERE p.gym_id = ? ORDER BY p.paid_on DESC, p.id DESC LIMIT 20`,
    ).bind(gymId).all(),
  ]);

  const byMonth = (rows) => new Map(rows.results.map((row) => [row.ym, row]));
  const act = byMonth(activity);
  const joined = byMonth(joins);
  const paid = byMonth(money);
  const expenseRows = costs.results.map((row) => ({ month: row.month, category: row.category, amount: row.amount_cents / 100 }));
  const expenseTotal = new Map();
  for (const row of expenseRows) expenseTotal.set(row.month, (expenseTotal.get(row.month) || 0) + row.amount);
  const share = (part, whole) => (whole ? part / whole : null);

  const series = months.map((month) => {
    const a = act.get(month);
    const previous = act.get(monthShift(month, -1));
    const j = joined.get(month);
    const p = paid.get(month);
    const revenue = p ? p.paid / 100 : 0;
    const expenses = expenseTotal.has(month) ? expenseTotal.get(month) : null;
    const complete = month < current;
    return {
      month,
      complete,
      activeMembers: a?.active || 0,
      habit: share(a?.habit || 0, a?.active || 0),
      churn: complete && previous?.active ? 1 - previous.kept_next / previous.active : null,
      churned: complete && previous ? previous.active - previous.kept_next : null,
      newMembers: j?.joined || 0,
      activation: monthEnd(month) <= today && j ? share(j.activated, j.joined) : null,
      retention90: j && Date.parse(monthEnd(month)) + 90 * 86_400_000 <= Date.parse(today) ? share(j.kept90, j.joined) : null,
      revenue,
      pending: p ? p.pending / 100 : 0,
      payments: p?.payments || 0,
      collection: p && p.paid + p.pending ? p.paid / (p.paid + p.pending) : null,
      expenses,
      margin: expenses !== null && revenue ? (revenue - expenses) / revenue : null,
      revenuePerMember: revenue && a?.active ? revenue / a.active : null,
    };
  });

  // The scorecard reads the last complete month; 90-day retention, the last cohort old enough.
  const reference = monthShift(current, -1);
  const ref = series.find((row) => row.month === reference);
  const prior = series.filter((row) => row.month < reference && row.revenuePerMember !== null).slice(-3);
  const priorAverage = prior.length ? prior.reduce((sum, row) => sum + row.revenuePerMember, 0) / prior.length : null;
  const cohort = [...series].reverse().find((row) => row.retention90 !== null);
  const kpi = (id, perspective, name, value, unit, note, extra = {}) => {
    const rule = FINANCE_TARGETS[id];
    const target = extra.target !== undefined ? extra.target : rule.target;
    const met = value === null || target === null ? null : rule.better === "higher" ? value >= target : value <= target;
    return { id, perspective, name, value, unit, target, better: rule.better, met, basis: rule.basis, note, ...extra };
  };
  const kpis = [
    kpi("collection", "Financiera", "Tasa de cobranza", ref?.collection ?? null, "pct", "Cuotas cobradas ÷ cuotas registradas (cobradas y pendientes) del mes."),
    kpi("margin", "Financiera", "Margen operativo", ref?.margin ?? null, "pct", "(Ingresos cobrados − costos del mes) ÷ ingresos cobrados."),
    kpi("revenuePerMember", "Financiera", "Ingreso por socio activo", ref?.revenuePerMember ?? null, "usd", "Ingresos cobrados del mes ÷ socios que entrenaron ese mes.", { target: priorAverage }),
    kpi("churn", "Cliente", "Churn mensual", ref?.churn ?? null, "pct", "Socios que entrenaron el mes anterior y no volvieron a entrenar este mes ÷ socios activos del mes anterior."),
    kpi("retention90", "Cliente", "Retención a 90 días", cohort?.retention90 ?? null, "pct", "Socios nuevos que siguen entrenando 90 días después de unirse.", { month: cohort?.month || null }),
    kpi("activation", "Procesos internos", "Activación en la primera semana", ref?.activation ?? null, "pct", "Socios nuevos del mes que registran una sesión en sus primeros 7 días."),
    kpi("atRisk", "Procesos internos", "Socios en riesgo", share(roster.at_risk, roster.members), "pct", `Socios con ${RISK_DAYS} días o más sin registrar ÷ socios actuales.`, { month: current }),
    kpi("routines", "Aprendizaje y crecimiento", "Socios con rutina del equipo", share(routines.assigned, roster.members), "pct", "Socios actuales con al menos una rutina asignada por un entrenador ÷ socios actuales.", { month: current }),
    kpi("habit", "Aprendizaje y crecimiento", "Socios con hábito de registro", ref?.habit ?? null, "pct", "Socios activos del mes con 8 o más sesiones registradas en SETTA ÷ socios activos."),
  ];

  return json({
    today,
    referenceMonth: reference,
    months: series,
    kpis,
    expenses: expenseRows,
    expenseCategories: EXPENSE_CATEGORIES,
    plans: PAYMENT_PLANS,
    recentPayments: recent.results.map((row) => ({
      id: row.id, paidOn: row.paid_on, amount: row.amount_cents / 100, plan: row.plan,
      months: row.months_covered, status: row.status, displayName: row.display_name,
    })),
  });
}

// SETTA Coach: an AI chat in each member's profile for questions about
// exercise technique, progression, RIR and recommendations. It needs the
// ANTHROPIC_API_KEY secret; without it /api/auth/me answers coach: false and the
// app hides it. The app keeps the conversation and sends it with each question;
// the base only counts messages and tokens per day (coach_usage).
const COACH_MODEL = "claude-opus-5-5";
const COACH_DAILY_MESSAGES = 30;
const COACH_MAX_TURNS = 12;
const COACH_MAX_CHARS = 1500;
const COACH_RECENT_WORKOUTS = 8;
const COACH_SYSTEM = `Eres SETTA Coach, el entrenador virtual de la app SETTA, que usan los socios de gimnasios independientes para registrar sus entrenamientos de fuerza (series, repeticiones, peso y RIR).

Ayudas con:
- Técnica y ejecución de ejercicios: postura, rango de movimiento, respiración, errores comunes y señales para corregirlos.
- Progresión: cuándo subir peso o repeticiones, cómo usar el RIR (repeticiones en reserva), deloads y estancamientos.
- Recomendaciones de rutina, alternativas a un ejercicio según el equipo disponible, calentamiento y descanso entre series.
- Hábitos que afectan al entrenamiento: sueño, constancia, hidratación y nutrición general.

Cómo respondes:
- En español, con tuteo, con energía y criterio, como el mejor entrenador de sala que conoce al socio. Directo al grano.
- Usa sus datos siempre que sirvan y cítalos con números: "tu mejor serie de sentadilla fue 80 kg × 6 con RIR 2". No inventes datos que no están.
- Da números concretos: pesos para la próxima sesión (en su unidad, redondeados a discos de 2,5 kg o 5 lb), series, repeticiones, RIR y descanso. Regla de progresión de SETTA: si completó todas las series con RIR ≥ 2 sube 2,5 a 5 %; con RIR 1 repite el peso; con RIR 0 o fallos baja 5 %.
- Formato para leer en el teléfono: una frase de respuesta directa, luego viñetas o una lista numerada corta, y termina con una línea "**Hoy:**" con la acción concreta. Encabezados cortos con ### solo si la respuesta tiene varias partes. Máximo unas 12 líneas salvo que pida un plan completo.
- Si te pide una sesión, arma una tabla simple en lista: ejercicio — series × reps @ RIR — peso sugerido.
- Si ves algo importante en sus datos que no preguntó (lleva días sin entrenar, se estancó en un ejercicio, reportó molestias, entrena menos de lo que se propuso), menciónalo en una línea al final.
- Si falta un dato para responder bien, pregunta una sola cosa.
- Cuando cites el machine learning, usa la probabilidad tal como llega (nunca digas «0 %»: si llega «menos de 1 %», di eso) y explica el modelo en palabras simples.

Límites:
- No diagnosticas lesiones ni enfermedades, ni das planes médicos, dietas clínicas o dosis de suplementos o fármacos. Ante dolor agudo, dolor que no cede, mareo, dolor en el pecho o una lesión, recomienda parar y consultar a un médico o fisioterapeuta; puedes sugerir qué evitar mientras tanto.
- Para molestias leves, propón bajar carga o rango y avisar a su entrenador del gimnasio.
- Si te preguntan algo que no tiene que ver con entrenamiento, salud general o la app, dilo en una frase y vuelve al tema.
- No sustituyes al entrenador del gimnasio: si el socio tiene una rutina asignada, respétala y sugiere hablar con su entrenador antes de cambiarla.
- Escribe los decimales con coma y los miles con punto, como en Ecuador: 80,0 %, 0,89, US$ 1.500.`;

function coachConfigured(env) {
  return Boolean(env.ANTHROPIC_API_KEY);
}

function coachMessages(body) {
  const list = Array.isArray(body.messages) ? body.messages.slice(-COACH_MAX_TURNS) : [];
  const messages = [];
  for (const item of list) {
    const role = item?.role === "assistant" ? "assistant" : item?.role === "user" ? "user" : null;
    const content = typeof item?.content === "string" ? item.content.trim() : "";
    if (!role || !content) return { error: "Mensaje no válido." };
    if (content.length > COACH_MAX_CHARS) return { error: `Cada mensaje puede tener hasta ${COACH_MAX_CHARS} caracteres.` };
    messages.push({ role, content });
  }
  while (messages.length && messages[0].role !== "user") messages.shift();
  if (!messages.length || messages.at(-1).role !== "user") return { error: "Escribe tu pregunta." };
  return { messages };
}

// What the coach knows of the member: the profile and a summary of the last
// sessions (best set per exercise). Only the member's own data.
async function coachContext(env, userId, stage = () => {}) {
  stage("context");
  const profile = await env.SETTA_DB.prepare("SELECT * FROM training_profiles WHERE user_id = ?").bind(userId).first();
  const unit = profile?.weight_unit === "lb" ? "lb" : "kg";
  const shown = (kg) => (unit === "lb" ? Math.round(kg * 2.20462 * 10) / 10 : Math.round(kg * 10) / 10);
  const lines = [];
  if (profile) {
    lines.push("Perfil del socio:");
    if (profile.age) lines.push(`- Edad: ${profile.age} años`);
    if (profile.weight_kg) lines.push(`- Peso corporal: ${shown(profile.weight_kg)} ${unit}`);
    if (profile.height_cm) lines.push(`- Estatura: ${profile.height_cm} cm`);
    lines.push(`- Experiencia: ${profile.has_trained_before ? `${profile.training_months ?? "?"} meses entrenando` : "empieza a entrenar"}`);
    if (profile.rir_familiarity) lines.push(`- Conoce el RIR: ${profile.rir_familiarity}`);
    if (profile.primary_goal) lines.push(`- Objetivo: ${profile.primary_goal}`);
    if (profile.days_per_week) lines.push(`- Días por semana: ${profile.days_per_week}, ${profile.session_minutes ?? "?"} min por sesión`);
    if (profile.equipment) lines.push(`- Equipo: ${profile.equipment}`);
    if (profile.sleep_hours) lines.push(`- Sueño: ${profile.sleep_hours} h`);
    if (profile.has_limitations && profile.limitations_note) lines.push(`- Limitaciones que declaró: ${profile.limitations_note}`);
    lines.push(`- Unidad de peso: ${unit}`);
  } else {
    lines.push("El socio aún no completó su perfil.");
  }
  const workouts = await env.SETTA_DB.prepare(
    `SELECT id, name, workout_date, duration_minutes, issue_type, issue_area FROM workouts
     WHERE user_id = ? ORDER BY workout_date DESC, id DESC LIMIT ?`,
  ).bind(userId, COACH_RECENT_WORKOUTS).all();
  const rows = workouts.results || [];
  if (rows.length) {
    const sets = await env.SETTA_DB.prepare(
      `SELECT ws.workout_id, ws.exercise, ws.weight, ws.reps, ws.rir FROM workout_sets ws
       WHERE ws.workout_id IN (SELECT id FROM workouts WHERE user_id = ? ORDER BY workout_date DESC, id DESC LIMIT ?)
       ORDER BY ws.workout_id, ws.set_order`,
    ).bind(userId, COACH_RECENT_WORKOUTS).all();
    lines.push("", `Últimas ${rows.length} sesiones (de la más reciente a la más antigua; mejor serie por ejercicio):`);
    for (const workout of rows) {
      const best = new Map();
      let count = 0;
      for (const set of sets.results || []) {
        if (set.workout_id !== workout.id) continue;
        count += 1;
        const current = best.get(set.exercise);
        if (!current || set.weight > current.weight || (set.weight === current.weight && set.reps > current.reps)) best.set(set.exercise, set);
      }
      const exercises = [...best.values()].map((set) => `${set.exercise} ${shown(set.weight)} ${unit} × ${set.reps} (RIR ${set.rir})`).join("; ");
      const issue = workout.issue_type && workout.issue_type !== "none"
        ? ` · reportó ${workout.issue_type === "discomfort" ? "molestia" : "agujetas"}${workout.issue_area ? ` en ${workout.issue_area}` : ""}`
        : "";
      lines.push(`- ${workout.workout_date} · ${workout.name} · ${workout.duration_minutes} min · ${count} series: ${exercises || "sin series"}${issue}`);
    }
  } else {
    lines.push("", "Todavía no registró sesiones.");
  }
  const [records, weeks, last, routines, issues] = await Promise.all([
    env.SETTA_DB.prepare(
      `SELECT exercise, COUNT(*) AS sets, MAX(weight) AS top,
         MAX(weight * (1 + reps / 30.0)) AS e1rm, MAX(w.workout_date) AS last_date
       FROM workout_sets ws JOIN workouts w ON w.id = ws.workout_id
       WHERE w.user_id = ? AND ws.weight > 0 GROUP BY ws.exercise ORDER BY sets DESC LIMIT 10`,
    ).bind(userId).all(),
    env.SETTA_DB.prepare(
      `SELECT COUNT(*) AS sessions, COUNT(DISTINCT strftime('%Y-%W', workout_date)) AS weeks FROM workouts
       WHERE user_id = ? AND workout_date >= date('now', '-28 days')`,
    ).bind(userId).first(),
    env.SETTA_DB.prepare("SELECT MAX(workout_date) AS d FROM workouts WHERE user_id = ?").bind(userId).first(),
    env.SETTA_DB.prepare(
      `SELECT r.id, r.name, r.notes, g.name AS gym FROM gym_routine_assignments a
       JOIN gym_routines r ON r.id = a.routine_id JOIN gyms g ON g.id = r.gym_id
       JOIN gym_members gm ON gm.gym_id = r.gym_id AND gm.user_id = a.user_id AND gm.status = 'active'
       WHERE a.user_id = ? ORDER BY a.assigned_at DESC LIMIT 2`,
    ).bind(userId).all(),
    env.SETTA_DB.prepare(
      `SELECT workout_date, issue_type, issue_area FROM workouts WHERE user_id = ? AND issue_type IS NOT NULL
       AND issue_type <> 'none' AND workout_date >= date('now', '-30 days') ORDER BY workout_date DESC LIMIT 5`,
    ).bind(userId).all(),
  ]);
  if (records.results?.length) {
    lines.push("", "Ejercicios que más hace, con su récord (1RM estimado con Epley):");
    for (const r of records.results) lines.push(`- ${r.exercise}: ${r.sets} series registradas · peso máximo ${shown(r.top)} ${unit} · 1RM estimado ${shown(r.e1rm)} ${unit} · última vez ${r.last_date}`);
  }
  lines.push("", `Constancia: ${weeks?.sessions ?? 0} sesiones en los últimos 28 días${profile?.days_per_week ? ` (su meta es ${profile.days_per_week} por semana, unas ${profile.days_per_week * 4} en 4 semanas)` : ""}.`);
  if (last?.d) lines.push(`Última sesión: ${last.d}.`);
  for (const routine of routines.results || []) {
    const items = await env.SETTA_DB.prepare(
      "SELECT exercise, sets, reps, rir FROM gym_routine_exercises WHERE routine_id = ? ORDER BY position",
    ).bind(routine.id).all();
    lines.push("", `Rutina asignada por su entrenador en ${routine.gym}: «${routine.name}»${routine.notes ? ` (nota: ${routine.notes})` : ""}`);
    for (const item of items.results || []) lines.push(`- ${item.exercise}: ${item.sets} × ${item.reps} @ RIR ${item.rir}`);
  }
  if (issues.results?.length) {
    lines.push("", "Molestias o agujetas reportadas en los últimos 30 días:");
    for (const i of issues.results) lines.push(`- ${i.workout_date}: ${i.issue_type === "discomfort" ? "molestia" : "agujetas"}${i.issue_area ? ` en ${i.issue_area}` : ""}`);
  }
  // Machine learning, only with the member's own data: the drop-off risk from the churn model and the trend of
  // each main exercise from the curve that best predicts it.
  stage("model");
  const [ml, data] = await Promise.all([memberSignals(env, userId).catch(() => null), coachData(env, userId)]);
  if (ml) {
    const r = riskReading(ml);
    lines.push("", r
      ? `Machine learning de abandono (${ml.kind}, el mejor de 3 modelos probados con el hábito de los socios de los gimnasios de SETTA, AUC ${ml.auc?.toFixed(2) ?? "s/d"}): probabilidad de que deje de entrenar este mes ${r.shown}, riesgo ${r.level} (promedio ${r.base}), con ${ml.sessions} sesiones en ${ml.month} y ${ml.recency} días sin entrenar al cerrar ese mes. ${r.risky ? "Lo que más lo sube" : "Lo que lo protege"}: ${r.reasons.join("; ") || "nada destacado"}. Si lo preguntan o si el riesgo es alto, explícalo en una frase y da una acción concreta.`
      : `Machine learning de abandono: no registró sesiones en ${ml.month}; para el modelo es la señal más fuerte.`);
  }
  const today = gymCalendar().today;
  const trends = exerciseHistory(data).map((e) => [e, exerciseProgress(e, today)]).filter(([, r]) => r).slice(0, 4);
  if (trends.length) {
    lines.push("", "Machine learning de progreso (1RM estimado de sus últimas sesiones; para cada ejercicio se comparan una recta, una recta robusta y una curva de rendimientos decrecientes, y gana la que mejor predice sesiones que no vio):");
    for (const [e, r] of trends) lines.push(`- ${e.name}: modelo ${r.modelName.toLowerCase()}${r.mae !== null ? ` (error medio ${shown(r.mae)} ${unit})` : ""}, ${r.perWeek >= 0 ? "+" : "−"}${shown(Math.abs(r.perWeek))} ${unit} por semana, en 4 semanas unos ${shown(Math.max(0, r.in4))} ${unit}.`);
  }
  return lines.join("\n");
}


// SETTA Coach without AI: a free engine that answers from the member's own
// data with SETTA's progression rules (RIR), technique cues and consistency.
// Used when ANTHROPIC_API_KEY is not set. Pure functions after coachData().
const COACH_TECHNIQUE = {
  sentadilla: { name: "Sentadilla", cues: ["Pies al ancho de hombros, puntas un poco abiertas; el peso repartido en todo el pie.", "Respira hondo y aprieta el abdomen antes de bajar (bracing); suelta el aire arriba.", "Baja con las rodillas siguiendo la línea de los pies, hasta que la cadera quede a la altura de la rodilla o más abajo si mantienes la espalda neutra.", "Sube empujando el piso, pecho y cadera a la vez."], error: "Rodillas que se van hacia adentro o talones que se levantan: baja la carga y trabaja el rango.", warm: true },
  banca: { name: "Press de banca", cues: ["Escápulas juntas y hacia abajo, ligero arco en la espalda alta; glúteos y pies firmes.", "Agarre un poco más ancho que los hombros, muñecas rectas sobre los codos.", "Baja controlado hasta tocar la parte baja del pecho, codos a unos 45–70° del torso.", "Empuja la barra hacia arriba y un poco hacia los hombros."], error: "Rebotar la barra en el pecho o abrir los codos a 90°: castiga el hombro.", warm: true },
  muerto: { name: "Peso muerto", cues: ["Barra sobre la mitad del pie, espinillas cerca de la barra.", "Agarra, saca el pecho y tensa los dorsales (\"aprieta las axilas\") antes de tirar.", "Empuja el piso con las piernas; la barra sube pegada al cuerpo.", "Termina de pie con glúteos, sin echarte hacia atrás."], error: "Espalda redondeada o tirar con los brazos: baja peso y arranca cada repetición desde cero.", warm: true },
  rumano: { name: "Peso muerto rumano", cues: ["Rodillas apenas flexionadas y fijas.", "Lleva la cadera hacia atrás como para cerrar una puerta con el glúteo.", "La barra baja pegada a los muslos hasta sentir el estiramiento del femoral, con la espalda neutra.", "Sube apretando glúteos."], error: "Convertirlo en sentadilla (doblar rodillas) o redondear la espalda.", warm: true },
  remo: { name: "Remo con barra", cues: ["Torso inclinado a unos 30–45°, espalda neutra y abdomen firme.", "Tira la barra hacia el ombligo llevando los codos atrás.", "Junta escápulas arriba y baja controlado.", "Sin balancear el torso para subir el peso."], error: "Usar impulso del torso: si necesitas balancearte, el peso es alto.", warm: true },
  militar: { name: "Press militar", cues: ["De pie, glúteos y abdomen apretados, costillas abajo.", "Barra en la parte alta del pecho, codos un poco por delante.", "Empuja vertical y mete la cabeza \"por la ventana\" al pasar la barra.", "Termina con la barra sobre la mitad del pie."], error: "Arquear la zona lumbar para empujar: aprieta glúteos y baja el peso.", warm: true },
  hip: { name: "Hip thrust", cues: ["Escápulas apoyadas en el banco, barra sobre la cadera con almohadilla.", "Pies a una distancia que deje las espinillas verticales arriba.", "Sube empujando con los talones hasta alinear rodilla, cadera y hombros.", "Mentón al pecho y pausa de un segundo arriba apretando glúteos."], error: "Hiperextender la zona lumbar arriba en lugar de terminar con glúteos.", warm: true },
  jalon: { name: "Jalón al pecho", cues: ["Pecho alto y una ligera inclinación hacia atrás.", "Inicia bajando las escápulas, luego tira con los codos hacia abajo.", "La barra llega a la parte alta del pecho.", "Sube controlado hasta estirar los dorsales."], error: "Tirar con los brazos o llevar la barra detrás de la nuca.", warm: false },
  dominada: { name: "Dominadas", cues: ["Agarre un poco más ancho que los hombros, cuerpo firme.", "Baja las escápulas antes de flexionar los codos.", "Sube hasta que el mentón pase la barra.", "Baja completo y controlado."], error: "Medias repeticiones o balanceo: usa banda o máquina asistida.", warm: false },
  curl: { name: "Curl de bíceps", cues: ["Codos pegados al costado y quietos.", "Sube sin mover el torso.", "Aprieta arriba y baja en 2–3 segundos.", "Estira completo abajo."], error: "Balancear el cuerpo: es la señal de que el peso es alto.", warm: false },
  zancada: { name: "Zancadas", cues: ["Paso largo, torso erguido.", "La rodilla de atrás baja casi hasta el piso.", "La rodilla de adelante sigue la línea del pie.", "Empuja con el talón de adelante para volver."], error: "Paso muy corto que carga la rodilla de adelante.", warm: false },
  fondos: { name: "Fondos", cues: ["Hombros abajo, lejos de las orejas.", "Torso un poco inclinado para pecho, vertical para tríceps.", "Baja hasta que el codo llegue a unos 90°.", "Sube sin bloquear de golpe."], error: "Bajar demasiado con los hombros hacia adelante: molesta el hombro.", warm: false },
};
const COACH_KEYWORDS = [
  ["banca", "banca"], ["sentadilla", "sentadilla"], ["rumano", "rumano"], ["muerto", "muerto"], ["remo", "remo"],
  ["militar", "militar"], ["hip", "hip"], ["jalon", "jalon"], ["dominad", "dominada"], ["curl", "curl"], ["zancad", "zancada"], ["fondo", "fondos"],
];
const LOWER_BODY = ["piernas", "gluteos"];

function coachNorm(text) {
  return String(text || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
}

async function coachData(env, userId) {
  const profile = await env.SETTA_DB.prepare("SELECT * FROM training_profiles WHERE user_id = ?").bind(userId).first();
  const workouts = (await env.SETTA_DB.prepare(
    `SELECT id, name, workout_date, issue_type, issue_area FROM workouts WHERE user_id = ? ORDER BY workout_date DESC, id DESC LIMIT 60`,
  ).bind(userId).all()).results || [];
  const sets = (await env.SETTA_DB.prepare(
    `SELECT workout_id, exercise, exercise_slug, muscle_group, weight, reps, rir FROM workout_sets
     WHERE workout_id IN (SELECT id FROM workouts WHERE user_id = ? ORDER BY workout_date DESC, id DESC LIMIT 60)
     ORDER BY workout_id, set_order`,
  ).bind(userId).all()).results || [];
  const routine = await env.SETTA_DB.prepare(
    `SELECT r.id, r.name, g.name AS gym FROM gym_routine_assignments a JOIN gym_routines r ON r.id = a.routine_id
     JOIN gyms g ON g.id = r.gym_id JOIN gym_members gm ON gm.gym_id = r.gym_id AND gm.user_id = a.user_id AND gm.status = 'active'
     WHERE a.user_id = ? ORDER BY a.assigned_at DESC LIMIT 1`,
  ).bind(userId).first();
  const routineItems = routine ? ((await env.SETTA_DB.prepare(
    "SELECT exercise, exercise_slug, muscle_group, sets, reps, rir FROM gym_routine_exercises WHERE routine_id = ? ORDER BY position",
  ).bind(routine.id).all()).results || []) : [];
  const user = await env.SETTA_DB.prepare("SELECT display_name FROM users WHERE id = ?").bind(userId).first();
  return { profile, workouts, sets, routine: routine ? { ...routine, items: routineItems } : null, name: String(user?.display_name || "").split(/\s+/)[0] };
}

// Machine learning for the member, only with their own data:
// 1) the churn model trained on the members of SETTA's client gyms (the winner of the comparison) scores this member's last complete month and
//    gives the probability of not training next month, with the variables that push it up;
// 2) the curve that best predicts each exercise's estimated 1RM over time (progressModel).
async function memberSignals(env, userId) {
  const model = await churnModelFor(env).catch(() => null);
  if (!model) return null;
  const reference = monthShift(gymCalendar().today.slice(0, 7), -1);
  const rows = (await env.SETTA_DB.prepare(
    `SELECT substr(workout_date, 1, 7) AS ym, COUNT(*) AS n, MAX(workout_date) AS last,
       COUNT(DISTINCT (CAST(substr(workout_date, 9, 2) AS INTEGER) - 1) / 7) AS weeks
     FROM workouts WHERE user_id = ? AND workout_date >= ? AND workout_date <= ? GROUP BY ym`,
  ).bind(userId, `${monthShift(reference, -1)}-01`, monthEnd(reference)).all()).results || [];
  const since = await env.SETTA_DB.prepare(
    `SELECT MIN(ym) AS ym FROM (SELECT substr(joined_at, 1, 7) AS ym FROM gym_members WHERE user_id = ?1 AND role = 'member'
       UNION ALL SELECT substr(MIN(workout_date), 1, 7) FROM workouts WHERE user_id = ?1)`,
  ).bind(userId).first();
  const routine = await env.SETTA_DB.prepare("SELECT MIN(substr(assigned_at, 1, 7)) AS ym FROM gym_routine_assignments WHERE user_id = ?").bind(userId).first();
  const member = { months: new Map(rows.map((r) => [r.ym, r.n])), detail: new Map(rows.map((r) => [r.ym, { last: r.last, weeks: r.weeks }])) };
  if (!(member.months.get(reference) > 0)) return { month: reference, trained: false, baseRate: model.baseRate, auc: model.auc, kind: model.kind };
  const x = churnFeatures(member, reference, since?.ym, routine?.ym);
  const probability = model.predict(x);
  // Only variables that clearly separate who leaves (30 % more churn on one side of the median), in order of importance.
  const clear = model.importance.filter((w) => w.highRate !== null && w.lowRate !== null && Math.max(w.highRate, w.lowRate) >= 1.3 * Math.min(w.highRate, w.lowRate));
  const risky = (w) => (w.highRate > w.lowRate ? x[w.index] > w.median : x[w.index] <= w.median);
  const pick = (list) => list.slice(0, 3).map((w) => ({ id: w.id, label: w.label, value: x[w.index] }));
  return { month: reference, trained: true, probability, baseRate: model.baseRate, auc: model.auc, kind: model.kind,
    drivers: pick(clear.filter(risky)), protectors: pick(clear.filter((w) => !risky(w))), sessions: x[1], weeks: x[2], recency: x[0] };
}

// Least squares of y over x: slope, intercept and R².
function linearFit(points) {
  const n = points.length;
  if (n < 3) return null;
  const mx = points.reduce((t, p) => t + p[0], 0) / n;
  const my = points.reduce((t, p) => t + p[1], 0) / n;
  const sxx = points.reduce((t, p) => t + (p[0] - mx) ** 2, 0);
  if (!sxx) return null;
  const slope = points.reduce((t, p) => t + (p[0] - mx) * (p[1] - my), 0) / sxx;
  const intercept = my - slope * mx;
  return withR2(points, (t) => intercept + slope * t, () => slope);
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

// Theil-Sen: the median of the slopes between every pair of sessions. One bad day (poor sleep, a heavier warm-up
// logged as work) barely moves it, where least squares would bend.
function theilSenFit(points) {
  if (points.length < 3) return null;
  const slopes = [];
  for (let i = 0; i < points.length; i += 1) for (let j = i + 1; j < points.length; j += 1) {
    const dx = points[j][0] - points[i][0];
    if (dx) slopes.push((points[j][1] - points[i][1]) / dx);
  }
  if (!slopes.length) return null;
  const slope = median(slopes);
  const intercept = median(points.map(([x, y]) => y - slope * x));
  return withR2(points, (t) => intercept + slope * t, () => slope);
}

// Diminishing returns: y = a + b·ln(1 + t). Strength rises fast at first and then slows, as in most lifters.
function logCurveFit(points) {
  const line = linearFit(points.map(([x, y]) => [Math.log1p(Math.max(0, x)), y]));
  if (!line) return null;
  const a = line.predict(0);
  const b = line.slopeAt(0);
  return withR2(points, (t) => a + b * Math.log1p(Math.max(0, t)), (t) => b / (1 + Math.max(0, t)));
}

function withR2(points, predict, slopeAt) {
  const my = points.reduce((t, p) => t + p[1], 0) / points.length;
  const sst = points.reduce((t, p) => t + (p[1] - my) ** 2, 0);
  const sse = points.reduce((t, p) => t + (p[1] - predict(p[0])) ** 2, 0);
  return { predict, slopeAt, r2: sst ? Math.max(0, 1 - sse / sst) : 1 };
}

// Machine learning of the member's progress, only with their own sessions. Three curves for the estimated 1RM of
// an exercise over time compete: each one is fitted leaving one session out and asked to predict it, and the one
// with the smallest average error in kg wins (leave-one-out cross-validation). A tie goes to the simpler curve,
// in this order. With 4 sessions there is nothing to hold out and the straight line is used.
const PROGRESS_MODELS = [
  { id: "lineal", name: "Recta", label: "una recta (mínimos cuadrados)", fit: linearFit },
  { id: "robusta", name: "Recta robusta", label: "una recta robusta (Theil-Sen), que no se deja llevar por un día malo", fit: theilSenFit },
  { id: "curva", name: "Curva", label: "una curva de rendimientos decrecientes (sube rápido y luego se frena)", fit: logCurveFit },
];
const PROGRESS_SESSIONS = 10;

function progressModel(points, now) {
  if (points.length < 4) return null;
  const candidates = PROGRESS_MODELS.map((m) => {
    const fit = m.fit(points);
    if (!fit) return null;
    let mae = null;
    if (points.length >= 5) {
      let error = 0, count = 0;
      for (let i = 0; i < points.length; i += 1) {
        const held = m.fit(points.filter((_, j) => j !== i));
        if (!held) continue;
        error += Math.abs(held.predict(points[i][0]) - points[i][1]);
        count += 1;
      }
      mae = count ? error / count : null;
    }
    return { ...m, fit, mae };
  }).filter(Boolean);
  if (!candidates.length) return null;
  const scored = candidates.filter((c) => c.mae !== null);
  const best = scored.length ? scored.reduce((a, b) => (b.mae < a.mae * 0.97 ? b : a)) : candidates[0];
  return { model: best.id, modelName: best.name, modelLabel: best.label, perWeek: best.fit.slopeAt(now), in4: best.fit.predict(now + 4),
    r2: best.fit.r2, mae: best.mae, n: points.length, compared: candidates.map((c) => ({ id: c.id, name: c.name, mae: c.mae })) };
}

// Each exercise of the member with its sessions, newest first: heaviest set and best estimated 1RM (Epley).
function exerciseHistory(data) {
  const e1rm = (w, r) => w * (1 + r / 30);
  const byWorkout = new Map(data.workouts.map((w) => [w.id, w]));
  const ex = new Map();
  for (const s of data.sets) {
    const w = byWorkout.get(s.workout_id);
    if (!w) continue;
    const key = s.exercise_slug || coachNorm(s.exercise);
    if (!ex.has(key)) ex.set(key, { key, name: s.exercise, group: coachNorm(s.muscle_group), sessions: new Map() });
    const e = ex.get(key);
    if (!e.sessions.has(w.id)) e.sessions.set(w.id, { id: w.id, date: w.workout_date, sets: [] });
    e.sessions.get(w.id).sets.push({ weight: Number(s.weight), reps: Number(s.reps), rir: Number(s.rir) });
  }
  return [...ex.values()].map((e) => {
    const sessions = [...e.sessions.values()].sort((a, b) => (a.date < b.date ? 1 : -1)).map((s) => ({
      ...s, top: Math.max(...s.sets.map((x) => x.weight)), best: Math.max(...s.sets.map((x) => e1rm(x.weight, x.reps))),
    }));
    return { ...e, sessions, count: sessions.length };
  }).sort((a, b) => b.count - a.count);
}

// The trend of one exercise over its last sessions, in weeks from the first of them.
function exerciseProgress(e, today) {
  const s = e.sessions.slice(0, PROGRESS_SESSIONS).filter((x) => x.best > 0).reverse();
  if (s.length < 4) return null;
  const t0 = Date.parse(s[0].date);
  const weeks = (d) => (Date.parse(d) - t0) / (7 * 86400000);
  const fit = progressModel(s.map((x) => [weeks(x.date), x.best]), weeks(today));
  return fit && { ...fit, points: s.map((x) => ({ date: x.date, e1rm: Math.round(x.best * 10) / 10 })) };
}

// The member's drop-off risk in plain words: what raises it and what protects them.
const COACH_DRIVER_TEXT = {
  recency: (v) => `terminaste el mes con ${v} días sin entrenar`, sessions: (v) => `entrenaste ${v} ${v === 1 ? "vez" : "veces"} ese mes`,
  weeks: (v) => `entrenaste solo en ${v} de las semanas del mes`, previous: (v) => `venías de un mes de ${v} sesiones y bajar de ese ritmo es señal de abandono`,
  trend: () => "bajaste sesiones frente al mes anterior", tenure: (v) => `llevas ${v} ${v === 1 ? "mes" : "meses"} entrenando`,
  newcomer: () => "es tu primer mes", routine: () => "no tienes rutina de un entrenador",
};
const COACH_SAFE_TEXT = {
  recency: (v) => (v === 0 ? "entrenaste hasta el último día del mes" : `terminaste el mes con solo ${v} ${v === 1 ? "día" : "días"} sin entrenar`), sessions: (v) => `entrenaste ${v} veces ese mes`,
  weeks: (v) => (v >= 4 ? "entrenaste todas las semanas del mes" : `entrenaste en ${v} semanas del mes`), previous: (v) => `el mes anterior también entrenaste (${v} sesiones)`,
  trend: () => "mantuviste o subiste tus sesiones", tenure: (v) => `llevas ${v} ${v === 1 ? "mes" : "meses"} con el hábito`,
  newcomer: () => "ya pasaste el primer mes, el más difícil", routine: () => "tienes rutina de tu entrenador",
};
function riskPercent(p) {
  return p < 0.01 ? "menos de 1 %" : `${Math.round(p * 100)} %`;
}
function riskReading(ml) {
  if (!ml?.trained) return null;
  const p = ml.probability;
  const level = p >= ml.baseRate * 1.5 ? "alto" : p <= ml.baseRate * 0.67 ? "bajo" : "medio";
  const risky = p > ml.baseRate * 0.67;
  const reasons = (risky ? ml.drivers : ml.protectors).map((d) => (risky ? COACH_DRIVER_TEXT : COACH_SAFE_TEXT)[d.id]?.(d.value)).filter(Boolean);
  return { level, shown: riskPercent(p), base: riskPercent(ml.baseRate), risky, reasons };
}

function coachRules(data, question, today) {
  const unit = data.profile?.weight_unit === "lb" ? "lb" : "kg";
  const step = unit === "lb" ? 5 : 2.5;
  const shownW = (kg) => (unit === "lb" ? kg * 2.20462 : kg);
  const fmt = (kg) => `${(Math.round(shownW(kg) * 10) / 10).toLocaleString("es-EC")} ${unit}`;
  const roundW = (kg) => { const v = Math.round(shownW(kg) / step) * step; return unit === "lb" ? v / 2.20462 : v; };
  const e1rm = (w, r) => w * (1 + r / 30);
  const q = coachNorm(question);
  const MES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
  const dd = (d) => (d ? `${Number(d.slice(8, 10))} ${MES[Number(d.slice(5, 7)) - 1]}` : "");
  const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);

  // Exercise history: newest first.
  const byWorkout = new Map(data.workouts.map((w) => [w.id, w]));
  const list = exerciseHistory(data);

  const advice = (e, workoutId = null) => {
    const last = (workoutId && e.sessions.find((x) => x.id === workoutId)) || e.sessions[0];
    const work = last.sets.filter((x) => x.weight >= last.top * 0.9);
    const minRir = Math.min(...work.map((x) => x.rir));
    const reps = Math.round(work.reduce((s, x) => s + x.reps, 0) / work.length);
    const lower = LOWER_BODY.some((g) => e.group.includes(g));
    let next = last.top;
    let why;
    if (minRir >= 2) { next = roundW(last.top * (lower ? 1.05 : 1.025)); if (next <= last.top) next = last.top + (unit === "lb" ? 5 / 2.20462 : 2.5); why = `terminaste con RIR ${minRir} o más: te sobró margen, toca subir`; }
    else if (minRir === 1) { why = "llegaste a RIR 1: mantén el peso y busca una repetición más por serie"; }
    else { next = roundW(last.top * 0.95); why = "llegaste al fallo (RIR 0): baja un 5 % y recupera la técnica"; }
    return { last, next, reps, minRir, why, sets: work.length };
  };
  // Stalled: the best estimated 1RM of the last 3 sessions is no better than the 3 before.
  const blocks = (e) => {
    const b = e.sessions.map((s) => s.best);
    const recent = Math.max(...b.slice(0, 3));
    const before = Math.max(...b.slice(3, 6));
    return { recent, before };
  };
  const stalled = (e) => {
    if (e.sessions.length < 4) return false;
    const { recent, before } = blocks(e);
    return recent <= before * 1.01;
  };
  // Machine learning of each exercise: the curve that best predicts its own past sessions (see progressModel).
  const regression = (e) => exerciseProgress(e, today);
  const regressionText = (e) => {
    const r = regression(e);
    if (!r) return "";
    const pct = (s0) => (s0 * 100).toFixed(1).replace(".", ",");
    const weekly = r.perWeek / e.sessions[0].best;
    const reliable = r.mae !== null ? `se equivoca en promedio ${fmt(r.mae)} al predecir una sesión que no vio` : r.r2 >= 0.5 ? "la tendencia es clara" : "tus datos varían mucho, tómalo con cautela";
    return `\n\n**Machine learning (tus últimas ${r.n} sesiones):** comparé 3 modelos y el que mejor predice tus sesiones es ${r.modelLabel}; ${reliable}. Tu 1RM estimado ${r.perWeek >= 0 ? "sube" : "baja"} ${fmt(Math.abs(r.perWeek))} por semana (${weekly >= 0 ? "+" : "−"}${pct(Math.abs(weekly))} %). Si sigues igual, en 4 semanas llegarías a unos ${fmt(Math.max(0, r.in4))}.`;
  };
  const riskText = () => {
    const ml = data.ml;
    if (!ml) return "";
    if (!ml.trained) return `\n\n**Machine learning:** el mes pasado no registraste sesiones; para el modelo de abandono eso ya es la señal más fuerte. Volver esta semana es lo que más baja tu riesgo.`;
    const r = riskReading(ml);
    const level = r.level === "alto" ? "más alta que el promedio" : r.level === "bajo" ? "más baja que el promedio" : "parecida al promedio";
    const why = r.reasons.length ? ` ${r.risky ? "Lo que más lo sube" : "Lo que te protege"}: ${r.reasons.join("; ")}.` : "";
    return `\n\n**Machine learning (${ml.kind || "modelo"}, el mejor de 3 modelos probados con el hábito de los socios de SETTA):** tu probabilidad de dejar de entrenar este mes es ${r.shown}, ${level} (${r.base}).${why}`;
  };
  const matchKeys = COACH_KEYWORDS.filter(([word]) => q.includes(word)).map(([, key]) => key);
  const matched = list.filter((e) => matchKeys.some((k) => coachNorm(e.name).includes(k === "jalon" ? "jalon" : k === "hip" ? "hip" : k)));
  const focus = matched.length ? matched : [];
  const has = (...words) => words.some((w) => q.includes(w));
  const lastDate = data.workouts[0]?.workout_date || null;
  const since = lastDate ? daysBetween(lastDate, today) : null;
  const goal = data.profile?.days_per_week || null;
  const last28 = data.workouts.filter((w) => daysBetween(w.workout_date, today) < 28);
  const issues = data.workouts.filter((w) => w.issue_type && w.issue_type !== "none" && daysBetween(w.workout_date, today) <= 30);
  const name = data.name ? `${data.name}, ` : "";

  const nudge = () => {
    const notes = [];
    if (since !== null && since >= 5) notes.push(`llevas ${since} días sin registrar sesión: lo más importante hoy es volver, aunque sea con 80 % de la carga`);
    const st = list.find((e) => e.count >= 4 && stalled(e));
    if (st && !focus.includes(st)) notes.push(`tu ${st.name} no mejora hace 3 sesiones; pregúntame «¿me estoy estancando en ${st.name}?»`);
    if (issues.length && !has("dolor", "molest", "lesion", "duele")) notes.push(`reportaste ${issues[0].issue_type === "discomfort" ? "molestia" : "agujetas"}${issues[0].issue_area ? ` en ${issues[0].issue_area.toLowerCase()}` : ""} el ${dd(issues[0].workout_date)}; vigílalo`);
    return notes.length ? `\n\n**Ojo:** ${notes[0]}.` : "";
  };

  if (!data.workouts.length) {
    return `${name}todavía no tienes sesiones registradas, así que no puedo calcular tus cargas.\n\n- Registra tu primera sesión con peso, repeticiones y RIR de cada serie.\n- Elige un peso que puedas mover con técnica limpia dejando 2–3 repeticiones en reserva (RIR 2–3).\n- Desde la segunda sesión te digo cuánto subir en cada ejercicio.\n\n**Hoy:** entrena y registra cada serie; mañana te armo el plan con tus números.`;
  }

  // Pain or discomfort: safety first.
  if (has("dolor", "duele", "molest", "lesion", "lastim")) {
    const lines = [`${name}con dolor la regla es simple: **no entrenes a través del dolor**.`, "", "### Qué hacer", "- Dolor agudo, punzante, que no cede o con hinchazón: para y consulta a un médico o fisioterapeuta.", "- Molestia leve: baja la carga un 20–30 %, acorta el rango hasta donde no moleste y avisa a tu entrenador.", "- Mantén entrenando lo que no duele: el movimiento sin dolor ayuda a recuperar."];
    if (issues.length) lines.push("", "### Lo que registraste", ...issues.slice(0, 3).map((i) => `- ${dd(i.workout_date)}: ${i.issue_type === "discomfort" ? "molestia" : "agujetas"}${i.issue_area ? ` en ${i.issue_area.toLowerCase()}` : ""}`));
    lines.push("", "**Hoy:** si la molestia sigue, cambia los ejercicios que la provocan por una variante sin dolor y regístralo en la sesión.");
    return lines.join("\n");
  }

  // RIR explained with their own data.
  if (has("rir", "reserva")) {
    const all = data.sets.filter((s) => byWorkout.has(s.workout_id) && last28.some((w) => w.id === s.workout_id));
    const avg = all.length ? all.reduce((s, x) => s + Number(x.rir), 0) / all.length : null;
    const zero = all.filter((x) => Number(x.rir) === 0).length;
    return [`**RIR = repeticiones en reserva**: cuántas repeticiones más podrías haber hecho con buena técnica al terminar la serie.`, "", "- RIR 0: llegaste al fallo.", "- RIR 1–2: zona ideal para ganar fuerza y músculo con poco desgaste.", "- RIR 3–4: series de técnica o de calentamiento.", "", "### Tus números (últimas 4 semanas)",
      avg === null ? "- Aún no hay series registradas en ese período." : `- Tu RIR promedio es **${avg.toFixed(1).replace(".", ",")}** en ${all.length} series${zero ? `; ${zero} series al fallo` : ", sin series al fallo"}.`,
      avg !== null && avg > 2.5 ? "- Estás dejando mucho margen: puedes subir cargas con confianza." : avg !== null && avg < 1.2 ? "- Vas muy cerca del fallo: te va a costar recuperar; apunta a RIR 1–2." : "- Estás en buen rango.", "", "**Hoy:** en cada serie pregúntate al terminar «¿cuántas más podía hacer bien?» y anótalo honesto: de eso salen tus pesos."].join("\n");
  }

  // Technique.
  if (has("tecnica", "como hago", "como se hace", "ejecucion", "postura", "forma correcta", "como hacer")) {
    const key = matchKeys[0];
    const t = COACH_TECHNIQUE[key];
    if (!t) return `Dime el ejercicio y te doy los puntos clave. Tengo técnica de: ${Object.values(COACH_TECHNIQUE).map((x) => x.name.toLowerCase()).join(", ")}.`;
    const mine = focus[0];
    const extra = mine ? `\n\n### Con tus datos\n- Última vez: ${dd(mine.sessions[0].date)}, ${fmt(mine.sessions[0].top)} como serie más pesada.\n- Graba una serie de lado con ese peso y compárala con los puntos de arriba.` : "";
    return `### ${t.name}: puntos clave\n${t.cues.map((c, i) => `${i + 1}. ${c}`).join("\n")}\n\n**Error común:** ${t.error}${extra}\n\n**Hoy:** haz las 2 primeras series con 60 % del peso pensando solo en el punto que más te cuesta.${nudge()}`;
  }

  // Warm-up.
  if (has("calent")) {
    const e = focus[0] || list[0];
    if (!e) return `### Calentamiento antes de levantar\n1. 5 minutos de cardio suave y movilidad de cadera y hombros.\n2. El primer ejercicio con barra sola o carga mínima × 10.\n3. Unos 50 % del peso de trabajo × 6.\n4. Unos 70 % × 4 y 85 % × 2.\n\nCuando registres tus series con peso te calculo cada escalón en kilos.\n\n**Hoy:** no cuentes el calentamiento como serie de trabajo.${nudge()}`;
    const a = advice(e);
    const w = a.next;
    return `### Calentamiento para ${e.name} (trabajo: ${fmt(w)})\n1. 5 minutos de cardio suave y movilidad de cadera y hombros.\n2. Barra o carga mínima × 10.\n3. ${fmt(roundW(w * 0.5))} × 6.\n4. ${fmt(roundW(w * 0.7))} × 4.\n5. ${fmt(roundW(w * 0.85))} × 2.\n6. Empiezas tus series de ${fmt(w)}.\n\n**Hoy:** las series de aproximación no se registran como series de trabajo; descansa 1 minuto entre ellas.`;
  }

  // Rest times.
  if (has("descanso", "descansar", "cuanto descanso")) {
    return `### Descanso entre series\n- Básicos pesados (sentadilla, peso muerto, press de banca, press militar): **2–3 minutos**.\n- Accesorios (remo con mancuerna, jalón, zancadas): **90 segundos**.\n- Aislamiento (curl, extensiones, elevaciones): **60 segundos**.\n\nSi descansas menos y bajan mucho las repeticiones, estás perdiendo estímulo. La app tiene temporizador de descanso al completar cada serie.\n\n**Hoy:** usa el temporizador y no mires el celular entre series largas.${nudge()}`;
  }

  // Plateau.
  if (has("estanc", "no subo", "no avanzo", "plateau", "no progreso", "atascad")) {
    const targets = focus.length ? focus : list.filter((e) => e.count >= 4 && stalled(e));
    if (!list.length) return `${name}todavía no tengo series con peso tuyas para ver si algún ejercicio se estancó.\n\n**Hoy:** anota peso, repeticiones y RIR de cada serie; con 4 sesiones de un ejercicio ya puedo compararlas.${nudge()}`;
    if (!targets.length) return `${name}revisé tus ejercicios y **ninguno está estancado**: tu 1RM estimado subió en las últimas 3 sesiones en todos los que hacen falta comparar.\n\n${list.slice(0, 3).map((e) => `- ${e.name}: de ${fmt(e.sessions[Math.min(3, e.count - 1)].best)} a ${fmt(e.sessions[0].best)} de 1RM estimado.`).join("\n")}\n\n**Hoy:** sigue la progresión normal: pregúntame cuánto peso poner.`;
    const e = targets[0];
    const s = e.sessions.slice(0, 4);
    const isStalled = stalled(e);
    const peak = Math.max(...e.sessions.slice(0, 3).map((x) => x.top));
    return `### ${e.name}: ${isStalled ? "sí, estás estancado" : "todavía progresas"}\nTu 1RM estimado en las últimas sesiones: ${s.map((x) => `${fmt(x.best)} (${dd(x.date)})`).join(" → ")}.\n\n${isStalled ? `### Plan para salir (3 semanas)\n1. **Semana 1 (descarga):** ${fmt(roundW(peak * 0.85))}, mismas series, RIR 3.\n2. **Semana 2:** cambia el rango a 4 × 5 con ${fmt(roundW(peak * 1.025))}, RIR 2.\n3. **Semana 3:** vuelve a tu rango habitual con ${fmt(roundW(peak * 1.025))}.\n- Revisa sueño (${data.profile?.sleep_hours ? `declaraste ${data.profile.sleep_hours} h` : "apunta a 7–9 h"}) y come suficiente proteína.` : `Tu mejor 1RM estimado de las últimas 3 sesiones (${fmt(blocks(e).recent)}) supera al de las 3 anteriores (${fmt(blocks(e).before)}): no cambies nada, sigue la progresión por RIR.`}${regressionText(e)}\n\n**Hoy:** ${isStalled ? `empieza la descarga con ${fmt(roundW(peak * 0.85))}` : "sigue el plan"}.`;
  }

  // Machine learning: drop-off risk and the trend of each main exercise.
  if (has("machine", "prediccion", "predic", "riesgo", "abandon", "dejar de", "deje de", "probab", "modelo", "proyecc", "tendencia", "progreso", "voy a llegar", "mejorando")) {
    const rows = list.filter((e) => regression(e)).slice(0, 4).map((e) => {
      const r = regression(e);
      return `- **${e.name}:** ${r.perWeek >= 0 ? "+" : "−"}${fmt(Math.abs(r.perWeek))} de 1RM por semana; en 4 semanas, unos ${fmt(Math.max(0, r.in4))}. Modelo: ${r.modelName.toLowerCase()}${r.mae !== null ? `, error medio ${fmt(r.mae)}` : ""}.`;
    });
    const down = list.find((e) => { const r = regression(e); return r && r.perWeek <= 0; });
    return `${name}esto es lo que dicen los modelos con tus datos:${riskText()}\n\n### Tendencia de tus ejercicios\nPara cada ejercicio comparé una recta, una recta robusta y una curva, y me quedé con la que mejor predice tus sesiones pasadas.\n${rows.length ? rows.join("\n") : "- Necesito al menos 4 sesiones de un ejercicio para calcular su tendencia."}\n\n**Hoy:** ${down ? `revisa ${down.name}: no está subiendo; pregúntame «¿me estoy estancando en ${down.name}?».` : data.ml && data.ml.trained && data.ml.probability >= data.ml.baseRate * 1.5 ? "lo que más te conviene es fijar tus días en la agenda y cumplir la próxima sesión." : "sigue la progresión por RIR: vas bien."}`;
  }

  // Weight for today.
  if (has("peso", "cuanto", "subir", "carga", "kilo", "libra", "pongo")) {
    const targets = (focus.length ? focus : list.slice(0, 3)).slice(0, 4);
    if (!targets.length) return `${name}todavía no tengo series con peso tuyas para calcularlo.\n\n**Para empezar:** elige un peso con el que termines cada serie sintiendo que te quedan 2 o 3 repeticiones (RIR 2–3) y anótalo. Desde tu próxima sesión te digo cuánto poner.\n\n**Hoy:** registra peso, repeticiones y RIR de cada serie.${nudge()}`;
    const lines = targets.map((e) => {
      const a = advice(e);
      return `- **${e.name}: ${fmt(a.next)}** × ${a.reps} (${a.sets} series). La última vez (${dd(a.last.date)}) hiciste ${fmt(a.last.top)} × ${a.reps} y ${a.why}.`;
    });
    return `${name}con tu último registro, esto toca:\n\n${lines.join("\n")}\n\n**Regla SETTA:** RIR 2 o más → subes; RIR 1 → repites peso y buscas una repetición más; RIR 0 → bajas 5 %.\n\n**Hoy:** carga ${fmt(advice(targets[0]).next)} en ${targets[0].name} y apunta el RIR real de cada serie.${nudge()}`;
  }

  // Next session.
  if (has("sesion", "rutina", "plan", "arma", "toca hoy", "que entreno", "que hago hoy", "entrenar hoy", "proxima")) {
    if (data.routine?.items?.length) {
      const rows = data.routine.items.map((it) => {
        const e = list.find((x) => x.key === it.exercise_slug || coachNorm(x.name) === coachNorm(it.exercise));
        const w = e ? advice(e).next : null;
        return `- **${it.exercise}** — ${it.sets} × ${it.reps} @ RIR ${String(it.rir).replace(".", ",")}${w ? ` — ${fmt(w)}` : " — elige un peso para RIR " + it.rir}`;
      });
      return `### ${data.routine.name} (rutina de tu entrenador en ${data.routine.gym})\n${rows.join("\n")}\n\nLas series, repeticiones y RIR son de tu entrenador; yo solo ajusto el peso con tus registros.\n\n**Hoy:** sigue este orden y descansa 2–3 min en los básicos.${nudge()}`;
    }
    const names = [];
    for (const w of data.workouts) if (!names.includes(w.name)) names.push(w.name);
    const recent = names.filter((n) => data.workouts.some((w) => w.name === n && daysBetween(w.workout_date, today) <= 21));
    const pick = recent.length ? recent[recent.length - 1] : names[0];
    const lastOf = data.workouts.find((w) => w.name === pick);
    if (!lastOf) return `${name}todavía no tienes sesiones registradas.\n\n**Para empezar:** 3 o 4 ejercicios básicos (una sentadilla o prensa, un empuje, un jalón y un core), 3 series de 8–12 repeticiones con un peso que te deje 2 o 3 repeticiones de margen.\n\n**Hoy:** registra esa primera sesión y desde ahí ajusto cada peso.${nudge()}`;
    const exercises = [];
    for (const s of data.sets) if (s.workout_id === lastOf.id && !exercises.includes(s.exercise_slug || coachNorm(s.exercise))) exercises.push(s.exercise_slug || coachNorm(s.exercise));
    const rows = exercises.map((k) => list.find((e) => e.key === k)).filter((e) => e?.sessions.some((x) => x.id === lastOf.id)).map((e) => {
      const a = advice(e, lastOf.id);
      return `- **${e.name}** — ${a.sets} × ${a.reps} @ RIR 2 — **${fmt(a.next)}**${a.next > a.last.top ? " ↑" : a.next < a.last.top ? " ↓" : " ="}`;
    });
    if (!rows.length) return `### Tu próxima sesión: ${pick}\nEs la que más tiempo llevas sin repetir (última: ${dd(lastOf.workout_date)}), pero esa vez no guardaste series con peso, así que no puedo calcular cargas.\n\n**Hoy:** repítela y anota peso, repeticiones y RIR de cada serie; la próxima vez te digo cuánto poner.${nudge()}`;
    return `### Tu próxima sesión: ${pick}\nEs la que más tiempo llevas sin repetir (última: ${dd(lastOf.workout_date)}).\n${rows.join("\n")}\n\n↑ subes · = repites buscando una rep más · ↓ bajas para recuperar técnica.\n\n**Hoy:** ${rows.length} ejercicios, unos ${Math.round(rows.length * 13 + 10)} minutos. Calienta con 2–3 series de aproximación en el primero.${nudge()}`;
  }

  // Consistency.
  if (has("constancia", "semana", "frecuen", "dias", "habito", "consisten", "cuanto entreno", "revisa")) {
    const weeks = [0, 1, 2, 3].map((k) => data.workouts.filter((w) => { const d = daysBetween(w.workout_date, today); return d >= 7 * k && d < 7 * (k + 1); }).length);
    const total = weeks.reduce((s, x) => s + x, 0);
    const target = goal ? goal * 4 : null;
    const pct = target ? Math.round((total / target) * 100) : null;
    const worst = weeks.indexOf(Math.min(...weeks));
    return `### Tu constancia (últimas 4 semanas)\n- **${total} sesiones**${target ? ` de ${target} que te propusiste (${pct} %)` : ""}.\n- Por semana, de la más reciente a la más antigua: ${weeks.join(" · ")}.\n- Última sesión: ${dd(lastDate)}${since !== null ? ` (hace ${since} ${since === 1 ? "día" : "días"})` : ""}.\n\n${pct === null ? "Pon tu meta de días por semana en tu perfil y te digo cómo vas." : pct >= 90 ? "Vas excelente: así es como se progresa." : pct >= 70 ? `Vas bien, pero la semana ${worst + 1} (${weeks[worst]} sesiones) bajó el promedio.` : "Estás por debajo de tu meta: mejor 3 días fijos que 5 que no se cumplen."}\n\n**Hoy:** ${since !== null && since >= 3 ? "entrena hoy; tu próxima sesión ya está lista, pídeme «arma mi sesión»." : `agenda tus próximos ${goal || 3} días en la agenda de la app.`}${riskText()}${nudge()}`;
  }

  // Overview.
  const top = list.slice(0, 3).map((e) => { const a = advice(e); return `- ${e.name}: mejor serie ${fmt(e.sessions[0].top)}; próximo ${fmt(a.next)}.`; });
  return `${name}esto es lo que veo en tus datos:\n\n### Resumen\n- ${last28.length} sesiones en 4 semanas${goal ? ` (meta: ${goal * 4})` : ""}; última el ${dd(lastDate)}.\n${top.join("\n")}${riskText()}\n\nPuedo armarte la próxima sesión con pesos, decirte cuánto cargar en un ejercicio, revisar si te estancaste, explicarte la técnica o el calentamiento de un ejercicio, revisar tu constancia o darte lo que predicen tus modelos de machine learning.\n\n**Hoy:** pídeme «arma mi próxima sesión».${nudge()}`;
}

// Both bots (the member's Coach and SETTA's Advisor) share the model, the settings and the daily cap.
const AI_REQUEST = { model: COACH_MODEL, max_tokens: 4000, output_config: { effort: "low" }, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" };

function aiClient(env) {
  return new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, baseURL: env.ANTHROPIC_BASE_URL || undefined, maxRetries: 1, timeout: 60_000 });
}

async function aiUsageToday(env, userId) {
  const day = new Date().toISOString().slice(0, 10);
  const usage = await env.SETTA_DB.prepare("SELECT messages FROM coach_usage WHERE user_id = ? AND day = ?").bind(userId, day).first();
  return { day, used: usage?.messages ?? 0 };
}

async function recordAiUsage(env, userId, day, usage) {
  await env.SETTA_DB.prepare(
    `INSERT INTO coach_usage (user_id, day, messages, input_tokens, output_tokens) VALUES (?1, ?2, 1, ?3, ?4)
     ON CONFLICT(user_id, day) DO UPDATE SET messages = messages + 1,
       input_tokens = input_tokens + excluded.input_tokens, output_tokens = output_tokens + excluded.output_tokens`,
  ).bind(userId, day, (usage?.input_tokens ?? 0) + (usage?.cache_read_input_tokens ?? 0) + (usage?.cache_creation_input_tokens ?? 0), usage?.output_tokens ?? 0).run();
}

function aiErrorText(error, who) {
  if (error instanceof Anthropic.RateLimitError) return `${who} está muy ocupado. Prueba en un minuto.`;
  console.error(`${who} error`, error?.status || error?.name);
  return `${who} no pudo responder ahora. Prueba de nuevo.`;
}

// One answer of a bot. `build(stage)` gathers the data and returns the system blocks and the messages; it reports
// each step through `stage` so the app can say what is happening while it waits. With `stream`, the answer goes
// to the app as it is written, one JSON per line: {"stage"} while the data is gathered, {"t"} for each piece of
// text, then {"done", "remaining"}; {"replace"} swaps the text (a refusal) and {"error"} ends it.
async function aiAnswer(env, userId, build, { stream, who, refusal, empty }) {
  const { day, used } = await aiUsageToday(env, userId);
  if (used >= COACH_DAILY_MESSAGES) return json({ error: `Llegaste a las ${COACH_DAILY_MESSAGES} preguntas de hoy. Mañana puedes seguir.` }, 429);
  const remaining = COACH_DAILY_MESSAGES - used - 1;
  const cut = "\n\n(La respuesta se cortó; pídeme que siga.)";
  if (!stream) {
    const { system, messages } = await build(() => {});
    let response;
    try {
      response = await aiClient(env).beta.messages.create({ ...AI_REQUEST, system, messages });
    } catch (error) {
      return json({ error: aiErrorText(error, who) }, error instanceof Anthropic.RateLimitError ? 503 : 502);
    }
    await recordAiUsage(env, userId, day, response.usage);
    if (response.stop_reason === "refusal") return json({ reply: refusal, remaining });
    const reply = response.content.filter((block) => block.type === "text").map((block) => block.text).join("\n").trim();
    return json({ reply: (reply || empty) + (response.stop_reason === "max_tokens" ? cut : ""), remaining });
  }
  const encoder = new TextEncoder();
  const body = new ReadableStream({
    async start(controller) {
      const send = (data) => controller.enqueue(encoder.encode(`${JSON.stringify(data)}\n`));
      try {
        const { system, messages } = await build((stage) => send({ stage }));
        send({ stage: "thinking" });
        const answer = aiClient(env).beta.messages.stream({ ...AI_REQUEST, system, messages });
        let wrote = false;
        for await (const event of answer) {
          if (event.type === "content_block_delta" && event.delta?.type === "text_delta" && event.delta.text) {
            wrote = true;
            send({ t: event.delta.text });
          }
        }
        const final = await answer.finalMessage();
        await recordAiUsage(env, userId, day, final.usage);
        if (final.stop_reason === "refusal") send({ replace: refusal });
        else if (!wrote) send({ replace: empty });
        else if (final.stop_reason === "max_tokens") send({ t: cut });
        send({ done: true, remaining });
      } catch (error) {
        send({ error: aiErrorText(error, who) });
      }
      controller.close();
    },
  });
  return new Response(body, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
}

async function coachChat(request, env, user) {
  const body = await readJson(request);
  const parsed = coachMessages(body);
  if (parsed.error) return json({ error: parsed.error }, 400);
  // Without an API key the free engine answers from the member's data.
  if (!coachConfigured(env)) {
    const data = await coachData(env, user.id);
    data.ml = await memberSignals(env, user.id).catch(() => null);
    return json({ reply: coachRules(data, parsed.messages.at(-1).content, gymCalendar().today), remaining: null, mode: "rules" });
  }
  return aiAnswer(env, user.id, async (stage) => {
    const context = await coachContext(env, user.id, stage);
    // The fixed instructions first, so they are cached; the member's data after.
    return {
      system: [
        { type: "text", text: COACH_SYSTEM, cache_control: { type: "ephemeral" } },
        { type: "text", text: `Fecha de hoy: ${gymCalendar().today}.\n\n${context}` },
      ],
      messages: parsed.messages,
    };
  }, {
    stream: body.stream === true, who: "El Coach",
    refusal: "No puedo ayudarte con eso. Pregúntame sobre técnica, progresión o tu rutina.",
    empty: "No tengo una respuesta para eso. ¿Puedes contarme un poco más?",
  });
}

// What the Coach sheet shows before any question: the member's own machine learning, in numbers and points.
async function coachInsights(env, user) {
  const data = await coachData(env, user.id);
  const ml = await memberSignals(env, user.id).catch(() => null);
  const today = gymCalendar().today;
  const reading = riskReading(ml);
  const progress = exerciseHistory(data).map((e) => {
    const r = exerciseProgress(e, today);
    return r && { name: e.name, model: r.model, modelName: r.modelName, perWeek: r.perWeek, in4: r.in4, mae: r.mae, n: r.n, points: r.points, compared: r.compared };
  }).filter(Boolean).slice(0, 3);
  const lastDate = data.workouts[0]?.workout_date || null;
  const days = (d) => Math.round((Date.parse(today) - Date.parse(d)) / 86400000);
  return json({
    today,
    risk: ml ? { trained: ml.trained, month: ml.month, kind: ml.kind, auc: ml.auc, probability: ml.trained ? ml.probability : null, baseRate: ml.baseRate,
      level: reading?.level ?? (ml.trained ? null : "alto"), shown: reading?.shown ?? null, base: reading?.base ?? riskPercent(ml.baseRate), risky: reading?.risky ?? true,
      reasons: reading?.reasons ?? [`no registraste sesiones en ${monthLabelEs(ml.month)}`] } : null,
    progress,
    consistency: { sessions28: data.workouts.filter((w) => days(w.workout_date) < 28).length, goal: data.profile?.days_per_week ?? null, lastDate, since: lastDate ? days(lastDate) : null },
  });
}

// SETTA administration: SETTA's own business, for the people in the
// SETTA_ADMIN_EMAILS secret (comma separated). They see every gym that uses
// SETTA, what each one pays SETTA, SETTA's costs and SETTA's scorecard; of a
// gym's members they only ever get counts, never names or sessions.
// Price approved for year 1: a one-time implementation license by the number
// of users the gym declares (US$ 800 is the base, up to 6,000 users) and a flat
// monthly maintenance fee of US$ 300 (private repo and full brand per gym).
const SETTA_FEE = 300;
const SETTA_TIERS = [
  { upTo: 6000, license: 800, fee: SETTA_FEE },
  { upTo: 9000, license: 1150, fee: SETTA_FEE },
  { upTo: Infinity, license: 1500, fee: SETTA_FEE },
];
const CONTRACT_STATUSES = ["piloto", "activo", "cancelado"];
const SETTA_COST_CATEGORIES = ["nomina", "ventas", "infraestructura", "herramientas", "marketing", "otros"];
// CAC: what winning a gym costs, from the last three complete months.
const CAC_MONTHS = 3;
// SETTA's Balanced Scorecard (Kaplan & Norton): the strategy in one sentence,
// the strategic objectives of each perspective with the objectives they drive
// (the strategy map, read from bottom to top) and, per objective, its
// indicators. Each indicator is a result (lag) or a driver (lead), has a fixed
// target with its basis and the initiative the owner of SETTA starts when it is
// below target. Everything is measured from SETTA's own database.
const SETTA_STRATEGY = "Ser la app de entrenamiento con marca propia de los gimnasios independientes del Ecuador: ganar gimnasios con pilotos que prueban uso real, retenerlos porque sus socios entrenan con SETTA y crecer con un costo de servir bajo.";
const SETTA_OBJECTIVES = [
  { id: "F1", perspective: "Financiera", name: "Crecer los ingresos de forma rentable", drives: [] },
  { id: "C1", perspective: "Cliente", name: "Ganar gimnasios en el mercado objetivo", drives: ["F1"] },
  { id: "C2", perspective: "Cliente", name: "Retener a los gimnasios clientes", drives: ["F1"] },
  { id: "P1", perspective: "Procesos internos", name: "Convertir pilotos en clientes", drives: ["C1"] },
  { id: "P2", perspective: "Procesos internos", name: "Vender con un costo de adquisición bajo", drives: ["C1", "F1"] },
  { id: "P3", perspective: "Procesos internos", name: "Mantener sanos a los gimnasios clientes", drives: ["C2"] },
  { id: "A1", perspective: "Aprendizaje y crecimiento", name: "Un producto que crea hábito de entrenamiento", drives: ["P1", "P3"] },
  { id: "A2", perspective: "Aprendizaje y crecimiento", name: "Una plataforma escalable y con IA", drives: ["P3", "F1"] },
];
const SETTA_TARGETS = {
  yearRevenue: { objective: "F1", kind: "Resultado", target: null, better: "higher",
    basis: "Margen operativo de 20 %: los ingresos de 12 meses deben ser al menos 1,25 veces los costos de esos 12 meses, sueldo del fundador incluido (la meta en dólares cambia con los costos).",
    decision: "Cobrar lo pendiente y no sumar costos fijos; fijar como meta comercial del trimestre los gimnasios que faltan: (meta − ingresos) ÷ (licencia + 3 fees)." },
  mrrGrowth: { objective: "F1", kind: "Resultado", target: 0.1, better: "higher",
    basis: "Referencia de SaaS en etapa temprana: el MRR crece 10 % o más al mes (unas 3 veces al año).",
    decision: "Subir la meta de pilotos del mes siguiente y pedir a cada gimnasio cliente un referido; mover el presupuesto de marketing al canal que trajo los últimos clientes." },
  grossMargin: { objective: "F1", kind: "Resultado", target: 0.75, better: "higher",
    basis: "Margen bruto sano de un SaaS: 75 % a 80 % (referencia ejecutiva de SaaS B2B; ver fuentes).",
    decision: "Renegociar o cambiar de plan las herramientas (Cloudflare, Claude, GitHub, Figma) y bajar el tope diario del Coach con IA." },
  newGyms: { objective: "C1", kind: "Resultado", target: 3, better: "higher",
    basis: "Plan comercial de SETTA: un gimnasio nuevo pagando por mes, medido por trimestre.",
    decision: "Agendar demos en persona con los gimnasios del mercado objetivo que no han probado SETTA y abrir pilotos con fecha de cierre." },
  marketShare: { objective: "C1", kind: "Resultado", target: 0.08, better: "higher",
    basis: "Cuota de mercado (medida central del cliente en Kaplan y Norton). Plan del año 1: un gimnasio nuevo al mes, unos 12 de los 150 gimnasios objetivo de Quito (8 %).",
    decision: "Si el mercado objetivo es mayor que la capacidad de venta, priorizar una ciudad (Quito) antes de abrir otra." },
  nrr: { objective: "C2", kind: "Resultado", target: 0.9, better: "higher",
    basis: "Retención de clientes (medida central del cliente en Kaplan y Norton). SaaS Capital 2025: mediana de SaaS B2B privado, NRR 101 % y retención bruta 91 %; en pymes la mediana del NRR ronda 95 %. Con fee fijo NRR = retención bruta: la meta es 90 %.",
    decision: "Reunión de renovación con cada gimnasio que canceló o está en riesgo; ofrecer capacitación a sus entrenadores antes de dar descuentos." },
  conversion: { objective: "P1", kind: "Impulsor", target: 0.35, better: "higher",
    basis: "Pilotos B2B con venta asistida: 30 % a 50 % pasa a pagar (las pruebas gratis sin tarjeta, 8 % a 18 %). Meta: 35 %.",
    decision: "Dar a cada piloto una meta de uso medible y una reunión de cierre con el dueño; no abrir pilotos sin esa fecha." },
  cacPayback: { objective: "P2", kind: "Impulsor", target: 12, better: "lower",
    basis: "Bessemer: menos de 12 meses para SaaS que vende a pymes; la mediana del SaaS B2B ronda 15 a 20 meses.",
    decision: "Cortar las campañas que no trajeron pilotos y vender por referidos y demos en persona, que cuestan menos." },
  healthyGyms: { objective: "P3", kind: "Impulsor", target: 0.8, better: "higher",
    basis: "Estándar de SETTA: 8 de cada 10 gimnasios clientes con uso estable y entrenadores activos; un gimnasio que pierde uso es el que no renueva.",
    decision: "Visitar este mes los gimnasios en riesgo (aparecen en la nota): revisar con el dueño por qué cae el uso y capacitar a sus entrenadores." },
  habit: { objective: "A1", kind: "Impulsor", target: 0.5, better: "higher",
    basis: "Hoja de ruta de SETTA: la mitad de los socios activos registra 2 o más sesiones por semana.",
    decision: "Priorizar en el producto recordatorios, retos semanales y que el Coach con IA sugiera la próxima sesión." },
  coachUse: { objective: "A2", kind: "Impulsor", target: 0.15, better: "higher",
    basis: "Meta de lanzamiento propuesta por SETTA para el primer trimestre del Coach con IA; se revisa con el primer dato real.",
    decision: "Mostrar el Coach en la pantalla de inicio y en la sesión; si el uso es alto pero no mejora el hábito, revisar sus respuestas." },
  servingCost: { objective: "A2", kind: "Impulsor", target: 45, better: "lower",
    basis: "Servir a un gimnasio debe costar como mucho 15 % del fee de US$ 300 (margen de 85 % por cliente).",
    decision: "Pasar el Coach a un modelo más barato o bajar su tope, y revisar planes de herramientas por cantidad de gimnasios." },
};

function isSettaAdmin(env, user) {
  const emails = String(env.SETTA_ADMIN_EMAILS || "").split(",").map((email) => email.trim().toLowerCase()).filter(Boolean);
  return Boolean(user?.email) && emails.includes(String(user.email).toLowerCase());
}

function settaTier(users) {
  return SETTA_TIERS.find((tier) => users <= tier.upTo);
}

async function handleAdmin(request, env, url, user) {
  const method = request.method;
  const path = url.pathname.slice("/api/admin".length);
  if (path === "/overview" && method === "GET") return adminOverview(env);
  if (path === "/forecast" && method === "GET") return adminForecast(env);
  if (path === "/churn" && method === "GET") return json(await settaChurn(env));
  if (path === "/advisor" && method === "POST") return adminAdvisor(request, env, user);
  if (path === "/market" && method === "PUT") return saveSettaMarket(request, env, user.id);
  if (path === "/gyms" && method === "GET") return adminGyms(env);
  const gym = path.match(/^\/gyms\/(\d+)(\/contract)?$/);
  if (gym && !gym[2] && method === "GET") return adminGym(env, Number(gym[1]));
  if (gym && gym[2] && method === "PUT") return saveContract(request, env, user.id, Number(gym[1]));
  if (path === "/charges" && method === "GET") return listCharges(env, url.searchParams.get("status"));
  if (path === "/charges/generate" && method === "POST") return generateCharges(request, env, user.id);
  const charge = path.match(/^\/charges\/(\d+)$/);
  if (charge && method === "PATCH") return updateCharge(request, env, Number(charge[1]));
  if (charge && method === "DELETE") return deleteCharge(env, Number(charge[1]));
  if (path === "/costs" && method === "PUT") return saveSettaCosts(request, env, user.id);
  return null;
}

function validateContract(body) {
  const contract = {
    status: String(body.status || ""),
    declaredUsers: Number(body.declaredUsers),
    city: String(body.city ?? "").replace(/\s+/g, " ").trim(),
    pilotStart: body.pilotStart ? String(body.pilotStart) : null,
    startDate: body.startDate ? String(body.startDate) : null,
    endDate: body.endDate ? String(body.endDate) : null,
  };
  const tier = integerIn(contract.declaredUsers, 1, 1_000_000) ? settaTier(contract.declaredUsers) : null;
  contract.licenseCents = body.license === undefined || body.license === "" ? (tier ? tier.license * 100 : NaN) : parseMoneyCents(body.license);
  contract.feeCents = body.fee === undefined || body.fee === "" ? (tier ? tier.fee * 100 : NaN) : parseMoneyCents(body.fee);
  if (!CONTRACT_STATUSES.includes(contract.status)) contract.error = "El estado debe ser piloto, activo o cancelado.";
  else if (!tier) contract.error = "Los usuarios declarados deben ser un número entre 1 y 1000000.";
  else if (contract.city.length > 60) contract.error = "La ciudad admite hasta 60 caracteres.";
  else if ([contract.pilotStart, contract.startDate, contract.endDate].some((date) => date !== null && !isCalendarDate(date))) contract.error = "Las fechas deben ser AAAA-MM-DD.";
  else if (!integerIn(contract.licenseCents, 0, 100_000_000) || !integerIn(contract.feeCents, 0, 10_000_000)) contract.error = "Licencia o fee inválidos.";
  else if (contract.status === "piloto" && !contract.pilotStart) contract.error = "Un piloto necesita su fecha de inicio.";
  else if (contract.status !== "piloto" && !contract.startDate) contract.error = "Falta la fecha desde la que el gimnasio paga.";
  else if (contract.status === "cancelado" && !contract.endDate) contract.error = "Falta la fecha de cancelación.";
  else if (contract.endDate && contract.startDate && contract.endDate < contract.startDate) contract.error = "La cancelación no puede ser antes del inicio.";
  return contract;
}

// Saving an active contract also bills its license once, in its start month.
async function saveContract(request, env, adminId, gymId) {
  const gym = await env.SETTA_DB.prepare("SELECT id FROM gyms WHERE id = ?").bind(gymId).first();
  if (!gym) return json({ error: "Gimnasio no encontrado." }, 404);
  const contract = validateContract(await readJson(request));
  if (contract.error) return json({ error: contract.error }, 400);
  const statements = [env.SETTA_DB.prepare(
    `INSERT INTO setta_contracts (gym_id, status, declared_users, license_cents, monthly_fee_cents, city, pilot_start, start_date, end_date, updated_by_user_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(gym_id) DO UPDATE SET status = excluded.status, declared_users = excluded.declared_users,
       license_cents = excluded.license_cents, monthly_fee_cents = excluded.monthly_fee_cents, city = excluded.city,
       pilot_start = excluded.pilot_start, start_date = excluded.start_date, end_date = excluded.end_date,
       updated_by_user_id = excluded.updated_by_user_id, updated_at = CURRENT_TIMESTAMP`,
  ).bind(gymId, contract.status, contract.declaredUsers, contract.licenseCents, contract.feeCents, contract.city,
    contract.pilotStart, contract.startDate, contract.endDate, adminId)];
  if (contract.startDate && contract.licenseCents > 0) {
    statements.push(env.SETTA_DB.prepare(
      `INSERT INTO setta_charges (gym_id, concept, period, amount_cents, created_by_user_id) VALUES (?, 'licencia', ?, ?, ?)
       ON CONFLICT(gym_id, concept, period) DO NOTHING`,
    ).bind(gymId, contract.startDate.slice(0, 7), contract.licenseCents, adminId));
  }
  await env.SETTA_DB.batch(statements);
  return adminGym(env, gymId);
}

// The month's maintenance fee for every gym paying that month, once.
async function generateCharges(request, env, adminId) {
  const body = await readJson(request);
  const month = String(body.month || "");
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return json({ error: "El mes debe ser AAAA-MM." }, 400);
  const result = await env.SETTA_DB.prepare(
    `INSERT INTO setta_charges (gym_id, concept, period, amount_cents, created_by_user_id)
     SELECT gym_id, 'fee', ?1, monthly_fee_cents, ?4 FROM setta_contracts
     WHERE monthly_fee_cents > 0 AND start_date IS NOT NULL AND start_date <= ?3 AND (end_date IS NULL OR end_date >= ?2)
     ON CONFLICT(gym_id, concept, period) DO NOTHING`,
  ).bind(month, `${month}-01`, monthEnd(month), adminId).run();
  return json({ created: result.meta.changes || 0 });
}

async function listCharges(env, status) {
  const filter = ["pagado", "pendiente"].includes(status) ? status : null;
  const rows = await env.SETTA_DB.prepare(
    `SELECT s.id, s.gym_id, g.name AS gym_name, s.concept, s.period, s.amount_cents, s.status, s.paid_on
     FROM setta_charges s JOIN gyms g ON g.id = s.gym_id
     WHERE ?1 IS NULL OR s.status = ?1 ORDER BY s.period DESC, g.name COLLATE NOCASE LIMIT 500`,
  ).bind(filter).all();
  return json({ charges: rows.results.map((row) => ({
    id: row.id, gymId: row.gym_id, gymName: row.gym_name, concept: row.concept, period: row.period,
    amount: row.amount_cents / 100, status: row.status, paidOn: row.paid_on,
  })) });
}

async function updateCharge(request, env, chargeId) {
  const body = await readJson(request);
  const status = String(body.status || "");
  if (!["pagado", "pendiente"].includes(status)) return json({ error: "El estado debe ser pagado o pendiente." }, 400);
  const paidOn = status === "pagado" ? String(body.paidOn || "") : null;
  if (status === "pagado" && !isCalendarDate(paidOn)) return json({ error: "La fecha de pago debe ser AAAA-MM-DD." }, 400);
  const result = await env.SETTA_DB.prepare("UPDATE setta_charges SET status = ?, paid_on = ? WHERE id = ?").bind(status, paidOn, chargeId).run();
  if (!result.meta.changes) return json({ error: "Cobro no encontrado." }, 404);
  return json({ ok: true });
}

async function deleteCharge(env, chargeId) {
  const result = await env.SETTA_DB.prepare("DELETE FROM setta_charges WHERE id = ?").bind(chargeId).run();
  if (!result.meta.changes) return json({ error: "Cobro no encontrado." }, 404);
  return json({ ok: true });
}

async function saveSettaCosts(request, env, adminId) {
  const body = await readJson(request);
  const month = String(body.month || "");
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return json({ error: "El mes debe ser AAAA-MM." }, 400);
  const entries = body.items && typeof body.items === "object" ? Object.entries(body.items) : [];
  if (!entries.length) return json({ error: "Escribe al menos un costo." }, 400);
  const statements = [];
  for (const [category, value] of entries) {
    if (!SETTA_COST_CATEGORIES.includes(category)) return json({ error: "Categoría de costo inválida." }, 400);
    if (value === null || String(value).trim() === "") {
      statements.push(env.SETTA_DB.prepare("DELETE FROM setta_costs WHERE month = ? AND category = ?").bind(month, category));
      continue;
    }
    const cents = parseMoneyCents(value);
    if (!integerIn(cents, 0, 1_000_000_000)) return json({ error: "Cada costo debe ser un monto entre 0 y 10000000, con punto o coma para los centavos." }, 400);
    statements.push(env.SETTA_DB.prepare(
      `INSERT INTO setta_costs (month, category, amount_cents, updated_by_user_id) VALUES (?, ?, ?, ?)
       ON CONFLICT(month, category) DO UPDATE SET amount_cents = excluded.amount_cents,
         updated_by_user_id = excluded.updated_by_user_id, updated_at = CURRENT_TIMESTAMP`,
    ).bind(month, category, cents, adminId));
  }
  await env.SETTA_DB.batch(statements);
  return json({ ok: true });
}

// Members of every gym, by month: who trained, with 8+ sessions, who joined
// and who of them trained in their first week. Counts only.
async function gymUsageByMonth(env, from, today, gymId = null) {
  const scope = gymId === null ? "" : "AND gm.gym_id = ?3";
  const bind = (statement) => (gymId === null ? statement.bind(from, today) : statement.bind(from, today, gymId));
  const [activity, joins] = await Promise.all([
    bind(env.SETTA_DB.prepare(
      `SELECT gym_id, ym, COUNT(*) AS active, SUM(n >= 8) AS habit FROM (
         SELECT gm.gym_id, w.user_id, substr(w.workout_date, 1, 7) AS ym, COUNT(*) AS n
         FROM gym_members gm JOIN workouts w ON w.user_id = gm.user_id
         WHERE gm.role = 'member' AND w.workout_date BETWEEN ?1 AND ?2 ${scope}
           AND w.workout_date >= substr(gm.joined_at, 1, 10)
           AND (gm.status = 'active' OR w.workout_date <= substr(gm.updated_at, 1, 10))
         GROUP BY gm.gym_id, w.user_id, ym)
       GROUP BY gym_id, ym`,
    )).all(),
    bind(env.SETTA_DB.prepare(
      `SELECT gm.gym_id, substr(gm.joined_at, 1, 7) AS ym, COUNT(*) AS joined,
         SUM(EXISTS (SELECT 1 FROM workouts w WHERE w.user_id = gm.user_id
           AND w.workout_date BETWEEN substr(gm.joined_at, 1, 10) AND date(gm.joined_at, '+7 days'))) AS activated
       FROM gym_members gm WHERE gm.role = 'member' AND gm.joined_at >= ?1 AND gm.joined_at <= ?2 || ' 23:59:59' ${scope}
       GROUP BY gm.gym_id, ym`,
    )).all(),
  ]);
  return { activity: activity.results, joins: joins.results };
}

function serializeContract(row) {
  if (!row) return null;
  return {
    status: row.status, declaredUsers: row.declared_users, license: row.license_cents / 100, fee: row.monthly_fee_cents / 100,
    city: row.city, pilotStart: row.pilot_start, startDate: row.start_date, endDate: row.end_date,
  };
}

// Paying in a month: started on or before its last day and not cancelled before its first.
function payingIn(contract, month) {
  return Boolean(contract.start_date) && contract.start_date <= monthEnd(month) && (!contract.end_date || contract.end_date >= `${month}-01`);
}

function pilotIn(contract, month) {
  return Boolean(contract.pilot_start) && contract.pilot_start <= monthEnd(month)
    && (!contract.start_date || contract.start_date > monthEnd(month))
    && !(contract.status === "cancelado" && !contract.start_date && contract.end_date && contract.end_date < `${month}-01`);
}

// Still in pilot on the month's last day: neither paying nor cancelled yet. The count of pilots and the funnel use this.
function pilotAtEnd(contract, month) {
  const last = monthEnd(month);
  return Boolean(contract.pilot_start) && contract.pilot_start <= last
    && (!contract.start_date || contract.start_date > last) && (!contract.end_date || contract.end_date > last);
}

// SETTA month by month over the given months. Without usage it skips the members' activity, which the forecast does not need.
async function settaSeries(env, months, { usage: withUsage = true } = {}) {
  const { today } = gymCalendar();
  const current = today.slice(0, 7);
  const from = `${monthShift(months[0], -1)}-01`;
  const db = env.SETTA_DB;
  const [contracts, charges, costs, usage, coachMonths] = await Promise.all([
    db.prepare("SELECT * FROM setta_contracts").all(),
    db.prepare(
      `SELECT period, SUM(amount_cents) AS billed, SUM(CASE WHEN status = 'pagado' THEN amount_cents ELSE 0 END) AS paid,
         SUM(CASE WHEN concept = 'licencia' AND status = 'pagado' THEN amount_cents ELSE 0 END) AS licenses
       FROM setta_charges WHERE period >= ? GROUP BY period`,
    ).bind(months[0]).all(),
    db.prepare("SELECT month, category, amount_cents FROM setta_costs WHERE month >= ?").bind(months[0]).all(),
    withUsage ? gymUsageByMonth(env, from, today) : { activity: [], joins: [] },
    withUsage ? db.prepare(
      `SELECT DISTINCT r.gym_id, substr(a.assigned_at, 1, 7) AS ym FROM gym_routine_assignments a
       JOIN gym_routines r ON r.id = a.routine_id WHERE a.assigned_at >= ?`,
    ).bind(from).all() : { results: [] },
  ]);
  const list = contracts.results;
  const byPeriod = new Map(charges.results.map((row) => [row.period, row]));
  const costRows = costs.results.map((row) => ({ month: row.month, category: row.category, amount: row.amount_cents / 100 }));
  const costTotal = new Map();
  for (const row of costRows) costTotal.set(row.month, (costTotal.get(row.month) || 0) + row.amount);
  const clientIds = (month) => new Set(list.filter((c) => payingIn(c, month) || pilotIn(c, month)).map((c) => c.gym_id));
  const share = (part, whole) => (whole ? part / whole : null);

  const series = months.map((month) => {
    const paying = list.filter((c) => payingIn(c, month));
    const previousPaying = list.filter((c) => payingIn(c, monthShift(month, -1)));
    const lost = previousPaying.filter((c) => c.end_date && c.end_date.slice(0, 7) === month).length;
    const clients = clientIds(month);
    const act = usage.activity.filter((row) => row.ym === month && clients.has(row.gym_id));
    const joined = usage.joins.filter((row) => row.ym === month && clients.has(row.gym_id));
    const declared = list.filter((c) => clients.has(c.gym_id)).reduce((sum, c) => sum + c.declared_users, 0);
    const activeUsers = act.reduce((sum, row) => sum + row.active, 0);
    const charge = byPeriod.get(month);
    const mrr = paying.reduce((sum, c) => sum + c.monthly_fee_cents, 0) / 100;
    const costsOfMonth = costTotal.has(month) ? costTotal.get(month) : null;
    const coachGyms = coachMonths.results.filter((row) => row.ym === month && clients.has(row.gym_id)).length;
    return {
      month,
      complete: month < current,
      payingGyms: paying.length,
      pilotGyms: list.filter((c) => pilotAtEnd(c, month)).length,
      newPaying: paying.filter((c) => c.start_date.slice(0, 7) === month).length,
      lostGyms: lost,
      churn: month < current && previousPaying.length ? lost / previousPaying.length : null,
      mrr,
      billed: charge ? charge.billed / 100 : 0,
      revenue: charge ? charge.paid / 100 : 0,
      licenses: charge ? charge.licenses / 100 : 0,
      collection: charge?.billed ? charge.paid / charge.billed : null,
      costs: costsOfMonth,
      coverage: costsOfMonth ? mrr / costsOfMonth : null,
      result: costsOfMonth === null ? null : (charge ? charge.paid / 100 : 0) - costsOfMonth,
      declaredUsers: declared,
      activeUsers,
      adoption: share(activeUsers, declared),
      habit: share(act.reduce((sum, row) => sum + row.habit, 0), activeUsers),
      activation: month < current || monthEnd(month) <= today ? share(joined.reduce((s, r) => s + r.activated, 0), joined.reduce((s, r) => s + r.joined, 0)) : null,
      coachShare: share(coachGyms, clients.size),
    };
  });
  return { today, current, list, costRows, series };
}

async function adminOverview(env) {
  const current = gymCalendar().today.slice(0, 7);
  const months = Array.from({ length: FINANCE_MONTHS }, (_, i) => monthShift(current, i - FINANCE_MONTHS + 1));
  const { today, list, costRows, series } = await settaSeries(env, months);
  const share = (part, whole) => (whole ? part / whole : null);
  const reference = monthShift(current, -1);
  const ref = series.find((row) => row.month === reference);
  // CAC payback over the last complete months: sales and marketing spent ÷ gyms that started paying, in months of their fee.
  const cacMonths = Array.from({ length: CAC_MONTHS }, (_, i) => monthShift(reference, -i));
  const window = list.filter((c) => c.start_date && cacMonths.includes(c.start_date.slice(0, 7)));
  const salesCost = costRows.filter((row) => cacMonths.includes(row.month) && (row.category === "ventas" || row.category === "marketing"))
    .reduce((sum, row) => sum + row.amount, 0);
  const cac = window.length ? salesCost / window.length : null;
  const newFee = window.length ? window.reduce((sum, c) => sum + c.monthly_fee_cents, 0) / 100 / window.length : null;
  const payback = cac !== null && newFee ? cac / newFee : null;
  // Pilots that already ended one way or the other: they started paying, or were cancelled before paying.
  const decided = list.filter((c) => c.pilot_start && (c.start_date || c.status === "cancelado"));
  const converted = decided.filter((c) => c.start_date).length;
  const kpi = (id, name, value, unit, note, extra = {}) => {
    const rule = SETTA_TARGETS[id];
    const objective = SETTA_OBJECTIVES.find((o) => o.id === rule.objective);
    const target = extra.target ?? rule.target;
    const met = value === null || target === null ? null : rule.better === "higher" ? value >= target : value <= target;
    return { id, perspective: objective.perspective, objective: objective.id, kind: rule.kind, name, value, unit, better: rule.better, basis: rule.basis, decision: rule.decision, note, ...extra, target, met };
  };
  const usd = (value) => `US$ ${Math.round(value).toLocaleString("en-US")}`;
  const year = await settaYear(env, reference);
  // MRR growth: compound monthly rate over the last 6 complete months (from the first month with MRR).
  const growthRows = series.filter((row) => row.complete).slice(-7);
  const firstPaid = growthRows.findIndex((row) => row.mrr > 0);
  const span = firstPaid === -1 ? 0 : growthRows.length - 1 - firstPaid;
  const mrrGrowth = span >= 2 ? (growthRows.at(-1).mrr / growthRows[firstPaid].mrr) ** (1 / span) - 1 : null;
  // Net revenue retention over 6 months: today's MRR of the gyms that paid 6 months ago ÷ their MRR then.
  const cohortMonth = monthShift(reference, -6);
  const cohort = list.filter((c) => payingIn(c, cohortMonth));
  const cohortThen = cohort.reduce((sum, c) => sum + c.monthly_fee_cents, 0);
  const cohortNow = cohort.filter((c) => payingIn(c, reference)).reduce((sum, c) => sum + c.monthly_fee_cents, 0);
  const market = await env.SETTA_DB.prepare("SELECT gyms FROM setta_market WHERE scenario = 'base'").first();
  const health = await settaGymHealth(env, list, reference);
  const clients = list.filter((c) => payingIn(c, reference) || pilotIn(c, reference)).length;
  const serving = costRows.filter((row) => row.month === reference && (row.category === "infraestructura" || row.category === "herramientas"))
    .reduce((sum, row) => sum + row.amount, 0);
  const servingKnown = costRows.some((row) => row.month === reference);
  const coach = await settaCoachUse(env, reference);
  const kpis = [
    kpi("yearRevenue", "Ingresos de los últimos 12 meses", year.costs ? year.revenue : null, "usd",
      `Cobrado de ${monthLabelEs(year.from)} a ${monthLabelEs(year.to)}: licencias ${usd(year.licenses)} + fees ${usd(year.fees)}. Costos del período: ${usd(year.costs)}; margen operativo ${year.revenue ? Math.round((year.result / year.revenue) * 100) : 0} %.`,
      { year, target: year.costs ? year.costs * 1.25 : null }),
    kpi("mrrGrowth", "Crecimiento mensual del MRR", mrrGrowth, "pct",
      `Tasa compuesta de los últimos ${span || 6} meses completos: de ${usd(firstPaid === -1 ? 0 : growthRows[firstPaid].mrr)} a ${usd(growthRows.at(-1)?.mrr ?? 0)} al mes.`),
    kpi("grossMargin", "Margen bruto de 12 meses", year.revenue ? (year.revenue - year.serving) / year.revenue : null, "pct",
      `(Ingresos − costo de servir) ÷ ingresos. Costo de servir = infraestructura + herramientas: ${usd(year.serving)}.`),
    kpi("newGyms", "Gimnasios nuevos pagando (último trimestre)", window.length, "count",
      `Gimnasios que empezaron a pagar en los últimos ${CAC_MONTHS} meses completos.`),
    kpi("marketShare", "Cuota del mercado objetivo", market?.gyms ? clients / market.gyms : null, "pct",
      market?.gyms ? `Gimnasios clientes (pagando o en piloto): ${clients} de ${market.gyms} del mercado objetivo (escenario base de la proyección).` : "Registra el tamaño del mercado en la pestaña Proyección."),
    kpi("nrr", "Retención de ingresos (NRR a 6 meses)", cohortThen ? cohortNow / cohortThen : null, "pct",
      `MRR de hoy de los ${cohort.length} gimnasios que pagaban en ${monthLabelEs(cohortMonth)} ÷ su MRR de entonces.`),
    kpi("conversion", "Conversión de pilotos a clientes", share(converted, decided.length), "pct",
      `Pilotos que pasaron a pagar ÷ pilotos ya terminados: ${converted} de ${decided.length}.`, { month: current }),
    kpi("cacPayback", "Meses para recuperar el costo de conseguir un gimnasio (CAC payback)", payback, "months",
      `CAC = ventas y marketing de los últimos ${CAC_MONTHS} meses ÷ gimnasios que empezaron a pagar en esos meses${cac !== null ? ` = ${usd(cac)}` : ""}; payback = CAC ÷ fee mensual.`,
      { cac, newClients: window.length, months: CAC_MONTHS }),
    kpi("healthyGyms", "Gimnasios clientes sanos", health.share, "pct",
      `Sano: sus socios activos del mes son al menos 90 % del promedio de los 3 meses anteriores y un entrenador asignó rutinas en el mes. ${health.atRisk.length ? `En riesgo: ${health.atRisk.join(", ")}.` : "Ninguno en riesgo."}`,
      { atRisk: health.atRisk }),
    kpi("habit", "Socios con hábito de entrenamiento", ref.habit, "pct", "Socios activos de los gimnasios clientes con 8 o más sesiones registradas en el mes ÷ socios activos."),
    kpi("coachUse", "Socios que usan el Coach con IA", coach.users === null || !ref.activeUsers ? null : coach.users / ref.activeUsers, "pct",
      coach.users === null ? "Sin datos todavía: el Coach con IA se lanza con este despliegue." : `Socios que le hicieron al menos una pregunta en el mes ÷ socios activos (${coach.users} de ${ref.activeUsers}).`),
    kpi("servingCost", "Costo de servir por gimnasio al mes", servingKnown && clients ? serving / clients : null, "usd",
      `(Infraestructura + herramientas del mes) ÷ gimnasios clientes: ${usd(serving)} ÷ ${clients}.`),
  ];
  return json({
    today, referenceMonth: reference, months: series, kpis, strategy: SETTA_STRATEGY, objectives: SETTA_OBJECTIVES, costs: costRows, costCategories: SETTA_COST_CATEGORIES,
    tiers: SETTA_TIERS.map((tier) => ({ upTo: Number.isFinite(tier.upTo) ? tier.upTo : null, license: tier.license, fee: tier.fee })),
    totals: {
      payingGyms: list.filter((c) => payingIn(c, current)).length,
      pilotGyms: list.filter((c) => pilotIn(c, current)).length,
      mrr: list.filter((c) => payingIn(c, current)).reduce((sum, c) => sum + c.monthly_fee_cents, 0) / 100,
      year,
    },
  });
}

const MONTHS_ES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
function monthLabelEs(ym) {
  return `${MONTHS_ES[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`;
}

// The last 12 complete months up to the reference month: what SETTA collected
// (licenses and fees), what it spent and what serving the gyms cost.
// A client gym is healthy in a month when its active members are at least 90 %
// of its average of the 3 months before (or it has active members, if it is new)
// and one of its coaches assigned routines that month.
// ---- Churn with machine learning.
// SETTA loses a gym client when the gym's members stop training with the app, so the model learns member churn
// (a member active in a month who does not train the next month) from the gyms' own history, and the gyms with
// the highest predicted churn are the ones at risk of cancelling SETTA. Trained in the Worker
// on member-months: it needs no outside service. Three models compete (logistic regression, Random Forest and Gradient Boosting) and the one that best predicts months it did not see is used.
// The owner of SETTA only gets counts and rates per gym, never members or sessions.
// RFM of each member-month (recency, frequency and consistency) plus trend, tenure and the coach's routine.
const CHURN_FEATURES = [
  { id: "recency", label: "Días desde su última sesión al cerrar el mes" },
  { id: "sessions", label: "Sesiones en el mes" },
  { id: "weeks", label: "Semanas del mes en que entrenó" },
  { id: "previous", label: "Sesiones el mes anterior" },
  { id: "trend", label: "Cambio frente al mes anterior" },
  { id: "tenure", label: "Meses como socio" },
  { id: "newcomer", label: "Primer mes en el gimnasio" },
  { id: "routine", label: "Tiene rutina del entrenador" },
];
// The variables of one member in one month, from the months they trained (count), the detail of each month
// (last session, weeks trained), the month they joined and the month they got a routine. Shared by the gym
// model and by the member's own Coach.
function churnFeatures(member, ym, since, routineYm) {
  const n = member.months.get(ym) || 0;
  const prev = member.months.get(monthShift(ym, -1)) || 0;
  const tenure = since ? Math.max(0, monthsBetween(since, ym)) : 0;
  const routine = routineYm && routineYm <= ym ? 1 : 0;
  const d = member.detail?.get(ym);
  const recency = d ? Math.round((Date.parse(`${monthEnd(ym)}T00:00:00Z`) - Date.parse(`${d.last}T00:00:00Z`)) / 86400000) : 31;
  return [recency, n, d ? d.weeks : 0, prev, Math.max(-1, Math.min(2, (n - prev) / Math.max(1, prev))), Math.min(12, tenure), tenure === 0 ? 1 : 0, routine];
}
// The trained forest stays in memory for 6 hours, so the Coach of each member does not retrain it.
const churnModelCache = { month: null, at: 0, model: null };
const CHURN_MODEL_TTL = 6 * 3600 * 1000;
async function churnModelFor(env) {
  const month = gymCalendar().today.slice(0, 7);
  if (churnModelCache.month !== month || Date.now() - churnModelCache.at > CHURN_MODEL_TTL) await settaChurn(env);
  return churnModelCache.model;
}
// Why a client gym can cancel SETTA: four explicit criteria, each one yes or no, from what the app records.
// Usage and payment are the leading signals of churn in B2B subscriptions; the model adds the members' behavior.
// Risk: high with a late payment or two criteria or more; medium with one; low with none.
const CHURN_CRITERIA = [
  { id: "usage", label: "Uso en caída", rule: "Sus socios activos del último mes están 20 % o más por debajo del promedio de los 3 meses anteriores." },
  { id: "model", label: "Abandono previsto alto", rule: "El modelo de machine learning espera que deje de entrenar 1,5 veces o más la proporción promedio de la cartera." },
  { id: "payment", label: "Pago atrasado", rule: "Tiene una cuota mensual pendiente de un mes ya cerrado." },
  { id: "coaching", label: "Entrenadores inactivos", rule: "Sus entrenadores no asignaron ninguna rutina en los últimos 2 meses." },
];
const CHURN_USAGE_DROP = 0.2;
const CHURN_MODEL_RATIO = 1.5;
// Random Forest: many decision trees, each on a bootstrap sample of member-months and a random subset of the
// variables at each split; the forest's score is the share of trees that vote "leaves". It is the usual model for
// customer churn on behavior data: it handles rare churn (class weights), non-linear effects and interactions
// (few sessions AND long since the last one), and ranks the variables by importance. Splits use 16 quantile bins
// per variable so it trains in the Worker in well under a second.
const FOREST = { trees: 60, depth: 7, minLeaf: 20, bins: 16, seed: 20261211 };

function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function trainForest(rows, labels, options = {}) {
  const { trees, depth, minLeaf, bins, seed } = { ...FOREST, ...options };
  const n = rows.length;
  const k = rows[0].length;
  const rand = seededRandom(seed);
  // Quantile cut points per variable, and every value as its bin.
  const cuts = Array.from({ length: k }, (_, j) => {
    const sorted = rows.map((r) => r[j]).sort((a, b) => a - b);
    const out = [];
    for (let q = 1; q < bins; q += 1) {
      const v = sorted[Math.floor((q * n) / bins)];
      if (out[out.length - 1] !== v) out.push(v);
    }
    return out;
  });
  const binOf = (j, v) => { let b = 0; while (b < cuts[j].length && v > cuts[j][b]) b += 1; return b; };
  const binned = rows.map((r) => r.map((v, j) => binOf(j, v)));
  // Balanced class weights: churn is rare, so each churned member-month weighs more.
  const positives = labels.reduce((s, y) => s + y, 0);
  const wPos = positives ? n / (2 * positives) : 1;
  const wNeg = n - positives ? n / (2 * (n - positives)) : 1;
  const tries = Math.max(1, Math.round(Math.sqrt(k)));
  const importance = Array(k).fill(0);
  const gini = (pos, tot) => (tot ? 2 * (pos / tot) * (1 - pos / tot) : 0);

  const grow = (index, level) => {
    let pos = 0, tot = 0;
    for (const i of index) { const w = labels[i] ? wPos : wNeg; tot += w; if (labels[i]) pos += w; }
    const leaf = { p: tot ? pos / tot : 0 };
    if (level >= depth || index.length < 2 * minLeaf || pos === 0 || pos === tot) return leaf;
    const features = [];
    while (features.length < tries) { const j = Math.floor(rand() * k); if (!features.includes(j)) features.push(j); }
    let best = null;
    for (const j of features) {
      const nb = cuts[j].length + 1;
      const bp = new Float64Array(nb), bt = new Float64Array(nb), bc = new Int32Array(nb);
      for (const i of index) { const b = binned[i][j]; const w = labels[i] ? wPos : wNeg; bt[b] += w; bc[b] += 1; if (labels[i]) bp[b] += w; }
      let lp = 0, lt = 0, lc = 0;
      for (let b = 0; b < nb - 1; b += 1) {
        lp += bp[b]; lt += bt[b]; lc += bc[b];
        if (lc < minLeaf || index.length - lc < minLeaf) continue;
        const gain = gini(pos, tot) - (lt / tot) * gini(lp, lt) - ((tot - lt) / tot) * gini(pos - lp, tot - lt);
        if (!best || gain > best.gain) best = { gain, j, b };
      }
    }
    if (!best || best.gain <= 0) return leaf;
    importance[best.j] += best.gain * index.length;
    const left = [], right = [];
    for (const i of index) (binned[i][best.j] <= best.b ? left : right).push(i);
    return { j: best.j, b: best.b, left: grow(left, level + 1), right: grow(right, level + 1) };
  };

  const forest = [];
  for (let t = 0; t < trees; t += 1) {
    const sample = Array.from({ length: n }, () => Math.floor(rand() * n));
    forest.push(grow(sample, 0));
  }
  const total = importance.reduce((s, v) => s + v, 0) || 1;
  const score = (r) => {
    const b = r.map((v, j) => binOf(j, v));
    let sum = 0;
    for (const tree of forest) { let node = tree; while (node.left) node = b[node.j] <= node.b ? node.left : node.right; sum += node.p; }
    return sum / forest.length;
  };
  return { score, importance: importance.map((v) => v / total) };
}
// Gradient Boosting: shallow trees added one after another, each one correcting what the sum of the previous
// ones still gets wrong (a Newton step on the log-loss). It usually ranks tabular churn data best, and its output
// is already a probability because it does not reweight the classes. Same 16 quantile bins as the forest.
const BOOSTING = { rounds: 200, depth: 2, rate: 0.05, minLeaf: 40, bins: 16, lambda: 1, subsample: 0.8, seed: 20261214 };

function trainBoosting(rows, labels, options = {}) {
  const { rounds, depth, rate, minLeaf, bins, lambda, subsample, seed } = { ...BOOSTING, ...options };
  const n = rows.length;
  const k = rows[0].length;
  const rand = seededRandom(seed);
  const cuts = Array.from({ length: k }, (_, j) => {
    const sorted = rows.map((r) => r[j]).sort((a, b) => a - b);
    const out = [];
    for (let q = 1; q < bins; q += 1) {
      const v = sorted[Math.floor((q * n) / bins)];
      if (out[out.length - 1] !== v) out.push(v);
    }
    return out;
  });
  const binOf = (j, v) => { let b = 0; while (b < cuts[j].length && v > cuts[j][b]) b += 1; return b; };
  const binned = rows.map((r) => r.map((v, j) => binOf(j, v)));
  const base = Math.min(0.999, Math.max(0.001, labels.reduce((s, y) => s + y, 0) / n));
  const f0 = Math.log(base / (1 - base));
  const margin = new Float64Array(n).fill(f0);
  const importance = Array(k).fill(0);
  const trees = [];
  const g = new Float64Array(n);
  const h = new Float64Array(n);
  const grow = (index, level) => {
    let G = 0, H = 0;
    for (const i of index) { G += g[i]; H += h[i]; }
    const leaf = { v: G / (H + lambda) };
    if (level >= depth || index.length < 2 * minLeaf) return leaf;
    const parent = (G * G) / (H + lambda);
    let best = null;
    for (let j = 0; j < k; j += 1) {
      const nb = cuts[j].length + 1;
      const bg = new Float64Array(nb), bh = new Float64Array(nb), bc = new Int32Array(nb);
      for (const i of index) { const b = binned[i][j]; bg[b] += g[i]; bh[b] += h[i]; bc[b] += 1; }
      let lg = 0, lh = 0, lc = 0;
      for (let b = 0; b < nb - 1; b += 1) {
        lg += bg[b]; lh += bh[b]; lc += bc[b];
        if (lc < minLeaf || index.length - lc < minLeaf) continue;
        const gain = (lg * lg) / (lh + lambda) + ((G - lg) ** 2) / (H - lh + lambda) - parent;
        if (!best || gain > best.gain) best = { gain, j, b };
      }
    }
    if (!best || best.gain <= 1e-9) return leaf;
    importance[best.j] += best.gain;
    const left = [], right = [];
    for (const i of index) (binned[i][best.j] <= best.b ? left : right).push(i);
    return { j: best.j, b: best.b, left: grow(left, level + 1), right: grow(right, level + 1) };
  };
  const leafOf = (tree, b) => { let node = tree; while (node.left) node = b[node.j] <= node.b ? node.left : node.right; return node.v; };
  for (let t = 0; t < rounds; t += 1) {
    for (let i = 0; i < n; i += 1) { const p = sigmoid(margin[i]); g[i] = labels[i] - p; h[i] = Math.max(1e-6, p * (1 - p)); }
    const sample = [];
    for (let i = 0; i < n; i += 1) if (rand() < subsample) sample.push(i);
    const tree = grow(sample, 0);
    trees.push(tree);
    for (let i = 0; i < n; i += 1) margin[i] += rate * leafOf(tree, binned[i]);
  }
  const total = importance.reduce((s, v) => s + v, 0) || 1;
  const score = (r) => {
    const b = r.map((v, j) => binOf(j, v));
    let m = f0;
    for (const tree of trees) m += rate * leafOf(tree, b);
    return sigmoid(m);
  };
  return { score, importance: importance.map((v) => v / total) };
}

// The three candidates for the member churn model, from the simplest to the most complex. Each one is trained
// on the months before a test month and scored on that month without seeing it, for the last 3 labeled months
// (rolling-origin validation, the honest way to test a model that will predict the future). The winner is the
// best average AUC; a simpler model wins any tie within 0,005 because it is easier to explain and to trust.
const CHURN_CANDIDATES = [
  { id: "logistic", name: "Regresión logística", short: "una regresión logística", train: (x, y) => { const m = trainLogistic(x, y); return { score: m.predict, importance: logisticImportance(m) }; } },
  { id: "forest", name: "Random Forest", short: `un Random Forest de ${FOREST.trees} árboles`, train: (x, y) => trainForest(x, y) },
  { id: "boosting", name: "Gradient Boosting", short: `un Gradient Boosting de ${BOOSTING.rounds} árboles`, train: (x, y) => trainBoosting(x, y) },
];
const CHURN_FOLDS = 3;
const CHURN_TIE = 0.005;

// Share of the decision of each variable in the logistic regression: the size of its standardized weight.
function logisticImportance(model) {
  const total = model.w.reduce((s, v) => s + Math.abs(v), 0) || 1;
  return model.w.map((v) => Math.abs(v) / total);
}

const CHURN_MODEL_MONTHS = 12;

function sigmoid(z) {
  return 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, z))));
}

// Batch gradient descent with L2 on standardized features; deterministic, so the same data gives the same model.
function trainLogistic(rows, labels, { iterations = 400, rate = 0.3, l2 = 0.001 } = {}) {
  const k = rows[0].length;
  const mean = Array.from({ length: k }, (_, j) => rows.reduce((s, r) => s + r[j], 0) / rows.length);
  const sd = Array.from({ length: k }, (_, j) => Math.sqrt(rows.reduce((s, r) => s + (r[j] - mean[j]) ** 2, 0) / rows.length) || 1);
  const x = rows.map((r) => r.map((v, j) => (v - mean[j]) / sd[j]));
  const w = Array(k).fill(0);
  const base = labels.reduce((s, y) => s + y, 0) / labels.length;
  let b = Math.log(Math.max(1e-6, base) / Math.max(1e-6, 1 - base));
  for (let it = 0; it < iterations; it += 1) {
    const gw = Array(k).fill(0);
    let gb = 0;
    for (let i = 0; i < x.length; i += 1) {
      const err = sigmoid(b + x[i].reduce((s, v, j) => s + v * w[j], 0)) - labels[i];
      gb += err;
      for (let j = 0; j < k; j += 1) gw[j] += err * x[i][j];
    }
    b -= (rate * gb) / x.length;
    for (let j = 0; j < k; j += 1) w[j] -= rate * (gw[j] / x.length + l2 * w[j]);
  }
  return { w, b, mean, sd, predict: (r) => sigmoid(b + r.reduce((s, v, j) => s + ((v - mean[j]) / sd[j]) * w[j], 0)) };
}

// Area under the ROC curve: the chance that a member who left gets a higher score than one who stayed (0,5 = coin toss).
function aucOf(scores, labels) {
  const pos = scores.filter((_, i) => labels[i]);
  const neg = scores.filter((_, i) => !labels[i]);
  if (!pos.length || !neg.length) return null;
  const sorted = scores.map((s, i) => [s, labels[i]]).sort((a, b) => a[0] - b[0]);
  let rank = 0;
  let sumPos = 0;
  for (let i = 0; i < sorted.length;) {
    let j = i;
    while (j < sorted.length && sorted[j][0] === sorted[i][0]) j += 1;
    const avg = (i + j + 1) / 2;
    for (let t = i; t < j; t += 1) if (sorted[t][1]) sumPos += avg;
    rank = j;
    i = j;
  }
  return (sumPos - (pos.length * (pos.length + 1)) / 2) / (pos.length * neg.length);
}

// Trains and compares the candidates, then fits the winner on every labeled month. The result stays in memory
// until the data changes (same member-months, same churn, same last month), so each question of the Coach or the
// Advisor does not retrain the models.
const churnTrainingCache = { key: null, value: null };
function churnTraining(samples, lastLabeled) {
  const key = `${lastLabeled}:${samples.length}:${samples.reduce((s, x) => s + x.y, 0)}:${samples.reduce((s, x) => s + x.x[1], 0)}`;
  if (churnTrainingCache.key === key) return churnTrainingCache.value;
  const xs = (list) => list.map((s) => s.x);
  const ys = (list) => list.map((s) => s.y);
  const folds = Array.from({ length: CHURN_FOLDS }, (_, i) => monthShift(lastLabeled, i - CHURN_FOLDS + 1))
    .map((month) => ({ month, train: samples.filter((s) => s.ym < month), test: samples.filter((s) => s.ym === month) }))
    .filter((f) => f.train.length >= 50 && f.train.some((s) => s.y) && f.test.some((s) => s.y) && f.test.some((s) => !s.y));
  const comparison = CHURN_CANDIDATES.map((c) => {
    const aucs = folds.map((f) => { const m = c.train(xs(f.train), ys(f.train)); return aucOf(f.test.map((s) => m.score(s.x)), ys(f.test)); });
    const valid = aucs.filter((v) => v !== null);
    return { id: c.id, name: c.name, aucs, mean: valid.length ? valid.reduce((s, v) => s + v, 0) / valid.length : null };
  });
  const best = Math.max(...comparison.map((c) => c.mean ?? 0));
  const winner = comparison.find((c) => c.mean !== null && c.mean >= best - CHURN_TIE) || comparison[1];
  const champion = CHURN_CANDIDATES.find((c) => c.id === winner.id);
  comparison.forEach((c) => { c.champion = c.id === champion.id; });

  // The last month, scored by the winner trained without it: how many of those who left it catches, and how many of
  // its alerts are right, flagging as many members as the churn of the training months.
  const train = samples.filter((s) => s.ym < lastLabeled);
  const test = samples.filter((s) => s.ym === lastLabeled);
  const held = champion.train(xs(train), ys(train));
  const scores = test.map((s) => held.score(s.x));
  const labels = ys(test);
  const trainRate = train.reduce((s, x) => s + x.y, 0) / Math.max(1, train.length);
  const sortedTrain = train.map((s) => held.score(s.x)).sort((a, b) => b - a);
  const threshold = sortedTrain[Math.max(0, Math.round(sortedTrain.length * trainRate) - 1)] ?? 1;
  const caught = test.filter((s, i) => s.y && scores[i] >= threshold).length;
  const alerts = scores.filter((p) => p >= threshold).length;
  const left = labels.filter(Boolean).length;
  const logistic = comparison.find((c) => c.id === "logistic");
  const evaluation = {
    month: monthShift(lastLabeled, 1), cases: test.length, auc: aucOf(scores, labels),
    baselineAuc: logistic?.aucs.at(-1) ?? null,
    recall: left ? caught / left : null, precision: alerts ? caught / alerts : null,
    predictedRate: alerts / Math.max(1, test.length), actualRate: labels.length ? left / labels.length : null, left,
  };

  // The winner learns from every labeled month. Calibration by deciles of its score: the probability of a member is
  // the churn observed among member-months with a similar score (the forest's class weights make its raw score a
  // ranking, not a probability; for the other two it only corrects small biases).
  const finalModel = champion.train(xs(samples), ys(samples));
  const baseRate = samples.reduce((s, x) => s + x.y, 0) / samples.length;
  const scored = samples.map((x) => [finalModel.score(x.x), x.y]).sort((a, b) => a[0] - b[0]);
  const deciles = Array.from({ length: 10 }, (_, d) => {
    const part = scored.slice(Math.floor((d * scored.length) / 10), Math.floor(((d + 1) * scored.length) / 10));
    // Smoothed toward the base rate (20 pseudo member-months), so a decile where nobody left reads as small, not 0.
    return { upTo: part.at(-1)?.[0] ?? 1, rate: (part.reduce((t, r) => t + r[1], 0) + 20 * baseRate) / (part.length + 20) };
  });
  const predict = (x) => { const v = finalModel.score(x); return (deciles.find((d) => v <= d.upTo) || deciles.at(-1)).rate; };
  const value = { champion, comparison, folds: folds.map((f) => ({ month: monthShift(f.month, 1), cases: f.test.length, left: f.test.filter((s) => s.y).length })),
    evaluation, predict, baseRate, importance: finalModel.importance };
  churnTrainingCache.key = key;
  churnTrainingCache.value = value;
  return value;
}

async function settaChurn(env) {
  const current = gymCalendar().today.slice(0, 7);
  const reference = monthShift(current, -1);
  const months = Array.from({ length: CHURN_MODEL_MONTHS + 1 }, (_, i) => monthShift(reference, i - CHURN_MODEL_MONTHS));
  const db = env.SETTA_DB;
  const [{ list, series }, sessions, joins, routines, names, pendingFees, assigned] = await Promise.all([
    settaSeries(env, months, { usage: false }),
    db.prepare(
      `SELECT gm.gym_id, w.user_id, substr(w.workout_date, 1, 7) AS ym, COUNT(*) AS n,
         MAX(w.workout_date) AS last, COUNT(DISTINCT (CAST(substr(w.workout_date, 9, 2) AS INTEGER) - 1) / 7) AS weeks
       FROM workouts w JOIN gym_members gm ON gm.user_id = w.user_id AND gm.role = 'member'
       WHERE gm.gym_id IN (SELECT gym_id FROM setta_contracts) AND w.workout_date >= ? AND w.workout_date <= ?
       GROUP BY gm.gym_id, w.user_id, ym`,
    ).bind(`${months[0]}-01`, monthEnd(reference)).all(),
    db.prepare("SELECT gym_id, user_id, substr(joined_at, 1, 7) AS ym FROM gym_members WHERE role = 'member' AND gym_id IN (SELECT gym_id FROM setta_contracts)").all(),
    db.prepare(
      `SELECT a.user_id, MIN(substr(a.assigned_at, 1, 7)) AS ym FROM gym_routine_assignments a
       JOIN gym_routines r ON r.id = a.routine_id WHERE r.gym_id IN (SELECT gym_id FROM setta_contracts) GROUP BY a.user_id`,
    ).all(),
    db.prepare("SELECT g.id, g.name FROM gyms g JOIN setta_contracts c ON c.gym_id = g.id").all(),
    db.prepare("SELECT gym_id, COUNT(*) AS n, MIN(period) AS first FROM setta_charges WHERE concept = 'fee' AND status = 'pendiente' AND period <= ? GROUP BY gym_id").bind(reference).all(),
    db.prepare(
      `SELECT r.gym_id, COUNT(*) AS n FROM gym_routine_assignments a JOIN gym_routines r ON r.id = a.routine_id
       WHERE substr(a.assigned_at, 1, 7) >= ? AND r.gym_id IN (SELECT gym_id FROM setta_contracts) GROUP BY r.gym_id`,
    ).bind(monthShift(reference, -1)).all(),
  ]);

  // Gym churn of SETTA (logo churn): gyms that stopped paying ÷ gyms paying the month before.
  const gymChurn = series.slice(1).map((row, i) => {
    const before = series[i].payingGyms;
    return { month: row.month, paying: row.payingGyms, lost: row.lostGyms, rate: before ? row.lostGyms / before : null, mrrLost: row.lostGyms * SETTA_FEE };
  });
  const lastYear = gymChurn.slice(-12);
  const lostYear = lastYear.reduce((s, r) => s + r.lost, 0);
  const payingBefore = series.slice(-13, -1).reduce((s, r) => s + r.payingGyms, 0);

  // Member-months.
  const byMember = new Map();
  for (const row of sessions.results) {
    const key = row.user_id;
    if (!byMember.has(key)) byMember.set(key, { gym: row.gym_id, months: new Map() });
    byMember.get(key).months.set(row.ym, row.n);
    byMember.get(key).detail = byMember.get(key).detail || new Map();
    byMember.get(key).detail.set(row.ym, { last: row.last, weeks: row.weeks });
  }
  const joined = new Map(joins.results.map((row) => [row.user_id, row.ym]));
  const routineFrom = new Map(routines.results.map((row) => [row.user_id, row.ym]));
  const features = (id, m, ym) => churnFeatures(m, ym, joined.get(id), routineFrom.get(id));
  // A member only counts as leaving if their gym was still with SETTA the whole next month: when a gym
  // cancels or a pilot ends, its members stop together, and that is the gym's churn, not the member's.
  const contractOf = new Map(list.map((c) => [c.gym_id, c]));
  const gymStays = (gymId, ym) => {
    const c = contractOf.get(gymId);
    return Boolean(c?.pilot_start) && c.pilot_start <= `${ym}-01` && (!c.end_date || c.end_date >= monthEnd(ym));
  };
  const samples = [];
  for (const [id, m] of byMember) {
    for (const ym of months.slice(0, -1)) {
      if (!(m.months.get(ym) > 0)) continue;
      const next = monthShift(ym, 1);
      if (!gymStays(m.gym, next)) continue;
      samples.push({ ym, gym: m.gym, x: features(id, m, ym), y: m.months.get(next) > 0 ? 0 : 1 });
    }
  }
  const lastLabeled = monthShift(reference, -1);
  const train = samples.filter((s) => s.ym < lastLabeled);
  const test = samples.filter((s) => s.ym === lastLabeled);
  const enough = train.length >= 50 && train.some((s) => s.y) && train.some((s) => !s.y);
  let model = null;
  let predictFn = null;
  let evaluation = null;
  let gyms = [];
  let members = null;
  if (enough) {
    const trained = churnTraining(samples, lastLabeled);
    evaluation = trained.evaluation;
    const final = { predict: trained.predict };
    predictFn = final.predict;
    const champion = trained.champion;
    model = {
      kind: champion.name, id: champion.id, short: champion.short, trees: champion.id === "forest" ? FOREST.trees : champion.id === "boosting" ? BOOSTING.rounds : null,
      depth: champion.id === "forest" ? FOREST.depth : champion.id === "boosting" ? BOOSTING.depth : null,
      trainedOn: samples.length, from: months[0], through: lastLabeled, baseRate: trained.baseRate, baseline: "Regresión logística",
      comparison: trained.comparison, folds: trained.folds, selection: "Mejor AUC promedio en los 3 últimos meses con etiqueta, cada uno sin verlo; ante un empate de 0,005 gana el modelo más simple.",
      // Direction in plain words: churn among member-months above vs at or below the variable's median.
      importance: CHURN_FEATURES.map((f, j) => {
        const values = samples.map((x) => x.x[j]).sort((a, b) => a - b);
        const median = values[Math.floor(values.length / 2)];
        const high = samples.filter((x) => x.x[j] > median);
        const low = samples.filter((x) => x.x[j] <= median);
        const rate = (list) => (list.length ? list.reduce((t, x) => t + x.y, 0) / list.length : null);
        return { ...f, index: j, median, importance: trained.importance[j], highRate: rate(high), lowRate: rate(low) };
      }).sort((a, b) => b.importance - a.importance),
    };
    const name = new Map(names.results.map((row) => [row.id, row.name]));
    const perGym = new Map();
    for (const [id, m] of byMember) {
      if (!(m.months.get(reference) > 0)) continue;
      const p = final.predict(features(id, m, reference));
      const g = perGym.get(m.gym) || { active: 0, expected: 0 };
      g.active += 1;
      g.expected += p;
      perGym.set(m.gym, g);
    }
    const lastRate = (gymId) => {
      const rows = samples.filter((s) => s.gym === gymId && s.ym === lastLabeled);
      return rows.length ? rows.reduce((s, r) => s + r.y, 0) / rows.length : null;
    };
    const payingNow = list.filter((c) => payingIn(c, reference) && !(c.end_date && c.end_date <= monthEnd(reference)));
    const total = [...perGym.values()].reduce((s, g) => ({ active: s.active + g.active, expected: s.expected + g.expected }), { active: 0, expected: 0 });
    const portfolio = total.active ? total.expected / total.active : 0;
    members = { active: total.active, expectedLeaving: total.expected, predictedRate: portfolio, month: current };
    const pending = new Map(pendingFees.results.map((row) => [row.gym_id, row]));
    const assignedBy = new Map(assigned.results.map((row) => [row.gym_id, row.n]));
    const activeIn = (gymId, ym) => [...byMember.values()].filter((m) => m.gym === gymId && m.months.get(ym) > 0).length;
    const pctText = (v) => `${(v * 100).toFixed(1).replace(".", ",")} %`;
    gyms = payingNow.map((c) => {
      const g = perGym.get(c.gym_id) || { active: 0, expected: 0 };
      const rate = g.active ? g.expected / g.active : null;
      const before = [1, 2, 3].map((k) => activeIn(c.gym_id, monthShift(reference, -k)));
      const avgBefore = before.reduce((t, x) => t + x, 0) / 3;
      const trend = avgBefore ? g.active / avgBefore - 1 : null;
      const fee = pending.get(c.gym_id);
      const routinesGiven = assignedBy.get(c.gym_id) || 0;
      const criteria = [
        { id: "usage", met: trend !== null && trend <= -CHURN_USAGE_DROP,
          detail: avgBefore ? `${g.active} socios activos frente a ${Math.round(avgBefore)} de promedio (${trend >= 0 ? "+" : "−"}${Math.round(Math.abs(trend) * 100)} %)` : "sin meses anteriores para comparar" },
        { id: "model", met: rate !== null && portfolio > 0 && rate >= portfolio * CHURN_MODEL_RATIO,
          detail: rate === null ? "ningún socio entrenó el último mes" : `el modelo espera que se vaya el ${pctText(rate)} de sus socios (cartera: ${pctText(portfolio)})` },
        { id: "payment", met: Boolean(fee), detail: fee ? `${fee.n} cuota${fee.n === 1 ? "" : "s"} pendiente${fee.n === 1 ? "" : "s"} desde ${fee.first}` : "cuotas al día" },
        { id: "coaching", met: routinesGiven === 0, detail: routinesGiven ? `${routinesGiven} rutinas asignadas en 2 meses` : "ninguna rutina asignada en 2 meses" },
      ];
      if (!g.active) criteria[1].met = true;
      const met = criteria.filter((x) => x.met);
      const risk = criteria[2].met || met.length >= 2 ? "alto" : met.length ? "medio" : "bajo";
      const score = met.length * 10 + (criteria[2].met ? 5 : 0) + (rate ?? 1);
      return { gymId: c.gym_id, name: name.get(c.gym_id) || `Gimnasio ${c.gym_id}`, active: g.active, expectedLeaving: g.expected, predictedRate: rate,
        lastRate: lastRate(c.gym_id), trend, score, risk, criteria, reasons: met.map((x) => x.detail) };
    }).sort((a, b) => b.score - a.score);
  }
  churnModelCache.month = current;
  churnModelCache.at = Date.now();
  churnModelCache.model = model ? { predict: predictFn, baseRate: model.baseRate, importance: model.importance, auc: evaluation?.auc ?? null, through: model.through, kind: model.kind } : null;
  return {
    today: gymCalendar().today, referenceMonth: reference, criteria: CHURN_CRITERIA,
    gymChurn: gymChurn.slice(-12), yearRate: payingBefore ? lostYear / payingBefore : null, lostYear, mrrLostYear: lostYear * SETTA_FEE,
    payingNow: series.at(-1)?.payingGyms ?? 0, model, evaluation, members, gyms,
    note: enough ? null : "Faltan datos: el modelo necesita al menos 50 meses-socio con y sin abandono.",
  };
}

// ---- Advisor of the owner of SETTA: generative AI over the scorecard, the churn model and the forecast.
// It only receives SETTA's own aggregates (gyms, money, rates); never a member, a session or a note.
const ADVISOR_SYSTEM = `Eres el Asesor de SETTA, el consejero de negocios del dueño de SETTA. SETTA vende una app de entrenamiento con marca propia a gimnasios independientes del Ecuador: cobra una licencia única y un fee mensual de US$ 300 por gimnasio.

SETTA la dirige hoy su fundador, solo: él vende, implementa, da soporte y desarrolla el producto, sin más equipo. Toda acción que recomiendes la hace él mismo; nunca inventes responsables, áreas, cargos ni personas.

Tu trabajo es ayudar al fundador a decidir. Usas solo los datos que te llegan: el Balanced Scorecard (Kaplan y Norton) con su mapa estratégico, el churn de gimnasios, un modelo de machine learning que predice qué socios dejan de entrenar y qué gimnasios están en riesgo (el mejor de tres modelos —regresión logística, Random Forest y Gradient Boosting— según cómo predijo meses que no vio), y la proyección de 12 meses.

Cómo respondes:
- En español, con tuteo, directo, como un consejero de directorio que conoce los números. Cita cifras exactas de los datos; no inventes ninguna.
- Empieza con la recomendación en una frase. Luego 3 a 5 viñetas con el porqué (cifra, indicador, objetivo del mapa estratégico que mueve) y termina con "**Decisión de esta semana:**" y una acción concreta que el fundador pueda hacer él mismo, con fecha.
- Prioriza por causa: un impulsor bajo meta que mueve un resultado también bajo meta va primero. El churn y la retención de gimnasios pesan más que ganar nuevos, porque cada gimnasio que se va resta US$ 300 al mes.
- Cuando uses el machine learning, di qué modelo ganó y por qué en una frase, qué tan confiable es (AUC, cuántos de los que se fueron detecta) y qué variables pesan más, en palabras simples. Nunca digas «0 %»: usa las cifras como llegan.
- Si te preguntan algo que los datos no responden, dilo y di qué habría que medir.
- Máximo unas 14 líneas salvo que pida un plan completo. Para leer en el teléfono.
- Escribe los decimales con coma y los miles con punto, como en Ecuador: 80,0 %, 0,89, US$ 1.500.`;

function pct(v) {
  return v === null || v === undefined ? "sin dato" : `${(v * 100).toFixed(1)} %`;
}

async function advisorContext(env, stage = () => {}) {
  const overviewNow = adminOverview(env).then((r) => r.json());
  const forecastNow = adminForecast(env).then((r) => r.json());
  stage("model");
  const churn = await settaChurn(env);
  stage("forecast");
  const [overview, forecast] = await Promise.all([overviewNow, forecastNow]);
  const lines = [];
  lines.push(`Mes de referencia (último completo): ${overview.referenceMonth}. Hoy: ${overview.today}.`);
  lines.push(`Estrategia: ${overview.strategy}`);
  const t = overview.totals;
  lines.push(`Hoy: ${t.payingGyms} gimnasios pagando, ${t.pilotGyms} en piloto, MRR US$ ${t.mrr}. Últimos 12 meses: ingresos US$ ${t.year?.revenue}, costos US$ ${t.year?.costs}, resultado US$ ${t.year?.result}.`);
  lines.push("Mapa estratégico: " + overview.objectives.map((o) => `${o.id} ${o.name}${o.drives.length ? ` → ${o.drives.join(", ")}` : ""}`).join("; ") + ".");
  lines.push("Balanced Scorecard:");
  for (const k of overview.kpis) {
    const show = (v) => (v === null || v === undefined ? "sin dato" : k.unit === "pct" ? pct(v) : k.unit === "usd" ? `US$ ${Math.round(v)}` : k.unit === "months" ? `${v.toFixed(1)} meses` : String(Math.round(v * 100) / 100));
    lines.push(`- [${k.perspective} · ${k.objective} · ${k.kind}] ${k.name}: ${show(k.value)} (meta ${k.better === "lower" ? "≤" : "≥"} ${show(k.target)}) → ${k.met === null ? "sin datos" : k.met ? "en meta" : "BAJO META"}. Iniciativa si baja: ${k.decision}`);
  }
  lines.push(`Churn de gimnasios: ${churn.lostYear} cancelaciones en 12 meses, churn promedio ${pct(churn.yearRate)} al mes, US$ ${churn.mrrLostYear} de MRR perdido.`);
  lines.push("Churn por mes: " + churn.gymChurn.map((r) => `${r.month} ${r.lost}/${r.paying}`).join(", ") + ".");
  if (churn.model) {
    lines.push(`Modelo de machine learning en uso: ${churn.model.kind}, entrenado con ${churn.model.trainedOn} meses-socio (${churn.model.from} a ${churn.model.through}); abandono base ${pct(churn.model.baseRate)}.`);
    lines.push(`Cómo se eligió: ${churn.model.selection} AUC promedio de cada candidato: ${churn.model.comparison.map((c) => `${c.name} ${c.mean?.toFixed(3) ?? "s/d"}${c.champion ? " (elegido)" : ""}`).join(", ")}.`);
    if (churn.evaluation) lines.push(`Prueba del modelo elegido en ${churn.evaluation.month} (sin ver ese mes): AUC ${churn.evaluation.auc?.toFixed(2)}; detecta ${pct(churn.evaluation.recall)} de los que se fueron y acierta ${pct(churn.evaluation.precision)} de sus alertas; abandono real ${pct(churn.evaluation.actualRate)}.`);
    lines.push("Importancia de cada variable en el modelo (y abandono con valor alto vs bajo): " + churn.model.importance.map((w) => `${w.label} ${pct(w.importance)} (alto ${pct(w.highRate)}, bajo ${pct(w.lowRate)})`).join("; ") + ".");
    lines.push(`Este mes: ${churn.members.active} socios activos, el modelo espera que ${Math.round(churn.members.expectedLeaving)} dejen de entrenar (${pct(churn.members.predictedRate)}).`);
    lines.push("Criterios de riesgo de cancelación de un gimnasio (alto: pago atrasado o 2 o más; medio: 1; bajo: 0): " + CHURN_CRITERIA.map((c) => `${c.label}: ${c.rule}`).join(" "));
    lines.push("Gimnasios por riesgo: " + churn.gyms.map((g) => `${g.name} riesgo ${g.risk} (abandono esperado ${pct(g.predictedRate)}, socios activos ${g.active}; criterios cumplidos: ${g.reasons.length ? g.reasons.join("; ") : "ninguno"})`).join(" | ") + ".");
  }
  const base = (forecast.funnelScenarios || []).find((s) => s.scenario === "base");
  if (base) lines.push(`Proyección a 12 meses (embudo, escenario base): MRR US$ ${Math.round(base.endMrr)} con ${base.endClients.toFixed(1)} gimnasios; ventas del año US$ ${Math.round(base.sales)}; meta de ventas US$ ${Math.round(forecast.goal.target)} (${base.meetsGoal ? "cumple" : "no cumple"}); el churn se llevaría ${base.lostGyms.toFixed(1)} gimnasios.`);
  return lines.join("\n");
}

async function adminAdvisor(request, env, user) {
  const body = await readJson(request);
  const parsed = coachMessages(body);
  if (parsed.error) return json({ error: parsed.error }, 400);
  if (!coachConfigured(env)) return json({ error: "El asesor con IA necesita la clave de Anthropic.", mode: "rules" }, 409);
  return aiAnswer(env, user.id, async (stage) => {
    stage("context");
    const context = await advisorContext(env, stage);
    return {
      system: [
        { type: "text", text: ADVISOR_SYSTEM, cache_control: { type: "ephemeral" } },
        { type: "text", text: `Datos de SETTA:\n${context}` },
      ],
      messages: parsed.messages,
    };
  }, {
    stream: body.stream === true, who: "El Asesor",
    refusal: "No puedo ayudarte con eso. Pregúntame por los números de SETTA.",
    empty: "No tengo una respuesta para eso con estos datos.",
  });
}

async function settaGymHealth(env, list, reference) {
  const paying = list.filter((c) => payingIn(c, reference));
  if (!paying.length) return { share: null, atRisk: [] };
  const from = `${monthShift(reference, -3)}-01`;
  const [usage, coaches, names] = await Promise.all([
    gymUsageByMonth(env, from, monthEnd(reference)),
    env.SETTA_DB.prepare(
      `SELECT DISTINCT r.gym_id FROM gym_routine_assignments a JOIN gym_routines r ON r.id = a.routine_id
       WHERE substr(a.assigned_at, 1, 7) = ?`,
    ).bind(reference).all(),
    env.SETTA_DB.prepare("SELECT g.id, g.name FROM gyms g JOIN setta_contracts c ON c.gym_id = g.id").all(),
  ]);
  const coached = new Set(coaches.results.map((row) => row.gym_id));
  const name = new Map(names.results.map((row) => [row.id, row.name]));
  const active = (gymId, ym) => usage.activity.find((row) => row.gym_id === gymId && row.ym === ym)?.active ?? 0;
  const atRisk = [];
  for (const c of paying) {
    const before = [1, 2, 3].map((k) => monthShift(reference, -k)).filter((ym) => payingIn(c, ym) || pilotIn(c, ym));
    const average = before.length ? before.reduce((sum, ym) => sum + active(c.gym_id, ym), 0) / before.length : 0;
    const now = active(c.gym_id, reference);
    const stable = average ? now >= 0.9 * average : now > 0;
    if (!stable || !coached.has(c.gym_id)) atRisk.push(name.get(c.gym_id) || `Gimnasio ${c.gym_id}`);
  }
  return { share: (paying.length - atRisk.length) / paying.length, atRisk };
}

// Members of client gyms who asked the AI Coach at least once in the month;
// null while nobody has used it yet.
async function settaCoachUse(env, month) {
  const any = await env.SETTA_DB.prepare("SELECT 1 FROM coach_usage LIMIT 1").first();
  if (!any) return { users: null };
  const row = await env.SETTA_DB.prepare(
    `SELECT COUNT(DISTINCT cu.user_id) AS users FROM coach_usage cu
     JOIN gym_members gm ON gm.user_id = cu.user_id AND gm.role = 'member'
     JOIN setta_contracts c ON c.gym_id = gm.gym_id
     WHERE substr(cu.day, 1, 7) = ?`,
  ).bind(month).first();
  return { users: row?.users ?? 0 };
}

async function settaYear(env, reference) {
  const from = monthShift(reference, -11);
  const db = env.SETTA_DB;
  const [charges, costs] = await Promise.all([
    db.prepare(
      `SELECT SUM(CASE WHEN concept = 'licencia' THEN amount_cents ELSE 0 END) AS licenses,
         SUM(CASE WHEN concept <> 'licencia' THEN amount_cents ELSE 0 END) AS fees
       FROM setta_charges WHERE status = 'pagado' AND period BETWEEN ? AND ?`,
    ).bind(from, reference).first(),
    db.prepare(
      `SELECT SUM(amount_cents) AS total,
         SUM(CASE WHEN category IN ('infraestructura', 'herramientas') THEN amount_cents ELSE 0 END) AS serving
       FROM setta_costs WHERE month BETWEEN ? AND ?`,
    ).bind(from, reference).first(),
  ]);
  const usd = (cents) => Math.round(cents ?? 0) / 100;
  const licenses = usd(charges?.licenses);
  const fees = usd(charges?.fees);
  const total = usd(costs?.total);
  return { from, to: reference, licenses, fees, revenue: licenses + fees, costs: total, serving: usd(costs?.serving), result: licenses + fees - total };
}

// ---- Forecast: the Bass diffusion model in three market sizes, compared with the three models of the year-1 Excel (analisis_y_excel.py).
const FORECAST_MONTHS = 12;
const FORECAST_HISTORY_MAX = 36;
const BACKTEST_MONTHS = 3;
const SALES_GOAL = 1.3; // the professor's goal: sales +30 % over the last 12 months

const average = (values) => (values.length ? values.reduce((sum, v) => sum + v, 0) / values.length : null);

// Least squares on t = 1..n.
function linearForecast(y, h) {
  const n = y.length;
  const mt = (n + 1) / 2;
  const my = average(y) ?? 0;
  let sxy = 0;
  let sxx = 0;
  y.forEach((v, i) => { sxy += (i + 1 - mt) * (v - my); sxx += (i + 1 - mt) ** 2; });
  const slope = sxx ? sxy / sxx : 0;
  const intercept = my - slope * mt;
  return { values: Array.from({ length: h }, (_, k) => intercept + slope * (n + k + 1)), params: { slope } };
}

// Damped Holt: alpha and beta 0.1–0.9, phi 0.8/0.9/0.95/0.98, chosen by the smallest squared one-step error.
function holtForecast(y, h) {
  if (y.length < 2) return { values: Array(h).fill(y[0] ?? 0), params: null };
  const grid = Array.from({ length: 9 }, (_, i) => 0.1 + i * 0.1);
  let best = null;
  for (const alpha of grid) {
    for (const beta of grid) {
      for (const phi of [0.8, 0.9, 0.95, 0.98]) {
        let level = y[0];
        let trend = y[1] - y[0];
        let sse = 0;
        for (const v of y.slice(1)) {
          const predicted = level + phi * trend;
          sse += (v - predicted) ** 2;
          const next = alpha * v + (1 - alpha) * predicted;
          trend = beta * (next - level) + (1 - beta) * phi * trend;
          level = next;
        }
        if (!best || sse < best.sse) best = { sse, alpha, beta, phi, level, trend };
      }
    }
  }
  const values = [];
  let damp = 0;
  for (let k = 1; k <= h; k += 1) { damp += best.phi ** k; values.push(best.level + damp * best.trend); }
  return { values, params: { alpha: Math.round(best.alpha * 10) / 10, beta: Math.round(best.beta * 10) / 10, phi: best.phi } };
}

// Sales funnel: paying gyms × (1 − churn) + pilots that convert. New pilots at the pace of the last 6 months;
// the pilots running today decide spread over the next 3 months.
function monthsBetween(from, to) {
  const [fy, fm] = from.split("-").map(Number);
  const [ty, tm] = to.split("-").map(Number);
  return (ty - fy) * 12 + (tm - fm);
}

function funnelForecast(series, list, h, override = {}) {
  const last = series[series.length - 1];
  let paying = last.payingGyms;
  let withoutChurn = paying;
  let lostSoFar = 0;
  const windowStart = monthShift(last.month, -5);
  const newPilots = override.newPilots ?? list.filter((c) => c.pilot_start && c.pilot_start.slice(0, 7) >= windowStart && c.pilot_start.slice(0, 7) <= last.month).length / 6;
  const decided = list.filter((c) => c.start_date || c.status === "cancelado");
  const conversion = decided.filter((c) => c.start_date).length / Math.max(1, decided.length);
  const previousPaying = series.slice(0, -1).reduce((sum, row) => sum + row.payingGyms, 0);
  const churn = override.churn ?? series.reduce((sum, row) => sum + row.lostGyms, 0) / Math.max(1, previousPaying);
  const payers = list.filter((c) => c.start_date);
  const fee = (average(payers.map((c) => c.monthly_fee_cents)) ?? 0) / 100;
  const license = (average(payers.map((c) => c.license_cents)) ?? 0) / 100;
  // How long a pilot takes to decide, measured: average months from pilot start to the first payment (1 to 3).
  const lags = payers.filter((c) => c.pilot_start).map((c) => monthsBetween(c.pilot_start.slice(0, 7), c.start_date.slice(0, 7)));
  const lag = Math.min(3, Math.max(1, Math.round(average(lags) ?? 3)));
  const queue = Array.from({ length: lag }, () => last.pilotGyms / lag);
  const values = [];
  const licenses = [];
  const clients = [];
  const flows = [];
  for (let i = 0; i < h; i += 1) {
    const deciding = queue.length ? queue.shift() : 0;
    queue.push(newPilots);
    const converts = deciding * conversion;
    const lost = paying * churn;
    paying = paying - lost + converts;
    withoutChurn += converts;
    lostSoFar += lost;
    clients.push(paying);
    values.push(paying * fee);
    licenses.push(converts * license);
    flows.push({ lost, lostSoFar, withoutChurn });
  }
  return { values, licenses, clients, flows, params: { conversion, churn, fee, license, newPilots, lag } };
}

// The contracts as they were known on a given day: later payments and cancellations had not happened.
function contractsAsOf(list, day) {
  return list.filter((c) => c.pilot_start && c.pilot_start <= day).map((c) => {
    const start = c.start_date && c.start_date <= day ? c.start_date : null;
    const end = c.end_date && c.end_date <= day ? c.end_date : null;
    return { ...c, start_date: start, end_date: end, status: !start && !end ? "piloto" : c.status };
  });
}

// ---- Bass diffusion: how many gyms adopt SETTA each month.
// New adopters = (p + q × N / m) × (m − N): p is innovation (gyms that adopt on their own), q is imitation
// (gyms that adopt because others already use it), m is the market potential and N the gyms that already adopted.
// SETTA's data cannot pin m down yet (the error barely changes with m), so each scenario takes m from the
// commercial funnel (setta_market) and p and q are fitted to the monthly adoptions with that m.
const BASS_SCENARIOS = ["conservador", "base", "optimista"];
const BASS_LABELS = { conservador: "Conservador", base: "Base", optimista: "Optimista" };

function bassFit(adoptions, m) {
  let best = null;
  for (let i = 1; i <= 100; i += 1) {
    const p = i * 0.0005;
    for (let j = 0; j < 100; j += 1) {
      const q = j * 0.01;
      let cumulative = 0;
      let sse = 0;
      for (const actual of adoptions) {
        const predicted = Math.max(0, (p + (q * cumulative) / m) * (m - cumulative));
        sse += (actual - predicted) ** 2;
        cumulative += predicted;
      }
      if (!best || sse < best.sse) best = { sse, p, q };
    }
  }
  let cumulative = 0;
  best.fitted = adoptions.map(() => {
    const predicted = Math.max(0, (best.p + (best.q * cumulative) / m) * (m - cumulative));
    cumulative += predicted;
    return predicted;
  });
  return best;
}

// From today's adopters and paying gyms: adopters per month, and the paying base that loses the churn and gains them.
function bassProject({ p, q, m, adopted, paying, churn, fee, license, h }) {
  let cumulative = adopted;
  let active = paying;
  let withoutChurn = paying;
  const out = { adopters: [], cumulative: [], clients: [], values: [], licenses: [], lost: [], withoutChurn: [] };
  for (let i = 0; i < h; i += 1) {
    const adopters = Math.max(0, (p + (q * cumulative) / m) * (m - cumulative));
    const lost = active * churn;
    cumulative += adopters;
    active = active - lost + adopters;
    withoutChurn += adopters;
    out.lost.push(lost);
    out.withoutChurn.push(withoutChurn);
    out.adopters.push(adopters);
    out.cumulative.push(cumulative);
    out.clients.push(active);
    out.values.push(active * fee);
    out.licenses.push(adopters * license);
  }
  return out;
}

// What the funnel knows up to a month: paid starts per month, churn and the average fee and license.
function bassInputs(series, list) {
  const months = series.map((row) => row.month);
  const adoptions = months.map((month) => list.filter((c) => c.start_date && c.start_date.slice(0, 7) === month).length);
  const previousPaying = series.slice(0, -1).reduce((sum, row) => sum + row.payingGyms, 0);
  const payers = list.filter((c) => c.start_date && c.start_date <= monthEnd(months[months.length - 1]));
  return {
    adoptions,
    adopted: payers.length,
    paying: series[series.length - 1].payingGyms,
    churn: series.reduce((sum, row) => sum + row.lostGyms, 0) / Math.max(1, previousPaying),
    fee: (average(payers.map((c) => c.monthly_fee_cents)) ?? 0) / 100,
    license: (average(payers.map((c) => c.license_cents)) ?? 0) / 100,
  };
}

async function saveSettaMarket(request, env, adminId) {
  const body = await readJson(request);
  const items = body.items && typeof body.items === "object" ? body.items : {};
  const statements = [];
  for (const scenario of BASS_SCENARIOS) {
    const item = items[scenario];
    if (item === undefined) continue;
    if (item === null || item.gyms === "" || item.gyms === null) {
      statements.push(env.SETTA_DB.prepare("DELETE FROM setta_market WHERE scenario = ?").bind(scenario));
      continue;
    }
    const gyms = Number(item.gyms);
    const basis = String(item.basis ?? "").replace(/\s+/g, " ").trim();
    if (!integerIn(gyms, 1, 100_000)) return json({ error: "El tamaño del mercado debe ser un número entero de gimnasios entre 1 y 100000." }, 400);
    if (basis.length > 160) return json({ error: "La fuente admite hasta 160 caracteres." }, 400);
    statements.push(env.SETTA_DB.prepare(
      `INSERT INTO setta_market (scenario, gyms, basis, updated_by_user_id) VALUES (?, ?, ?, ?)
       ON CONFLICT(scenario) DO UPDATE SET gyms = excluded.gyms, basis = excluded.basis,
         updated_by_user_id = excluded.updated_by_user_id, updated_at = CURRENT_TIMESTAMP`,
    ).bind(scenario, gyms, basis, adminId));
  }
  if (!statements.length) return json({ error: "Escribe el tamaño del mercado de al menos un escenario." }, 400);
  await env.SETTA_DB.batch(statements);
  return json({ ok: true });
}

async function adminForecast(env) {
  const current = gymCalendar().today.slice(0, 7);
  const reference = monthShift(current, -1);
  const [first, marketRows] = await Promise.all([
    env.SETTA_DB.prepare("SELECT MIN(substr(COALESCE(pilot_start, start_date), 1, 7)) AS month FROM setta_contracts").first(),
    env.SETTA_DB.prepare("SELECT scenario, gyms, basis FROM setta_market").all(),
  ]);
  let start = first?.month && first.month <= reference ? first.month : monthShift(reference, -(FINANCE_MONTHS - 1));
  if (start < monthShift(reference, -(FORECAST_HISTORY_MAX - 1))) start = monthShift(reference, -(FORECAST_HISTORY_MAX - 1));
  const months = [];
  for (let month = start; month <= reference; month = monthShift(month, 1)) months.push(month);
  const { today, list, series } = await settaSeries(env, months, { usage: false });
  const future = Array.from({ length: FORECAST_MONTHS }, (_, i) => monthShift(reference, i + 1));
  const ref = series[series.length - 1];
  const costsAhead = ref.costs;
  const mrr = series.map((row) => row.mrr);
  const firstPaid = mrr.findIndex((v) => v > 0);
  const paid = firstPaid < 0 ? [] : mrr.slice(firstPaid);
  const inputs = bassInputs(series, list);
  const { fee, license } = inputs;

  const lastYear = series.slice(-FINANCE_MONTHS);
  const lastYearSales = lastYear.reduce((sum, row) => sum + row.billed, 0);
  const target = lastYearSales * SALES_GOAL;

  // Backtest: with data up to 3 months before the reference, predict those 3 months and compare with what happened.
  const cutIndex = series.length - 1 - BACKTEST_MONTHS;
  const canBacktest = cutIndex >= 0 && firstPaid >= 0 && cutIndex - firstPaid + 1 >= 2;
  const cut = canBacktest ? series[cutIndex].month : null;
  const actual = canBacktest ? mrr.slice(cutIndex + 1) : [];
  const mapeOf = (predicted) => {
    const pairs = actual.map((a, i) => [a, predicted?.[i]]).filter(([a, p]) => a > 0 && Number.isFinite(p));
    return pairs.length ? average(pairs.map(([a, p]) => Math.abs(p - a) / a)) : null;
  };
  const trainInputs = canBacktest ? bassInputs(series.slice(0, cutIndex + 1), contractsAsOf(list, monthEnd(cut))) : null;

  const summarize = (rows) => {
    const sales = rows.reduce((sum, row) => sum + row.mrr + row.licenses, 0);
    return {
      months: rows, endMrr: rows[rows.length - 1].mrr, endClients: rows[rows.length - 1].clients,
      sales, growth: lastYearSales ? sales / lastYearSales - 1 : null, meetsGoal: lastYearSales ? sales >= target : null,
      breakeven: costsAhead ? rows.find((row) => row.mrr >= costsAhead)?.month ?? null : null,
    };
  };

  // The three Bass scenarios, one per market size.
  const market = new Map(marketRows.results.map((row) => [row.scenario, row]));
  const backtestPredicted = {};
  const models = BASS_SCENARIOS.filter((scenario) => market.has(scenario)).map((scenario) => {
    const { gyms: m, basis } = market.get(scenario);
    const id = `bass-${scenario}`;
    const base = { id, scenario: BASS_LABELS[scenario], key: scenario, name: `Bass · ${BASS_LABELS[scenario]}`, market: m, basis };
    if (m <= inputs.adopted) return { ...base, error: `El mercado (${m}) debe ser mayor que ${inputs.adopted === 1 ? "el gimnasio que ya adoptó" : `los ${inputs.adopted} gimnasios que ya adoptaron`} SETTA.` };
    const fit = bassFit(inputs.adoptions, m);
    const projection = bassProject({ ...inputs, p: fit.p, q: fit.q, m, h: FORECAST_MONTHS });
    if (canBacktest && m > trainInputs.adopted) {
      const trainFit = bassFit(trainInputs.adoptions, m);
      backtestPredicted[id] = bassProject({ ...trainInputs, p: trainFit.p, q: trainFit.q, m, h: BACKTEST_MONTHS }).values;
    }
    // Peak of adoption: the month with the most new gyms on the fitted and projected curve (null if it is still rising at the end).
    const curve = [...fit.fitted, ...projection.adopters];
    const peakIndex = curve.indexOf(Math.max(...curve));
    const rows = future.map((month, i) => ({
      month, mrr: projection.values[i], licenses: projection.licenses[i], clients: projection.clients[i],
      adopters: projection.adopters[i], cumulative: projection.cumulative[i],
      lost: projection.lost[i], withoutChurn: projection.withoutChurn[i],
    }));
    return {
      ...base, params: { p: fit.p, q: fit.q, m, sse: fit.sse }, fitted: fit.fitted,
      peakMonth: peakIndex === curve.length - 1 ? null : [...months, ...future][peakIndex],
      newGyms: projection.adopters.reduce((sum, v) => sum + v, 0), adoptedEnd: projection.cumulative[FORECAST_MONTHS - 1],
      lostGyms: projection.lost.reduce((sum, v) => sum + v, 0), endWithoutChurn: projection.withoutChurn[FORECAST_MONTHS - 1],
      mrrLostToChurn: (projection.withoutChurn[FORECAST_MONTHS - 1] - projection.clients[FORECAST_MONTHS - 1]) * inputs.fee,
      ...summarize(rows), mape: mapeOf(backtestPredicted[id]),
    };
  });

  // The other three models stay as a comparison.
  const implied = (values) => values.map((v, i) => {
    const growth = v - (i ? values[i - 1] : ref.mrr);
    return fee ? (Math.max(0, growth) / fee) * license : 0;
  });
  const funnel = funnelForecast(series, list, FORECAST_MONTHS);
  const flat = { values: Array(FORECAST_MONTHS).fill(0), params: null };
  const fits = [
    { id: "linear", name: "Tendencia lineal", ...(paid.length ? linearForecast(paid, FORECAST_MONTHS) : flat) },
    { id: "holt", name: "Holt amortiguado", ...(paid.length ? holtForecast(paid, FORECAST_MONTHS) : flat) },
    { id: "funnel", name: "Embudo comercial", ...funnel },
  ];
  if (canBacktest) {
    const train = mrr.slice(firstPaid, cutIndex + 1);
    backtestPredicted.linear = linearForecast(train, BACKTEST_MONTHS).values;
    backtestPredicted.holt = holtForecast(train, BACKTEST_MONTHS).values;
    backtestPredicted.funnel = funnelForecast(series.slice(0, cutIndex + 1), contractsAsOf(list, monthEnd(cut)), BACKTEST_MONTHS).values;
  }
  const comparison = fits.map((fit) => {
    const licenses = fit.licenses || implied(fit.values);
    const clients = fit.clients || fit.values.map((v) => (fee ? v / fee : 0));
    const rows = future.map((month, i) => ({ month, mrr: Math.max(0, fit.values[i]), licenses: licenses[i], clients: Math.max(0, clients[i]) }));
    return { id: fit.id, name: fit.name, params: fit.params, ...summarize(rows), mape: mapeOf(backtestPredicted[fit.id]) };
  });
  // Three scenarios of the funnel, from the year's own range: the slowest, recent and fastest quarter
  // for new pilots, and the observed churn doubled, as is, and halved.
  const quarters = [0, 1, 2, 3].map((k) => {
    const to = monthShift(reference, -3 * k);
    const from = monthShift(to, -2);
    return list.filter((c) => c.pilot_start && c.pilot_start.slice(0, 7) >= from && c.pilot_start.slice(0, 7) <= to).length / 3;
  });
  const observedChurn = funnel.params.churn;
  const funnelScenarios = [
    { scenario: "conservador", label: "Conservador", newPilots: Math.min(...quarters), churn: observedChurn * 2,
      basis: `Pilotos al ritmo del trimestre más lento del año (${Math.min(...quarters).toFixed(1).replace(".", ",")} al mes) y el doble del churn observado.` },
    { scenario: "base", label: "Base", newPilots: funnel.params.newPilots, churn: observedChurn,
      basis: "Pilotos al ritmo de los últimos 6 meses y el churn observado en el año: el modelo recomendado." },
    { scenario: "optimista", label: "Optimista", newPilots: Math.max(...quarters), churn: observedChurn / 2,
      basis: `Pilotos al ritmo del trimestre más rápido del año (${Math.max(...quarters).toFixed(1).replace(".", ",")} al mes) y la mitad del churn observado.` },
  ].map((sc) => {
    const run = funnelForecast(series, list, FORECAST_MONTHS, { newPilots: sc.newPilots, churn: sc.churn });
    const rows = future.map((month, i) => ({ month, mrr: run.values[i], licenses: run.licenses[i], clients: run.clients[i],
      lost: run.flows[i].lost, lostSoFar: run.flows[i].lostSoFar, withoutChurn: run.flows[i].withoutChurn }));
    return { ...sc, ...summarize(rows), months: rows, lostGyms: run.flows.at(-1)?.lostSoFar ?? 0, mrrLostToChurn: (run.flows.at(-1)?.lostSoFar ?? 0) * fee };
  });
  const ranked = [...models, ...comparison].filter((m) => m.mape !== null && m.mape !== undefined).sort((a, b) => a.mape - b.mape);

  return json({
    today, referenceMonth: reference, future, costsAhead, averageFee: fee, averageLicense: license,
    history: series.map((row, i) => ({
      month: row.month, mrr: row.mrr, billed: row.billed, revenue: row.revenue, costs: row.costs,
      payingGyms: row.payingGyms, pilotGyms: row.pilotGyms, adopters: inputs.adoptions[i],
    })),
    bass: {
      adopted: inputs.adopted, churn: inputs.churn, launch: months[0],
      pilots: list.filter((c) => c.pilot_start).length,
      market: BASS_SCENARIOS.map((scenario) => ({ scenario, label: BASS_LABELS[scenario], gyms: market.get(scenario)?.gyms ?? null, basis: market.get(scenario)?.basis ?? "" })),
    },
    models,
    comparison,
    funnelScenarios,
    bestModel: ranked[0]?.id ?? null,
    backtest: { cut, months: canBacktest ? series.slice(cutIndex + 1).map((row) => row.month) : [], actual, predicted: backtestPredicted },
    goal: {
      factor: SALES_GOAL, lastYearSales, target, from: lastYear[0].month, to: lastYear[lastYear.length - 1].month,
      mrrTarget: ref.mrr * SALES_GOAL,
    },
  });
}

async function adminGyms(env) {
  const { today } = gymCalendar();
  const last = monthShift(today.slice(0, 7), -1);
  const rows = await env.SETTA_DB.prepare(
    `SELECT g.id, g.name, g.created_at, c.*,
       (SELECT u.display_name FROM gym_members gm JOIN users u ON u.id = gm.user_id
        WHERE gm.gym_id = g.id AND gm.role = 'owner' AND gm.status = 'active' ORDER BY gm.joined_at LIMIT 1) AS owner_name,
       (SELECT COUNT(*) FROM gym_members gm WHERE gm.gym_id = g.id AND gm.role = 'member' AND gm.status = 'active') AS members,
       (SELECT COUNT(*) FROM gym_members gm WHERE gm.gym_id = g.id AND gm.role = 'coach' AND gm.status = 'active') AS coaches,
       (SELECT COUNT(DISTINCT w.user_id) FROM gym_members gm JOIN workouts w ON w.user_id = gm.user_id
        WHERE gm.gym_id = g.id AND gm.role = 'member' AND gm.status = 'active' AND substr(w.workout_date, 1, 7) = ?1) AS active_last_month,
       (SELECT MAX(w.workout_date) FROM gym_members gm JOIN workouts w ON w.user_id = gm.user_id
        WHERE gm.gym_id = g.id AND gm.status = 'active') AS last_session,
       (SELECT COALESCE(SUM(amount_cents), 0) FROM setta_charges s WHERE s.gym_id = g.id AND s.status = 'pendiente') AS pending_cents
     FROM gyms g LEFT JOIN setta_contracts c ON c.gym_id = g.id
     ORDER BY CASE c.status WHEN 'activo' THEN 0 WHEN 'piloto' THEN 1 WHEN 'cancelado' THEN 3 ELSE 2 END, g.name COLLATE NOCASE`,
  ).bind(last).all();
  return json({
    lastMonth: last,
    gyms: rows.results.map((row) => ({
      id: row.id, name: row.name, createdAt: row.created_at, ownerName: row.owner_name, members: row.members, coaches: row.coaches,
      activeLastMonth: row.active_last_month, lastSession: row.last_session, pending: row.pending_cents / 100,
      contract: row.status ? serializeContract(row) : null,
    })),
  });
}

async function adminGym(env, gymId) {
  const { today } = gymCalendar();
  const current = today.slice(0, 7);
  const months = Array.from({ length: FINANCE_MONTHS }, (_, i) => monthShift(current, i - FINANCE_MONTHS + 1));
  const gym = await env.SETTA_DB.prepare(
    `SELECT g.id, g.name, g.brand_color, g.created_at,
       (SELECT u.display_name FROM gym_members gm JOIN users u ON u.id = gm.user_id
        WHERE gm.gym_id = g.id AND gm.role = 'owner' AND gm.status = 'active' ORDER BY gm.joined_at LIMIT 1) AS owner_name,
       (SELECT COUNT(*) FROM gym_members gm WHERE gm.gym_id = g.id AND gm.role = 'member' AND gm.status = 'active') AS members,
       (SELECT COUNT(*) FROM gym_members gm WHERE gm.gym_id = g.id AND gm.role = 'coach' AND gm.status = 'active') AS coaches,
       (SELECT COUNT(*) FROM gym_routines r WHERE r.gym_id = g.id) AS routines
     FROM gyms g WHERE g.id = ?`,
  ).bind(gymId).first();
  if (!gym) return json({ error: "Gimnasio no encontrado." }, 404);
  const [contract, charges, usage] = await Promise.all([
    env.SETTA_DB.prepare("SELECT * FROM setta_contracts WHERE gym_id = ?").bind(gymId).first(),
    env.SETTA_DB.prepare("SELECT * FROM setta_charges WHERE gym_id = ? ORDER BY period DESC, concept").bind(gymId).all(),
    gymUsageByMonth(env, `${months[0]}-01`, today, gymId),
  ]);
  return json({
    gym: {
      id: gym.id, name: gym.name, brandColor: gym.brand_color, createdAt: gym.created_at, ownerName: gym.owner_name,
      members: gym.members, coaches: gym.coaches, routines: gym.routines,
    },
    contract: serializeContract(contract),
    charges: charges.results.map((row) => ({ id: row.id, concept: row.concept, period: row.period, amount: row.amount_cents / 100, status: row.status, paidOn: row.paid_on })),
    months: months.map((month) => {
      const act = usage.activity.find((row) => row.ym === month);
      const joined = usage.joins.find((row) => row.ym === month);
      return {
        month, activeUsers: act?.active || 0, habit: act?.active ? act.habit / act.active : null,
        newMembers: joined?.joined || 0, activation: joined?.joined ? joined.activated / joined.joined : null,
      };
    }),
    tiers: SETTA_TIERS.map((tier) => ({ upTo: Number.isFinite(tier.upTo) ? tier.upTo : null, license: tier.license, fee: tier.fee })),
  });
}

async function listGymMembers(env, userId, gymId, params) {
  const access = await gymAccess(env, userId, gymId, { roles: GYM_STAFF });
  if (access instanceof Response) return access;
  const { limit, offset } = pageParams(params);
  const { today, weekStart, weekEnd, riskDate } = gymCalendar();
  const filter = params.get("filter");
  // ?8 narrows by name; an empty search matches everyone.
  const search = `%${String(params.get("q") || "").trim().slice(0, 60).replace(/[\\%_]/g, (character) => `\\${character}`)}%`;
  // Members at risk: the longest absent first. Everyone else: by name.
  const where = filter === "risk" ? "role = 'member' AND at_risk" : filter === "staff" ? "role IN ('owner', 'coach')" : "1";
  const order = filter === "risk" ? "COALESCE(last_date, date(joined_at)), user_id" : "display_name COLLATE NOCASE, user_id";
  const rows = await env.SETTA_DB.prepare(
    `SELECT * FROM (SELECT *, ${AT_RISK} AS at_risk FROM (${GYM_ROSTER}))
     WHERE ${where} AND display_name LIKE ?8 ESCAPE '\\'
     ORDER BY ${order} LIMIT ?6 OFFSET ?7`,
  ).bind(gymId, today, weekStart, weekEnd, riskDate, limit + 1, offset, search).all();
  const members = rows.results.slice(0, limit).map((row) => ({
    userId: row.user_id,
    displayName: row.display_name,
    role: row.role,
    joinedAt: row.joined_at,
    lastWorkoutDate: row.last_date,
    weekDays: row.week_days,
    weekGoal: row.goal,
    atRisk: row.role === "member" && Boolean(row.at_risk),
  }));
  return json({ members, nextOffset: rows.results.length > limit ? offset + limit : null });
}

const MAX_ROUTINES_PER_GYM = 50;
const MAX_ROUTINE_EXERCISES = 20;

async function listGymRoutines(env, userId, gymId) {
  const access = await gymAccess(env, userId, gymId, { roles: GYM_STAFF });
  if (access instanceof Response) return access;
  const rows = await env.SETTA_DB.prepare(
    `SELECT r.*, (SELECT COUNT(*) FROM gym_routine_assignments a
       JOIN gym_members gm ON gm.user_id = a.user_id AND gm.gym_id = r.gym_id AND gm.status = 'active'
       WHERE a.routine_id = r.id) AS assigned_count
     FROM gym_routines r WHERE r.gym_id = ? ORDER BY r.updated_at DESC, r.id DESC`,
  ).bind(gymId).all();
  return json({ routines: await withRoutineExercises(env, rows.results) });
}

async function listAssignedRoutines(env, userId) {
  const rows = await env.SETTA_DB.prepare(
    `SELECT r.*, g.name AS gym_name, a.assigned_at FROM gym_routine_assignments a
     JOIN gym_routines r ON r.id = a.routine_id
     JOIN gym_members gm ON gm.gym_id = r.gym_id AND gm.user_id = a.user_id AND gm.status = 'active'
     JOIN gyms g ON g.id = r.gym_id
     WHERE a.user_id = ?
     ORDER BY a.assigned_at DESC, r.id DESC
     LIMIT 50`,
  ).bind(userId).all();
  return json({ routines: await withRoutineExercises(env, rows.results) });
}

async function saveGymRoutine(request, env, userId, gymId, routineId) {
  const access = await gymAccess(env, userId, gymId, { roles: GYM_STAFF });
  if (access instanceof Response) return access;
  const routine = validateRoutine(await readJson(request));
  if (routine.error) return json({ error: routine.error }, 400);

  let id = routineId;
  const statements = [];
  if (id === null) {
    const count = await env.SETTA_DB.prepare("SELECT COUNT(*) AS total FROM gym_routines WHERE gym_id = ?").bind(gymId).first();
    if (count.total >= MAX_ROUTINES_PER_GYM) return json({ error: `Un gimnasio guarda hasta ${MAX_ROUTINES_PER_GYM} rutinas.` }, 409);
    id = Number(`${Date.now()}${String(crypto.getRandomValues(new Uint16Array(1))[0] % 1000).padStart(3, "0")}`);
    statements.push(env.SETTA_DB.prepare(
      "INSERT INTO gym_routines (id, gym_id, name, notes, created_by_user_id) VALUES (?, ?, ?, ?, ?)",
    ).bind(id, gymId, routine.name, routine.notes, userId));
  } else {
    const owned = await env.SETTA_DB.prepare("SELECT id FROM gym_routines WHERE id = ? AND gym_id = ?").bind(id, gymId).first();
    if (!owned) return json({ error: "Rutina no encontrada." }, 404);
    statements.push(
      env.SETTA_DB.prepare(
        "UPDATE gym_routines SET name = ?, notes = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND gym_id = ?",
      ).bind(routine.name, routine.notes, id, gymId),
      env.SETTA_DB.prepare("DELETE FROM gym_routine_exercises WHERE routine_id = ?").bind(id),
    );
  }
  routine.exercises.forEach((exercise, position) => statements.push(env.SETTA_DB.prepare(
    `INSERT INTO gym_routine_exercises (routine_id, position, exercise_slug, exercise, muscle_group, sets, reps, rir)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).bind(id, position, exercise.slug, exercise.name, exercise.group, exercise.sets, exercise.reps, exercise.rir)));
  await env.SETTA_DB.batch(statements);

  const saved = await env.SETTA_DB.prepare("SELECT *, 0 AS assigned_count FROM gym_routines WHERE id = ? AND gym_id = ?").bind(id, gymId).first();
  const [serialized] = await withRoutineExercises(env, [saved]);
  return json({ routine: serialized }, routineId === null ? 201 : 200);
}

async function deleteGymRoutine(env, userId, gymId, routineId) {
  const access = await gymAccess(env, userId, gymId, { roles: GYM_STAFF });
  if (access instanceof Response) return access;
  const result = await env.SETTA_DB.prepare("DELETE FROM gym_routines WHERE id = ? AND gym_id = ?").bind(routineId, gymId).run();
  if (!result.meta.changes) return json({ error: "Rutina no encontrada." }, 404);
  return json({ ok: true });
}

async function listRoutineAssignments(env, userId, gymId, routineId) {
  const access = await gymAccess(env, userId, gymId, { roles: GYM_STAFF });
  if (access instanceof Response) return access;
  const rows = await env.SETTA_DB.prepare(
    `SELECT a.user_id FROM gym_routine_assignments a
     JOIN gym_routines r ON r.id = a.routine_id AND r.gym_id = ?
     JOIN gym_members gm ON gm.gym_id = r.gym_id AND gm.user_id = a.user_id AND gm.status = 'active'
     WHERE a.routine_id = ?`,
  ).bind(gymId, routineId).all();
  return json({ userIds: rows.results.map((row) => row.user_id) });
}

async function updateRoutineAssignments(request, env, userId, gymId, routineId) {
  const body = await readJson(request);
  const ids = (value) => (Array.isArray(value) ? [...new Set(value.map(Number))] : []);
  const add = ids(body.add);
  const remove = ids(body.remove).filter((id) => !add.includes(id));
  if (add.length > 100 || remove.length > 100 || remove.some((id) => !Number.isSafeInteger(id))) return json({ error: "Socios inválidos." }, 400);
  // Only people of this gym can receive one of its routines.
  const access = await gymAccess(env, userId, gymId, { roles: GYM_STAFF, memberIds: add });
  if (access instanceof Response) return access;
  const routine = await env.SETTA_DB.prepare("SELECT id FROM gym_routines WHERE id = ? AND gym_id = ?").bind(routineId, gymId).first();
  if (!routine) return json({ error: "Rutina no encontrada." }, 404);

  const statements = add.map((memberId) => env.SETTA_DB.prepare(
    `INSERT INTO gym_routine_assignments (routine_id, user_id, assigned_by_user_id) VALUES (?, ?, ?)
     ON CONFLICT(routine_id, user_id) DO NOTHING`,
  ).bind(routineId, memberId, userId));
  if (remove.length) {
    statements.push(env.SETTA_DB.prepare(
      `DELETE FROM gym_routine_assignments WHERE routine_id = ? AND user_id IN (${remove.map(() => "?").join(",")})`,
    ).bind(routineId, ...remove));
  }
  if (statements.length) await env.SETTA_DB.batch(statements);
  return listRoutineAssignments(env, userId, gymId, routineId);
}

async function withRoutineExercises(env, routines) {
  if (!routines.length) return [];
  const exercises = await env.SETTA_DB.prepare(
    `SELECT * FROM gym_routine_exercises WHERE routine_id IN (${routines.map(() => "?").join(",")})
     ORDER BY routine_id, position`,
  ).bind(...routines.map((routine) => routine.id)).all();
  const grouped = new Map();
  for (const row of exercises.results) {
    if (!grouped.has(row.routine_id)) grouped.set(row.routine_id, []);
    grouped.get(row.routine_id).push({
      exerciseSlug: row.exercise_slug,
      exercise: row.exercise,
      muscleGroup: row.muscle_group,
      sets: row.sets,
      reps: row.reps,
      rir: row.rir,
    });
  }
  return routines.map((row) => ({
    id: row.id,
    gymId: row.gym_id,
    gymName: row.gym_name ?? null,
    name: row.name,
    notes: row.notes,
    exercises: grouped.get(row.id) || [],
    assignedCount: row.assigned_count ?? null,
    assignedAt: row.assigned_at ?? null,
    updatedAt: row.updated_at,
  }));
}

function validateRoutine(body) {
  const routine = {
    name: String(body.name ?? "").replace(/\s+/g, " ").trim(),
    notes: String(body.notes ?? "").trim(),
    exercises: Array.isArray(body.exercises) ? body.exercises.map((item) => {
      const entry = exerciseBySlug.get(String(item?.exerciseSlug || ""));
      return { slug: entry?.slug, name: entry?.name, group: entry?.group, sets: Number(item?.sets), reps: Number(item?.reps), rir: Number(item?.rir) };
    }) : [],
  };
  if (!routine.name || routine.name.length > 100) routine.error = "El nombre de la rutina debe tener entre 1 y 100 caracteres.";
  else if (routine.notes.length > 500) routine.error = "Las indicaciones admiten hasta 500 caracteres.";
  else if (!routine.exercises.length || routine.exercises.length > MAX_ROUTINE_EXERCISES) routine.error = `Una rutina lleva entre 1 y ${MAX_ROUTINE_EXERCISES} ejercicios.`;
  else if (routine.exercises.some((exercise) => !exercise.slug)) routine.error = "Elige cada ejercicio de la lista del catálogo.";
  else if (routine.exercises.some((exercise) => !integerIn(exercise.sets, 1, 10) || !integerIn(exercise.reps, 1, 50) || !numberIn(exercise.rir, 0, 5))) {
    routine.error = "Revisa las series (1 a 10), las repeticiones (1 a 50) y el RIR (0 a 5).";
  }
  return routine;
}

async function gymResponse(env, userId, gymId, status = 200) {
  const row = await env.SETTA_DB.prepare(
    `SELECT g.*, gm.role, gm.joined_at FROM gym_members gm
     JOIN gyms g ON g.id = gm.gym_id
     WHERE gm.gym_id = ? AND gm.user_id = ? AND gm.status = 'active'`,
  ).bind(gymId, userId).first();
  if (!row) return json({ error: "Gimnasio no encontrado." }, 404);
  return json({ gym: serializeGym(row) }, status);
}

async function hasAnotherOwner(env, gymId, userId) {
  const other = await env.SETTA_DB.prepare(
    `SELECT 1 FROM gym_members
     WHERE gym_id = ? AND user_id != ? AND role = 'owner' AND status = 'active' LIMIT 1`,
  ).bind(gymId, userId).first();
  return Boolean(other);
}

function pageParams(params) {
  const limit = Math.min(50, Math.max(1, Number.parseInt(params.get("limit"), 10) || 25));
  const offset = Math.min(100_000, Math.max(0, Number.parseInt(params.get("offset"), 10) || 0));
  return { limit, offset };
}

function validateGym(body) {
  const gym = {
    name: String(body.name ?? "").replace(/\s+/g, " ").trim(),
    brandColor: body.brandColor == null || body.brandColor === "" ? null : String(body.brandColor).trim().toLowerCase(),
  };
  if (gym.name.length < 2 || gym.name.length > 60) gym.error = "El nombre del gimnasio debe tener entre 2 y 60 caracteres.";
  else if (gym.brandColor !== null && !/^#[0-9a-f]{6}$/.test(gym.brandColor)) gym.error = "El color debe ser un código como #ff9d2e.";
  return gym;
}

function serializeGym(row) {
  const staff = GYM_STAFF.includes(row.role);
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    brandColor: row.brand_color,
    role: row.role,
    joinedAt: row.joined_at,
    // Only the people who invite see the code.
    inviteCode: staff ? row.invite_code : null,
  };
}

function inviteCode() {
  return Array.from(crypto.getRandomValues(new Uint8Array(8)), (byte) => INVITE_ALPHABET[byte & 31]).join("");
}

function normalizeInviteCode(value) {
  const code = String(value || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  return code.length === 8 && [...code].every((character) => INVITE_ALPHABET.includes(character)) ? code : "";
}

function slugify(value) {
  return String(value || "")
    .normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")
    .slice(0, 60);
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
    weightUnit: String(body.weightUnit || "kg"),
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
  else if (!["kg", "lb"].includes(profile.weightUnit)) profile.error = "Unidad de peso inválida.";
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
      exerciseSlug: resolveExerciseSlug(set.exerciseSlug, set.exercise),
      muscleGroup: String(set.muscleGroup || "").trim(),
      weight: set.weight == null || set.weight === "" ? NaN : Number(set.weight),
      reps: set.reps == null || set.reps === "" ? NaN : Number(set.reps),
      rir: set.rir == null || set.rir === "" ? NaN : Number(set.rir),
    })) : [],
  };

  if (!workout.name || !/^\d{4}-\d{2}-\d{2}$/.test(workout.workoutDate)) workout.error = "Nombre o fecha inválidos.";
  else if (!Number.isInteger(workout.durationMinutes) || workout.durationMinutes < 1) workout.error = "Duración inválida.";
  else if (!workout.sets.length) workout.error = "Registra al menos una serie.";
  else if (workout.sets.some((set) => !set.exercise || !set.muscleGroup || !Number.isFinite(set.weight) || set.weight < 0 || set.weight > 2000 || !Number.isInteger(set.reps) || set.reps < 1 || !Number.isFinite(set.rir) || set.rir < 0 || set.rir > 5)) workout.error = "Hay una serie incompleta o inválida.";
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
    weightUnit: row.weight_unit || "kg",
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

// The catalog lives in public/exercises.json, so adding an exercise or an alias
// is a code change and needs no migration. Sets saved before the catalog have
// no slug stored and are matched by name when they are read.
const exerciseSlugs = new Set();
const exerciseSlugByKey = new Map();
const exerciseBySlug = new Map();
for (const item of exerciseCatalog) {
  exerciseSlugs.add(item.slug);
  exerciseBySlug.set(item.slug, item);
  for (const label of [item.name, ...item.aliases]) {
    const key = exerciseKey(label);
    if (key && !exerciseSlugByKey.has(key)) exerciseSlugByKey.set(key, item.slug);
  }
}

// Keep in sync with exerciseKey() in public/app.js.
function exerciseKey(value) {
  return String(value || "")
    .normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .filter((word) => word && !["de", "del", "con", "en", "la", "el", "los", "las", "a", "al", "para", "por", "y"].includes(word))
    .map((word) => (word.length <= 3 ? word : /[nlrd]es$/.test(word) ? word.slice(0, -2) : word.endsWith("s") ? word.slice(0, -1) : word))
    .join(" ");
}

function resolveExerciseSlug(slug, name) {
  if (typeof slug === "string" && exerciseSlugs.has(slug)) return slug;
  return exerciseSlugByKey.get(exerciseKey(name)) || null;
}

function serializeSet(row) {
  return {
    id: row.id,
    exercise: row.exercise,
    exerciseSlug: row.exercise_slug || resolveExerciseSlug(null, row.exercise),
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
