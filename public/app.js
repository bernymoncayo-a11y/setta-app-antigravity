const app = document.querySelector("#app");
const toastNode = document.querySelector("#toast");
const tabs = [
  ["dashboard", "Panel", "home"],
  ["train", "Entrenar", "dumbbell"],
  ["progress", "Progreso", "trend"],
  ["history", "Historial", "list"],
];
const GYM_TAB = ["gym", "Gimnasio", "users"];

// SETTA's own team only sees the administration of the business.
const ADMIN_TABS = [
  ["admin-summary", "Resumen", "home"],
  ["admin-forecast", "Proyección", "trend"],
  ["admin-gyms", "Gimnasios", "users"],
  ["admin-charges", "Cobros", "list"],
  ["admin-costs", "Costos", "target"],
];

function isAdmin() {
  return Boolean(state.user?.isAdmin);
}

// The owner and the coaches of the active gym get a fifth tab with its panel.
function appTabs() {
  if (isAdmin()) return ADMIN_TABS;
  return isStaff(activeGym()) ? [...tabs, GYM_TAB] : tabs;
}

const iconPaths = {
  home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5.5 9.5V20a1 1 0 0 0 1 1H10v-6h4v6h3.5a1 1 0 0 0 1-1V9.5"/>',
  dumbbell: '<rect x="2.5" y="9" width="3" height="6" rx="1"/><rect x="5.5" y="6.5" width="3" height="11" rx="1"/><rect x="15.5" y="6.5" width="3" height="11" rx="1"/><rect x="18.5" y="9" width="3" height="6" rx="1"/><path d="M8.5 12h7"/>',
  trend: '<path d="m3 17 6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
  list: '<path d="M8.5 6H21M8.5 12H21M8.5 18H21M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  "chevron-left": '<path d="m15 5-7 7 7 7"/>',
  "chevron-right": '<path d="m9 5 7 7-7 7"/>',
  "arrow-left": '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  "arrow-right": '<path d="M5 12h14M13 6l6 6-6 6"/>',
  "arrow-up-right": '<path d="M7 17 17 7M8 7h9v9"/>',
  pencil: '<path d="M4 20h4L19 9a2.1 2.1 0 0 0-3-3L5 17l-1 3Z"/><path d="m14 7 3 3"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/>',
  flame: '<path d="M12 3c1 3.5 5 5.2 5 10a5 5 0 0 1-10 0c0-1.7.7-3 1.6-4 .3 1.6 1.2 2.4 2 2.6C10 9.5 10.5 6 12 3Z"/>',
  target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r=".9" fill="currentColor"/>',
  sparkles: '<path d="m12 4 1.6 4.4L18 10l-4.4 1.6L12 16l-1.6-4.4L6 10l4.4-1.6L12 4Z"/><path d="m18.5 15.5.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7.7-1.8Z"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18.5 14a6.5 6.5 0 0 1 3 6"/>',
  copy: '<rect x="8.5" y="8.5" width="12" height="12" rx="2"/><path d="M15.5 8.5V5.5a2 2 0 0 0-2-2h-8a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h3"/>',
  share: '<path d="M12 15V3.5M7.5 8 12 3.5 16.5 8"/><path d="M5 12v7a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19v-7"/>',
  timer: '<circle cx="12" cy="13.5" r="7.5"/><path d="M12 9.5v4l2.5 2M9.5 2.5h5M18.5 6.5 20 5"/>',
  "arrow-up": '<path d="M12 19V5M6 11l6-6 6 6"/>',
  "arrow-down": '<path d="M12 5v14M6 13l6 6 6-6"/>',
  flag: '<path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/>',
  minus: '<path d="M5 12h14"/>',
  stop: '<rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor" stroke="none"/>',
  refresh: '<path d="M20 11a8 8 0 0 0-14.5-4.5L4 8M4 3.5V8h4.5"/><path d="M4 13a8 8 0 0 0 14.5 4.5L20 16M20 20.5V16h-4.5"/>',
};

function icon(name) {
  return `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${iconPaths[name]}</svg>`;
}

const state = {
  loading: true,
  user: null,
  profile: null,
  workouts: [],
  // History comes in pages, newest first: the cursor of the next older page
  // (null once everything is loaded) and the best marks of what is not loaded.
  workoutsCursor: null,
  olderBests: {},
  workoutsLoading: false,
  tab: "dashboard",
  progressRoutine: null,
  progressSessionId: null,
  progressExercise: null,
  suggestOpen: false,
  calendarMonth: today().slice(0, 7),
  calendarSelectedDate: today(),
  calendarDirection: "none",
  pendingDeleteId: null,
  migrationToken: new URLSearchParams(location.search).get("sites_migration"),
  // ?reset=TOKEN from the recovery mail, whether this deployment can send
  // that mail, and the address the last one was asked for.
  resetToken: new URLSearchParams(location.search).get("reset"),
  recovery: false,
  forgotSentTo: null,
  // Gyms the user belongs to, and the one whose panel and brand are shown.
  gyms: [],
  gymId: null,
  // ?gym=CODE from an invite link or QR, and the gym it names.
  gymInvite: { code: normalizeInviteCode(new URLSearchParams(location.search).get("gym")), preview: null },
  gymForm: { code: "", name: "" },
  gymMembers: { key: null, items: [], nextOffset: 0, loading: false, error: false },
  gymPanel: { key: null, data: null, loading: false, error: false, loadedAt: 0 },
  gymFilter: "risk",
  gymRoutines: { key: null, items: [], loading: false, error: false },
  // The owner's finance view: the scorecard, churn, payments and costs.
  gymView: "panel",
  finance: { key: null, data: null, loading: false, error: false, loadedAt: 0 },
  payDraft: null,
  expenseDraft: null,
  brandDraft: null,
  // The routine template being edited in the gym tab, and its open suggestions.
  routineDraft: null,
  routineSuggest: null,
  routineDeleteId: null,
  // The sheet that assigns a routine to members.
  gymAssign: null,
  // Routines the member's coaches assigned to them.
  assignedRoutines: [],
  gymMemberId: null,
  gymRoleDraft: null,
  gymLeaveId: null,
  paymentDeleteId: null,
  // SETTA administration: the business overview, the gyms, charges and costs.
  admin: emptyAdmin(),
  authMode: "login",
  modal: null,
  coachEnabled: false,
  coachMode: "rules",
  coach: { ...freshChat(), insights: null, insightsAt: 0, insightsLoading: false },
  tutorialStep: 0,
  tutorialSnapshot: null,
  profileStep: 0,
  profileEditing: false,
  profileDraft: null,
  train: null,
};
state.train = emptyTrain();

function emptyTrain() {
  return {
    stage: "choose",
    editingIds: [],
    name: "Push Day",
    workoutDate: today(),
    durationMinutes: "60",
    muscleGroup: "Pecho",
    exerciseCount: 4,
    notes: "",
    activeExercise: 0,
    readiness: null,
    routine: null,
    saveToken: makeToken(),
    // The unit its weights are typed in; drafts from before it was added are kilograms.
    unit: weightUnit(),
    exercises: Array.from({ length: 4 }, () => blankExercise("Pecho")),
  };
}

function blankExercise(muscleGroup = "Pecho") {
  return { exercise: "", muscleGroup, sets: [{ weight: "", reps: "", rir: "2" }] };
}

function makeToken() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function today() {
  const date = new Date();
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function formatDate(value) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("es-EC", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${value}T12:00:00Z`));
}

function formatNumber(value) {
  return new Intl.NumberFormat("es-EC", { maximumFractionDigits: 2 }).format(Number(value || 0));
}

// Exercise catalog (public/exercises.json). A set is tied to a catalog entry by
// its slug; a name the catalog does not know keeps working as free text.
const catalog = { items: [], bySlug: new Map(), slugByKey: new Map() };

async function loadCatalog() {
  try {
    const response = await fetch("/exercises.json");
    if (!response.ok) return;
    catalog.items = await response.json();
    for (const item of catalog.items) {
      catalog.bySlug.set(item.slug, item);
      item.keys = [item.name, ...item.aliases].map(exerciseKey);
      for (const key of item.keys) if (!catalog.slugByKey.has(key)) catalog.slugByKey.set(key, item.slug);
    }
  } catch {
    // Without the catalog every exercise is free text, as before.
  }
}

// Keep in sync with exerciseKey() in src/worker.js.
function exerciseKey(value) {
  return String(value || "")
    .normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .filter((word) => word && !["de", "del", "con", "en", "la", "el", "los", "las", "a", "al", "para", "por", "y"].includes(word))
    .map((word) => (word.length <= 3 ? word : /[nlrd]es$/.test(word) ? word.slice(0, -2) : word.endsWith("s") ? word.slice(0, -1) : word))
    .join(" ");
}

// Identity of an exercise across sessions: its catalog slug, or its normalized name.
function exerciseIdentity(slug, name) {
  const known = slug && catalog.bySlug.has(slug) ? slug : catalog.slugByKey.get(exerciseKey(name));
  return known || `name:${exerciseKey(name)}`;
}

function exerciseSuggestions(text) {
  const words = exerciseKey(text).split(" ").filter(Boolean);
  if (!words.length || text.trim().length < 2) return [];
  const matches = [];
  for (const item of catalog.items) {
    const hit = item.keys.findIndex((key) => words.every((word) => key.split(" ").some((part) => part.startsWith(word))));
    if (hit !== -1) matches.push({ item, rank: hit === 0 ? 0 : 1 });
  }
  return matches.sort((a, b) => a.rank - b.rank).slice(0, 5).map((match) => match.item);
}

function estimate1rm(weight, reps) {
  return reps <= 1 ? weight : weight * (1 + Math.min(reps, 12) / 30);
}

// Per-exercise history, oldest session first, built once per workouts list.
const historyCache = { source: null, value: null };
function exerciseHistory() {
  if (historyCache.source === state.workouts) return historyCache.value;
  const history = new Map();
  for (const workout of [...state.workouts].reverse()) {
    const sessions = new Map();
    for (const set of workout.sets || []) {
      const key = exerciseIdentity(set.exerciseSlug, set.exercise);
      if (!sessions.has(key)) sessions.set(key, { id: workout.id, date: workout.workoutDate, name: set.exercise, group: set.muscleGroup, sets: [] });
      sessions.get(key).sets.push({ weight: Number(set.weight), reps: Number(set.reps), rir: Number(set.rir) });
    }
    for (const [key, session] of sessions) {
      const entry = catalog.bySlug.get(key);
      if (!history.has(key)) history.set(key, { key, sessions: [] });
      // A free-text exercise shows the name it was last typed with.
      Object.assign(history.get(key), { name: entry?.name || session.name, group: entry?.group || session.group });
      session.topWeight = Math.max(...session.sets.map((set) => set.weight));
      session.topReps = Math.max(...session.sets.map((set) => set.reps));
      session.best1rm = Math.max(...session.sets.map((set) => estimate1rm(set.weight, set.reps)));
      history.get(key).sessions.push(session);
    }
  }
  historyCache.source = state.workouts;
  historyCache.value = history;
  return history;
}

// Coach: what to aim for today on one exercise, from how its last session went.
// Double progression steered by RIR: easy sets move up, sets taken to the limit
// repeat, and a day with low readiness never progresses.
// The weights of lastSets come in kilograms and the plan returns them in unit:
// in kilograms it adds 2,5 kg from 20 kg and 1 kg below; in pounds, 5 lb from
// 45 lb and 2,5 lb below.
function coachPlan(lastSets, hold = false, target = null, unit = weightUnit()) {
  const sets = lastSets.map((set) => ({ weight: fromKg(set.weight, unit), reps: Number(set.reps), rir: Number(set.rir) }));
  const averageRir = sets.reduce((sum, set) => sum + set.rir, 0) / sets.length;
  const loaded = sets.some((set) => set.weight > 0);
  const [threshold, big, small] = unit === "lb" ? [45, 5, 2.5] : [20, 2.5, 1];
  const heavier = (weight) => (weight > 0 ? Math.round((weight + (weight >= threshold ? big : small)) * 100) / 100 : 0);
  // A routine from the gym's coach fixes sets, reps and RIR; only the weight
  // moves: up when every set reached the reps with at least one more rep in
  // reserve than asked.
  if (target) {
    const top = Math.max(...sets.map((set) => set.weight));
    const room = loaded && sets.every((set) => set.reps >= target.reps) && averageRir >= target.rir + 1;
    const move = !hold && room ? "load" : "hold";
    const reason = hold ? "Hoy mantenemos el peso: llegas con poca energía, recuperación o una molestia."
      : room ? "La última vez completaste las repeticiones con margen. Sube el peso."
      : averageRir <= 1 ? "La última vez quedaste al límite. Repite el peso."
      : "Repite el peso hasta completar las repeticiones con margen.";
    return { move, reason, sets: Array.from({ length: target.sets }, () => ({ weight: move === "load" ? heavier(top) : top, reps: target.reps, rir: target.rir })) };
  }
  if (hold) return { move: "hold", reason: "Hoy mantenemos la carga: llegas con poca energía, recuperación o una molestia.", sets };
  if (averageRir <= 1) return { move: "hold", reason: "La última vez quedaste al límite. Repite peso y repeticiones buscando RIR 1–2.", sets };
  if (loaded && averageRir >= 4) return { move: "load", reason: "Te sobraron 4 o más repeticiones. Sube el peso.", sets: sets.map((set) => ({ ...set, weight: heavier(set.weight) })) };
  if (loaded && sets.every((set) => set.reps >= 12)) return { move: "load", reason: "Ya llegas a 12 repeticiones en todas las series. Sube el peso y vuelve a 8.", sets: sets.map((set) => ({ ...set, weight: heavier(set.weight), reps: 8 })) };
  return { move: "reps", reason: "Quedaste en zona. Suma una repetición por serie.", sets: sets.map((set) => ({ ...set, reps: set.reps + 1 })) };
}

// QR code (byte mode, error correction M, versions 1 to 10) drawn as an SVG
// path, so the gym invite works under the CSP without an outside script.
// Per version: EC codewords per block, then blocks and data codewords of each group.
const QR_BLOCKS = [null, [10, 1, 16, 0, 0], [16, 1, 28, 0, 0], [26, 1, 44, 0, 0], [18, 2, 32, 0, 0], [24, 2, 43, 0, 0], [16, 4, 27, 0, 0], [18, 4, 31, 0, 0], [22, 2, 38, 2, 39], [22, 3, 36, 2, 37], [26, 4, 43, 1, 44]];
const QR_ALIGN = [null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];

function qrMatrix(text) {
  const bytes = [...new TextEncoder().encode(text)];
  const capacity = (version) => QR_BLOCKS[version][1] * QR_BLOCKS[version][2] + QR_BLOCKS[version][3] * QR_BLOCKS[version][4];
  let version = 1;
  while (version <= 10 && 4 + (version < 10 ? 8 : 16) + bytes.length * 8 > capacity(version) * 8) version += 1;
  if (version > 10) return null;
  const [ecLength, blocks1, data1, blocks2, data2] = QR_BLOCKS[version];

  const bits = [];
  const push = (value, length) => { for (let index = length - 1; index >= 0; index -= 1) bits.push((value >>> index) & 1); };
  push(4, 4);
  push(bytes.length, version < 10 ? 8 : 16);
  bytes.forEach((byte) => push(byte, 8));
  push(0, Math.min(4, capacity(version) * 8 - bits.length));
  while (bits.length % 8) bits.push(0);
  const data = [];
  for (let index = 0; index < bits.length; index += 8) data.push(bits.slice(index, index + 8).reduce((byte, bit) => (byte << 1) | bit, 0));
  for (let pad = 0xec; data.length < capacity(version); pad ^= 0xec ^ 0x11) data.push(pad);

  // Reed–Solomon over GF(256).
  const exp = [];
  const log = [];
  for (let index = 0, value = 1; index < 255; index += 1) {
    exp[index] = value;
    log[value] = index;
    value <<= 1;
    if (value & 256) value ^= 0x11d;
  }
  const multiply = (a, b) => (a && b ? exp[(log[a] + log[b]) % 255] : 0);
  let generator = [1];
  for (let index = 0; index < ecLength; index += 1) {
    const next = new Array(generator.length + 1).fill(0);
    generator.forEach((coefficient, position) => { next[position] ^= coefficient; next[position + 1] ^= multiply(coefficient, exp[index]); });
    generator = next;
  }
  const correction = (block) => {
    const remainder = new Array(ecLength).fill(0);
    for (const byte of block) {
      const factor = byte ^ remainder.shift();
      remainder.push(0);
      for (let index = 0; index < ecLength; index += 1) remainder[index] ^= multiply(generator[index + 1], factor);
    }
    return remainder;
  };
  const dataBlocks = [];
  for (let index = 0, offset = 0; index < blocks1 + blocks2; index += 1) {
    const length = index < blocks1 ? data1 : data2;
    dataBlocks.push(data.slice(offset, offset + length));
    offset += length;
  }
  const ecBlocks = dataBlocks.map(correction);
  const codewords = [];
  for (let index = 0; index < Math.max(data1, data2); index += 1) dataBlocks.forEach((block) => { if (index < block.length) codewords.push(block[index]); });
  for (let index = 0; index < ecLength; index += 1) ecBlocks.forEach((block) => codewords.push(block[index]));

  const size = version * 4 + 17;
  const modules = Array.from({ length: size }, () => new Array(size).fill(false));
  const reserved = Array.from({ length: size }, () => new Array(size).fill(false));
  const set = (row, column, dark) => { modules[row][column] = dark; reserved[row][column] = true; };
  for (const [top, left] of [[0, 0], [0, size - 7], [size - 7, 0]]) {
    for (let row = -1; row <= 7; row += 1) {
      for (let column = -1; column <= 7; column += 1) {
        if (top + row < 0 || left + column < 0 || top + row >= size || left + column >= size) continue;
        const ring = Math.max(Math.abs(row - 3), Math.abs(column - 3));
        set(top + row, left + column, ring !== 2 && ring !== 4);
      }
    }
  }
  for (let index = 8; index < size - 8; index += 1) {
    set(6, index, index % 2 === 0);
    set(index, 6, index % 2 === 0);
  }
  const align = QR_ALIGN[version];
  const last = align.length - 1;
  align.forEach((row, i) => align.forEach((column, j) => {
    if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) return;
    for (let dr = -2; dr <= 2; dr += 1) for (let dc = -2; dc <= 2; dc += 1) set(row + dr, column + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
  }));
  const drawFormat = (mask) => {
    let remainder = mask;
    for (let index = 0; index < 10; index += 1) remainder = (remainder << 1) ^ ((remainder >>> 9) * 0x537);
    const format = ((mask << 10) | remainder) ^ 0x5412;
    const bit = (index) => ((format >>> index) & 1) === 1;
    for (let index = 0; index <= 5; index += 1) set(index, 8, bit(index));
    set(7, 8, bit(6));
    set(8, 8, bit(7));
    set(8, 7, bit(8));
    for (let index = 9; index < 15; index += 1) set(8, 14 - index, bit(index));
    for (let index = 0; index < 8; index += 1) set(8, size - 1 - index, bit(index));
    for (let index = 8; index < 15; index += 1) set(size - 15 + index, 8, bit(index));
    set(size - 8, 8, true);
  };
  drawFormat(0);
  if (version >= 7) {
    let remainder = version;
    for (let index = 0; index < 12; index += 1) remainder = (remainder << 1) ^ ((remainder >>> 11) * 0x1f25);
    const info = (version << 12) | remainder;
    for (let index = 0; index < 18; index += 1) {
      const dark = ((info >>> index) & 1) === 1;
      set(Math.floor(index / 3), size - 11 + (index % 3), dark);
      set(size - 11 + (index % 3), Math.floor(index / 3), dark);
    }
  }
  let bitIndex = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let step = 0; step < size; step += 1) {
      for (let offset = 0; offset < 2; offset += 1) {
        const column = right - offset;
        const row = ((right + 1) & 2) === 0 ? size - 1 - step : step;
        if (reserved[row][column]) continue;
        modules[row][column] = bitIndex < codewords.length * 8 && ((codewords[bitIndex >>> 3] >>> (7 - (bitIndex & 7))) & 1) === 1;
        bitIndex += 1;
      }
    }
  }

  const masks = [
    (row, column) => (row + column) % 2 === 0,
    (row) => row % 2 === 0,
    (row, column) => column % 3 === 0,
    (row, column) => (row + column) % 3 === 0,
    (row, column) => (Math.floor(row / 2) + Math.floor(column / 3)) % 2 === 0,
    (row, column) => ((row * column) % 2) + ((row * column) % 3) === 0,
    (row, column) => (((row * column) % 2) + ((row * column) % 3)) % 2 === 0,
    (row, column) => (((row + column) % 2) + ((row * column) % 3)) % 2 === 0,
  ];
  const base = modules.map((row) => [...row]);
  let best = null;
  masks.forEach((mask, maskIndex) => {
    for (let row = 0; row < size; row += 1) {
      for (let column = 0; column < size; column += 1) modules[row][column] = reserved[row][column] ? modules[row][column] : base[row][column] !== mask(row, column);
    }
    drawFormat(maskIndex);
    const score = qrPenalty(modules);
    if (!best || score < best.score) best = { score, modules: modules.map((row) => [...row]) };
  });
  return best.modules;
}

// Standard mask penalty: long runs, 2×2 blocks, finder look-alikes and balance.
function qrPenalty(modules) {
  const size = modules.length;
  let score = 0;
  let dark = 0;
  const lines = [...modules, ...modules.map((_, column) => modules.map((row) => row[column]))];
  for (const line of lines) {
    let run = 1;
    for (let index = 1; index <= size; index += 1) {
      if (index < size && line[index] === line[index - 1]) run += 1;
      else { if (run >= 5) score += run - 2; run = 1; }
    }
    const text = line.map(Number).join("");
    score += 40 * ((text.match(/(?=10111010000|00001011101)/g) || []).length);
  }
  for (let row = 0; row < size; row += 1) {
    for (let column = 0; column < size; column += 1) {
      if (modules[row][column]) dark += 1;
      if (row && column && modules[row][column] === modules[row - 1][column] && modules[row][column] === modules[row][column - 1] && modules[row][column] === modules[row - 1][column - 1]) score += 3;
    }
  }
  return score + 10 * Math.floor(Math.abs((dark * 100) / (size * size) - 50) / 5);
}

function qrSvg(text, label) {
  const matrix = qrMatrix(text);
  if (!matrix) return "";
  const quiet = 4;
  const total = matrix.length + quiet * 2;
  let path = "";
  matrix.forEach((row, y) => row.forEach((dark, x) => { if (dark) path += `M${x + quiet} ${y + quiet}h1v1h-1z`; }));
  return `<svg class="qr" viewBox="0 0 ${total} ${total}" role="img" aria-label="${escapeHtml(label)}" shape-rendering="crispEdges"><rect width="${total}" height="${total}" fill="#fff"/><path d="${path}" fill="#000"/></svg>`;
}

function parseWeight(value) {
  const raw = String(value ?? "").trim().replace(",", ".");
  if (!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(raw)) return null;
  const number = Number(raw);
  return Number.isFinite(number) && number >= 0 && number <= 2000 ? number : null;
}

// Weights. The database keeps kilograms; a member who prefers pounds types and
// reads pounds, converted here on input and display.
const KG_PER_LB = 0.45359237;

function weightUnit() {
  return state.profile?.weightUnit === "lb" ? "lb" : "kg";
}

// Kilograms in the given unit, rounded so a weight typed in pounds reads back
// exactly as it was typed.
function fromKg(kg, unit = weightUnit()) {
  return Math.round((unit === "lb" ? Number(kg) / KG_PER_LB : Number(kg)) * 100) / 100;
}

function toKg(value, unit = weightUnit()) {
  return unit === "lb" ? Number(value) * KG_PER_LB : Number(value);
}

function formatWeight(kg, unit = weightUnit(), digits = 2) {
  const factor = 10 ** digits;
  return `${formatNumber(Math.round(fromKg(kg, unit) * factor) / factor)} ${unit}`;
}

// A set as the editor holds it: text in the session's unit.
function setInput(set, unit) {
  return { weight: String(fromKg(set.weight, unit)), reps: String(set.reps), rir: String(set.rir) };
}

function brandMark(extraClass = "") {
  return `<span class="brand-mark ${extraClass}" aria-hidden="true"><img src="/ventor-mark.png" alt="" /></span>`;
}

function brandLockup() {
  return `<div class="brand-lockup" aria-label="VENTOR · SETTA Training">
    ${brandMark("brand-lockup-mark")}
    <span class="brand-divider" aria-hidden="true"></span>
    <span class="brand-word">VENTOR<small>SETTA TRAINING</small></span>
  </div>`;
}

function splashBrand() {
  return `<div class="splash-lockup" aria-label="SETTA by VENTOR">
    ${brandMark("splash-mark")}
    <span class="splash-word"><strong>SETTA</strong><small>BY VENTOR</small></span>
  </div>`;
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    credentials: "same-origin",
    ...options,
    headers: options.body ? { "Content-Type": "application/json", ...(options.headers || {}) } : options.headers,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(data.error || "No se pudo completar la solicitud."), { data });
  return data;
}

function toast(message, type = "success") {
  toastNode.textContent = message;
  toastNode.className = `toast ${type} show`;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { toastNode.className = "toast"; }, 3200);
}

// Rendering patches the live DOM instead of replacing it, so focus, scroll
// position, CSS transitions and running animations survive every render.
// - data-key: identity. A node whose key changes is replaced, which replays its
//   entry animation; an unkeyed node is reused in place.
// - data-style: inline styles applied through the CSSOM, never as a style
//   attribute. A style attribute belongs to whichever script set it.
// - data-exit: the node plays an exit animation before it is removed.
const EXIT_MS = 240;
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");

function patch(root, html) {
  const template = document.createElement("template");
  template.innerHTML = html;
  const walker = document.createTreeWalker(template.content, NodeFilter.SHOW_TEXT);
  const indentation = [];
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (node.parentNode.nodeName !== "TEXTAREA" && /^\s*\n\s*$/.test(node.nodeValue)) indentation.push(node);
  }
  indentation.forEach((node) => node.remove());
  morphChildren(root, template.content);
}

function keyOf(node) {
  return node.nodeType === 1 ? node.getAttribute("data-key") : null;
}

function isLeaving(node) {
  return node.nodeType === 1 && node.classList.contains("is-leaving");
}

function reusable(current, next) {
  return current.nodeType === next.nodeType && current.nodeName === next.nodeName && !keyOf(current);
}

function morphChildren(from, to) {
  const keyed = new Map();
  for (const child of from.children) {
    const key = keyOf(child);
    if (key && !isLeaving(child)) keyed.set(key, child);
  }
  let cursor = from.firstChild;
  for (const next of [...to.childNodes]) {
    while (cursor && isLeaving(cursor)) cursor = cursor.nextSibling;
    const key = keyOf(next);
    let match = null;
    if (key) match = keyed.get(key) || null;
    else if (cursor && reusable(cursor, next)) match = cursor;
    else if (next.nodeType === 1) {
      for (let node = cursor?.nextSibling; node && !match; node = node.nextSibling) {
        if (!isLeaving(node) && reusable(node, next)) match = node;
      }
    }
    if (!match) {
      from.insertBefore(next, cursor);
      applyDataStyles(next);
      continue;
    }
    if (key) keyed.delete(key);
    if (match === cursor) cursor = cursor.nextSibling;
    else from.insertBefore(match, cursor);
    morphNode(match, next);
  }
  while (cursor) {
    const stale = cursor;
    cursor = cursor.nextSibling;
    if (!isLeaving(stale)) discard(stale);
  }
}

function morphNode(from, to) {
  if (from.nodeType !== 1) {
    if (from.nodeValue !== to.nodeValue) from.nodeValue = to.nodeValue;
    return;
  }
  const previousStyle = from.getAttribute("data-style");
  const nextStyle = to.getAttribute("data-style");
  for (const { name, value } of [...to.attributes]) {
    if (from.getAttribute(name) !== value) from.setAttribute(name, value);
  }
  for (const { name } of [...from.attributes]) {
    if (name !== "style" && !to.hasAttribute(name)) from.removeAttribute(name);
  }
  if (nextStyle !== previousStyle) setInlineStyle(from, nextStyle);

  if (from.nodeName === "TEXTAREA") {
    if (from.value !== to.value) from.value = to.value;
    return;
  }
  // Only inputs that render a value are controlled by state.
  if (from.nodeName === "INPUT" && to.hasAttribute("value") && from.value !== to.getAttribute("value")) {
    from.value = to.getAttribute("value");
  }
  morphChildren(from, to);
  if (from.nodeName === "SELECT") {
    const selected = to.querySelector("option[selected]") || to.options[0];
    if (selected && from.value !== selected.value) from.value = selected.value;
  }
}

function applyDataStyles(node) {
  if (node.nodeType !== 1) return;
  if (node.hasAttribute("data-style")) setInlineStyle(node, node.getAttribute("data-style"));
  node.querySelectorAll("[data-style]").forEach((element) => setInlineStyle(element, element.getAttribute("data-style")));
}

// setProperty() is allowed by a Content-Security-Policy without 'unsafe-inline'.
function setInlineStyle(element, css) {
  element.removeAttribute("style");
  for (const declaration of (css || "").split(";")) {
    const colon = declaration.indexOf(":");
    if (colon > 0) element.style.setProperty(declaration.slice(0, colon).trim(), declaration.slice(colon + 1).trim());
  }
}

function discard(node) {
  const exit = node.nodeType === 1 && !reduceMotion.matches ? node.getAttribute("data-exit") : null;
  if (exit === null) {
    node.remove();
    return;
  }
  node.classList.add("is-leaving");
  node.inert = true;
  if (exit !== "collapse") {
    setTimeout(() => node.remove(), EXIT_MS);
    return;
  }
  const gap = parseFloat(getComputedStyle(node.parentNode).rowGap) || 0;
  const collapse = node.animate(
    [
      { height: `${node.offsetHeight}px`, opacity: 1 },
      { height: "0px", paddingBlock: "0px", borderBlockWidth: "0px", marginBottom: `${-gap}px`, opacity: 0 },
    ],
    { duration: EXIT_MS, easing: "cubic-bezier(.22, 1, .36, 1)" },
  );
  collapse.onfinish = collapse.oncancel = () => node.remove();
}

async function boot() {
  const splashStartedAt = performance.now();
  installEvents();
  render();
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("/service-worker.js").catch(() => {});
  }
  const catalogReady = loadCatalog();
  const invitePreview = loadInvitePreview();
  try {
    const me = await api("/api/auth/me").catch((error) => error.data || {});
    state.recovery = Boolean(me.passwordRecovery);
    state.coachEnabled = Boolean(me.coach);
    state.coachMode = me.coachMode === "ai" ? "ai" : "rules";
    // A recovery link goes first: it asks for the new password even when this
    // browser still has a session.
    if (state.resetToken) {
      state.authMode = "reset";
      // The token leaves the address bar and the history at once.
      const params = new URLSearchParams(location.search);
      params.delete("reset");
      const query = params.toString();
      history.replaceState({}, "", `${location.pathname}${query ? `?${query}` : ""}${location.hash}`);
    } else if (me.user) {
      state.user = me.user;
      await claimSitesMigrationSafely();
      await loadData();
    }
  } catch {
    state.user = null;
  } finally {
    await catalogReady;
    await invitePreview;
    const remainingSplashTime = Math.max(0, 680 - (performance.now() - splashStartedAt));
    if (remainingSplashTime) await new Promise((resolve) => setTimeout(resolve, remainingSplashTime));
    state.loading = false;
    render();
  }
}

async function loadData() {
  if (isAdmin()) {
    state.tab = "admin-summary";
    return;
  }
  const [profileData, workoutsData, assignedData] = await Promise.all([
    api("/api/training-profile"),
    api(`/api/workouts?limit=${WORKOUT_PAGE}`),
    api("/api/gyms/routines").catch(() => ({ routines: [] })),
    loadGyms(),
  ]);
  state.assignedRoutines = assignedData.routines || [];
  state.profile = profileData.profile;
  state.workouts = workoutsData.workouts || [];
  state.workoutsCursor = workoutsData.nextCursor || null;
  state.olderBests = workoutsData.olderBests || {};
  restoreDraft();
  // An invite link asks first; the profile and the tutorial follow.
  if (state.gymInvite.code) openGymJoin();
  else continueOnboarding();
}

const WORKOUT_PAGE = 60;

// Appends the next older page of history. Analyses use what is loaded; records
// also weigh olderBests, so a mark is never called a record by mistake.
async function loadMoreWorkouts() {
  if (!state.workoutsCursor || state.workoutsLoading) return false;
  state.workoutsLoading = true;
  render();
  try {
    const data = await api(`/api/workouts?limit=${WORKOUT_PAGE}&before=${encodeURIComponent(state.workoutsCursor)}`);
    const known = new Set(state.workouts.map((workout) => workout.id));
    state.workouts = [...state.workouts, ...(data.workouts || []).filter((workout) => !known.has(workout.id))];
    state.workoutsCursor = data.nextCursor || null;
    state.olderBests = data.olderBests || {};
    return true;
  } catch (error) {
    toast(error.message, "error");
    return false;
  } finally {
    state.workoutsLoading = false;
    render();
  }
}

// Loads older pages until the history reaches back to `date` (YYYY-MM-DD).
async function ensureWorkoutsFrom(date) {
  while (state.workoutsCursor && (state.workouts.at(-1)?.workoutDate || "9999") > date) {
    if (!(await loadMoreWorkouts())) return;
  }
}

// Best estimated 1RM of an exercise before now, loaded or not, leaving out
// the sessions being edited.
function bestBefore(key, excludeIds = []) {
  const loaded = exerciseHistory().get(key)?.sessions.filter((session) => !excludeIds.includes(session.id)).map((session) => session.best1rm) || [];
  return Math.max(0, state.olderBests[key]?.best1rm || 0, ...loaded);
}

function continueOnboarding() {
  if (!state.profile) openProfile();
  else if (!state.profile.navigationTutorialCompletedAt) startTutorial();
}

// Where the current view sits in the app's flow, so a new view can enter from
// the side it is navigated to.
const navigation = { key: null, rank: 0, direction: "none", exercise: 0, profileStep: 0, agendaOpen: false };

function viewKey() {
  if (state.tab === "gym") return `gym:${state.routineDraft ? "routine" : "home"}`;
  return state.tab === "train" ? `train:${state.train.stage}` : state.tab;
}

function viewRank() {
  const tabIndex = Math.max(0, appTabs().findIndex(([value]) => value === state.tab));
  const stage = state.tab === "train" ? { choose: 0, readiness: 1, details: 1, exercises: 2 }[state.train.stage] || 0 : state.tab === "gym" && state.routineDraft ? 1 : 0;
  return tabIndex * 10 + stage;
}

function render() {
  applyBrand();
  document.documentElement.classList.toggle("has-sheet", Boolean(state.user && state.modal && state.modal !== "tutorial"));
  app.classList.toggle("tour-active", Boolean(state.user) && state.modal === "tutorial");
  document.documentElement.classList.toggle("has-rest", Boolean(state.user && rest.endsAt));
  if (state.loading) {
    patch(app, `<div class="loading-screen startup-splash" data-key="splash" data-exit>${splashBrand()}<span class="splash-loader" aria-label="Cargando"></span></div>`);
    return;
  }
  if (!state.user) {
    renderAuth();
    return;
  }

  const initials = state.user.displayName.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
  const navTabs = appTabs();
  if (!navTabs.some(([value]) => value === state.tab)) state.tab = navTabs[0][0];
  const admin = isAdmin();
  const activeIndex = Math.max(0, navTabs.findIndex(([value]) => value === state.tab));
  const navStyle = `--active-index:${activeIndex};--tab-count:${navTabs.length}`;
  const key = viewKey();
  const viewChanged = key !== navigation.key;
  if (viewChanged) {
    const rank = viewRank();
    navigation.direction = navigation.key === null ? "none" : rank >= navigation.rank ? "forward" : "back";
    navigation.key = key;
    navigation.rank = rank;
  }
  patch(app, `
    <header class="app-header" data-key="header">
      <div class="header-inner">
        <div class="header-brand">
          <button class="brand" data-action="tab" data-tab="${navTabs[0][0]}" aria-label="Ir al inicio">
            ${brandMark()}
          </button>
          ${admin ? '<span class="gym-chip truncate">Administración SETTA</span>' : activeGym() ? `<span class="gym-chip truncate">${escapeHtml(activeGym().name)}</span>` : ""}
        </div>
        <div class="header-actions">
          ${admin ? `<button class="btn secondary header-logout" data-action="logout">Salir</button>` : `<button class="btn" data-action="new-workout">${icon("plus")}Registrar sesión</button>
          <button class="avatar" data-action="profile" aria-label="Abrir perfil">${escapeHtml(initials)}</button>`}
        </div>
      </div>
    </header>
    <main class="layout" data-key="layout">
      <nav class="desktop-nav" data-style="${navStyle}" aria-label="Navegación principal"><span class="nav-liquid" aria-hidden="true"></span>${navButtons()}</nav>
      <section id="view" class="view-shell" data-key="view:${key}" data-view="${state.tab}" data-dir="${navigation.direction}">${renderView()}</section>
    </main>
    <nav class="mobile-nav" data-key="nav" data-style="${navStyle}" aria-label="Navegación principal"><span class="nav-liquid" aria-hidden="true"></span>${navButtons(true)}</nav>
    ${renderRestTimer()}
    ${renderBotFab()}
    ${renderModal()}
  `);
  const tutorial = state.modal === "tutorial";
  if (viewChanged && !tutorial) window.scrollTo(0, 0);
  const agendaWasOpen = navigation.agendaOpen;
  navigation.agendaOpen = state.modal === "calendar-day";
  if (navigation.agendaOpen) requestAnimationFrame(() => positionAgenda(agendaWasOpen));
  if (tutorial) requestAnimationFrame(() => positionTutorial(true));
}

function renderAuth() {
  const mode = state.authMode;
  const register = mode === "register";
  navigation.key = null;
  // Recovering access takes the card over: asking for the link, and choosing
  // the new password when the link from the mail is opened.
  const recovering = mode === "forgot" || mode === "reset";
  const head = mode === "forgot" ? ["Recupera tu acceso.", "Escribe el correo de tu cuenta y te enviaremos un enlace para elegir una contraseña nueva."]
    : mode === "reset" ? ["Elige tu contraseña nueva.", "Al guardarla se cerrarán las sesiones que tengas abiertas en otros dispositivos."]
    : ["Tu progreso es solo tuyo.", "Entra para registrar sesiones, reutilizar rutinas y recibir recomendaciones basadas en tus datos reales."];
  const email = '<label class="field" data-key="auth-email">Correo<input name="email" type="email" autocomplete="email" required /></label>';
  const form = mode === "forgot" && state.forgotSentTo
    ? `<div class="notice auth-solo auth-sent" data-key="auth-sent" role="status"><strong>Revisa tu correo.</strong><br>Si ${escapeHtml(state.forgotSentTo)} tiene una cuenta en SETTA, acabamos de enviarle un enlace. Caduca en 60 minutos y solo sirve el más reciente. Si no lo ves, busca en el correo no deseado.</div>`
    : mode === "forgot" ? `<form id="auth-form" class="form-grid auth-solo">${email}<button class="btn full" type="submit">Enviarme el enlace</button></form>`
    : mode === "reset" ? `<form id="auth-form" class="form-grid auth-solo">
        <label class="field" data-key="auth-new-password">Contraseña nueva<input name="password" type="password" autocomplete="new-password" minlength="10" required /><small>Mínimo 10 caracteres.</small></label>
        <label class="field" data-key="auth-confirm">Repítela<input name="confirm" type="password" autocomplete="new-password" minlength="10" required /></label>
        <button class="btn full" type="submit">Guardar contraseña</button>
      </form>`
    : `<form id="auth-form" class="form-grid">
        ${register ? '<label class="field" data-key="auth-name">Nombre<input name="displayName" autocomplete="name" required /></label>' : ""}
        ${email}
        <label class="field" data-key="auth-password">Contraseña<input name="password" type="password" autocomplete="${register ? "new-password" : "current-password"}" minlength="10" required /><small>Mínimo 10 caracteres.</small></label>
        ${!register && state.recovery ? '<button type="button" class="btn ghost link auth-forgot" data-key="auth-forgot" data-auth-mode="forgot">¿Olvidaste tu contraseña?</button>' : ""}
        <button class="btn full" type="submit">${register ? "Crear mi cuenta" : "Continuar"}</button>
      </form>`;
  patch(app, `
    <main class="auth-shell" data-key="auth" data-exit>
      <section class="auth-card">
        ${brandLockup()}
        <p class="eyebrow">SETTA</p>
        <h1>${head[0]}</h1>
        <p class="muted">${head[1]}</p>
        ${state.migrationToken && !recovering ? '<div class="notice migration-ready"><strong>Tus datos de la demo están listos.</strong><br>Entra o crea tu cuenta y SETTA los vinculará automáticamente.</div>' : ""}
        ${state.gymInvite.preview && !recovering ? `<div class="notice migration-ready gym-invite-notice"><strong>Te invitaron a ${escapeHtml(state.gymInvite.preview.name)}.</strong><br>Entra o crea tu cuenta para unirte.</div>` : ""}
        ${recovering ? "" : `<div class="auth-tabs" data-style="--auth-index:${register ? 1 : 0}">
          <span class="auth-liquid" aria-hidden="true"></span>
          <button type="button" class="${register ? "" : "active"}" data-auth-mode="login">Entrar</button>
          <button type="button" class="${register ? "active" : ""}" data-auth-mode="register">Crear cuenta</button>
        </div>`}
        ${form}
        ${recovering ? `<div class="auth-back" data-key="auth-back">
          ${mode === "reset" && state.recovery ? '<button type="button" class="btn ghost" data-auth-mode="forgot">Pedir otro enlace</button>' : ""}
          <button type="button" class="btn ghost" data-auth-mode="login">${icon("arrow-left")}Volver a entrar</button>
        </div>` : ""}
      </section>
    </main>
  `);
}

async function handleAuth(event) {
  event.preventDefault();
  const mode = state.authMode;
  const body = Object.fromEntries(new FormData(event.target).entries());
  if (mode === "reset" && body.password !== body.confirm) return toast("Las dos contraseñas no coinciden.", "error");
  const button = event.target.querySelector("button[type=submit]");
  button.disabled = true;
  try {
    if (mode === "forgot") {
      await api("/api/auth/password/forgot", { method: "POST", body: JSON.stringify({ email: body.email }) });
      state.forgotSentTo = body.email.trim();
      renderAuth();
      return;
    }
    const path = mode === "register" ? "/api/auth/register" : mode === "reset" ? "/api/auth/password/reset" : "/api/auth/login";
    const { user } = await api(path, { method: "POST", body: JSON.stringify(mode === "reset" ? { token: state.resetToken, password: body.password } : body) });
    // /api/auth/me also says whether the account belongs to SETTA's team.
    state.user = (await api("/api/auth/me").catch(() => ({}))).user || user;
    state.resetToken = null;
    state.authMode = "login";
    await claimSitesMigrationSafely();
    await loadData();
    render();
    if (mode === "reset") toast("Contraseña actualizada. Ya estás dentro.");
  } catch (error) {
    toast(error.message, "error");
    button.disabled = false;
  }
}

async function claimSitesMigrationSafely() {
  if (!state.migrationToken || !state.user) return;
  try {
    const result = await api("/api/migrations/sites/claim", {
      method: "POST",
      body: JSON.stringify({ claimId: state.migrationToken }),
    });
    state.migrationToken = null;
    history.replaceState({}, "", `${location.pathname}${location.hash}`);
    if (result.alreadyImported) {
      toast("Tus datos de Sites ya estaban vinculados a esta cuenta.");
      return;
    }
    const parts = [];
    if (result.profile) parts.push("perfil");
    if (result.workouts) parts.push(`${result.workouts} ${result.workouts === 1 ? "sesión" : "sesiones"}`);
    toast(parts.length ? `Importación completa: ${parts.join(" y ")}.` : "Tu identidad de Sites quedó vinculada.");
  } catch (error) {
    toast(error.message, "error");
  }
}

function navButtons(mobile = false) {
  return appTabs().map(([value, label, glyph], index) => `
    <button class="${state.tab === value ? "active" : ""}" data-action="tab" data-tab="${value}" data-index="${index}" aria-current="${state.tab === value ? "page" : "false"}">
      ${mobile ? `<span>${icon(glyph)}</span>` : ""}${label}
    </button>
  `).join("");
}

function renderView() {
  if (state.tab.startsWith("admin-")) return renderAdmin();
  if (state.tab === "gym") return renderGym();
  if (state.tab === "train") return `${state.modal === "tutorial" && ["readiness", "exercises"].includes(state.train.stage) ? '<div class="notice">Vista de ejemplo del tutorial · nada de lo que ves aquí se guardará.</div>' : ""}${renderTrain()}`;
  if (state.tab === "progress") return renderProgress();
  if (state.tab === "history") return renderHistory();
  return renderDashboard();
}

function renderDashboard() {
  const firstName = escapeHtml(state.user.displayName.split(/\s+/)[0]);
  const week = currentWeek();
  const trained = new Set(state.workouts.map((workout) => workout.workoutDate).filter((date) => week.some((day) => day.date === date)));
  const goal = state.profile?.daysPerWeek || 3;
  const effort = latestEffortSignal();
  const recommendation = coachSummary();

  return `
    <div class="page-head">
      <div><p class="section-label">TU SEMANA</p><h1 class="page-title">Hola, ${firstName}.</h1><p class="muted">Cada serie cuenta. Aquí está tu progreso real.</p></div>
      <button class="btn secondary" data-action="new-workout">${icon("plus")}Nuevo entrenamiento</button>
    </div>
    <div class="grid two">
      <article class="card orange">
        <div class="metric"><span class="metric-icon">${icon("flame")}</span><div><small>RACHA DE ESTA SEMANA</small><strong>${trained.size} ${trained.size === 1 ? "día" : "días"}</strong><small>${trained.size >= goal ? `Meta de ${goal} días cumplida.` : `Te faltan ${Math.max(0, goal - trained.size)} días.`}</small></div></div>
        <div class="week">${week.map((day) => `<div class="day ${trained.has(day.date) ? "done" : ""} ${day.date === today() ? "today" : ""}"><span>${day.label}</span><i>${trained.has(day.date) ? icon("check") : ""}</i></div>`).join("")}</div>
      </article>
      <article class="card">
        <div class="metric"><span class="metric-icon">${icon("target")}</span><div><small>TU ESFUERZO</small><strong>${effort ? effortZone(effort.average).label : "Sin datos"}</strong><small>${effort ? `En ${escapeHtml(effort.workout.name)} te quedaban unas ${formatNumber(Math.round(effort.average * 10) / 10)} repeticiones por serie.` : "Registra una sesión para ver si entrenas con la intensidad correcta."}</small></div></div>
      </article>
    </div>
    <div class="grid dashboard">
      ${renderCalendar()}
      <aside class="card accent coach-card">
        <span class="metric-icon">${icon("sparkles")}</span><p class="section-label">SETTA COACH</p><h2>${escapeHtml(recommendation.title)}</h2><p class="muted">${escapeHtml(recommendation.text)}</p>
        ${renderInsights()}
        ${state.workouts.length ? `<button class="btn ghost link" data-action="tab" data-tab="progress">Abrir Coach${icon("arrow-right")}</button>` : ""}
      </aside>
    </div>
  `;
}

function calendarData() {
  const [year, month] = state.calendarMonth.split("-").map(Number);
  const first = new Date(Date.UTC(year, month - 1, 1));
  const offset = (first.getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const formattedMonth = new Intl.DateTimeFormat("es-EC", { month: "long", year: "numeric", timeZone: "UTC" }).format(first);
  const title = formattedMonth.charAt(0).toUpperCase() + formattedMonth.slice(1);
  const counts = new Map();
  for (const workout of state.workouts) counts.set(workout.workoutDate, (counts.get(workout.workoutDate) || 0) + 1);
  return { year, month, days, offset, title, counts };
}

function renderCalendar() {
  const { title, counts } = calendarData();
  const sessions = [...counts.entries()].filter(([date]) => date.startsWith(state.calendarMonth));
  const total = sessions.reduce((sum, [, count]) => sum + count, 0);
  const latest = sessions.sort(([a], [b]) => b.localeCompare(a)).slice(0, 3);
  return `<article class="card calendar-card"><div class="calendar-heading"><div><p class="section-label">TU REGISTRO</p><h2>Calendario</h2></div><span class="calendar-counter">${total} ${total === 1 ? "sesión" : "sesiones"}</span></div>
    <p class="calendar-intro">${escapeHtml(title)} · explora tus días de entrenamiento.</p>
    <div class="calendar-preview">${latest.length ? latest.map(([date, count]) => `<span><b>${date.slice(-2)}</b><small>${count === 1 ? "Rutina" : `${count} rutinas`}</small></span>`).join("") : '<span><b>—</b><small>Aún sin sesiones</small></span>'}</div>
    <button class="btn secondary full calendar-open" data-action="open-calendar">Abrir calendario${icon("arrow-up-right")}</button></article>`;
}

function renderCalendarModal() {
  const { days, offset, title, counts } = calendarData();
  const cells = Array.from({ length: offset }, () => '<span class="calendar-blank" aria-hidden="true"></span>');
  for (let day = 1; day <= days; day += 1) {
    const date = `${state.calendarMonth}-${String(day).padStart(2, "0")}`;
    const count = counts.get(date) || 0;
    cells.push(`<button type="button" class="calendar-day ${date === today() ? "is-today" : ""} ${date === state.calendarSelectedDate ? "is-selected" : ""}" data-action="calendar-day" data-date="${date}" aria-label="${formatDate(date)}${count ? `, ${count} ${count === 1 ? "sesión" : "sesiones"}` : ", sin sesiones"}" aria-pressed="${date === state.calendarSelectedDate}"><span>${day}</span>${count ? `<i aria-hidden="true">${count > 1 ? count : ""}</i>` : ""}</button>`);
  }
  return `<div class="modal-backdrop calendar-backdrop" data-key="backdrop:calendar" data-exit data-dismiss><section class="modal calendar-modal" role="dialog" aria-modal="true" aria-label="Calendario de entrenamientos">
    <span class="sheet-grabber" aria-hidden="true"></span>
    <header class="calendar-modal-head" data-key="calendar-head"><div><p class="section-label">TU REGISTRO</p><h2>Calendario</h2></div><button class="icon-button" data-action="close-modal" aria-label="Cerrar calendario">${icon("close")}</button></header>
    <div class="calendar-modal-body sheet-swap" data-key="calendar-body"><div class="calendar-month"><strong>${escapeHtml(title)}</strong><div><button class="icon-button" data-action="calendar-prev" aria-label="Mes anterior">${icon("chevron-left")}</button><button class="icon-button" data-action="calendar-next" aria-label="Mes siguiente">${icon("chevron-right")}</button></div></div>
    <div class="calendar-weekdays">${["L", "M", "X", "J", "V", "S", "D"].map((day) => `<span>${day}</span>`).join("")}</div><div class="calendar-grid" data-key="month:${state.calendarMonth}" data-dir="${state.calendarDirection}">${cells.join("")}</div>
    <p class="calendar-hint">Toca un día para ver tus rutinas por hora.</p></div></section></div>`;
}

function workoutClock(workout) {
  if (!workout.createdAt) return null;
  const raw = String(workout.createdAt).replace(" ", "T");
  const instant = new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(raw) ? raw : `${raw}Z`);
  if (Number.isNaN(instant.getTime())) return null;
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", { year:"numeric", month:"2-digit", day:"2-digit", hour:"2-digit", minute:"2-digit", hourCycle:"h23", timeZone:"America/Guayaquil" }).formatToParts(instant).map((part) => [part.type, part.value]));
  if (`${parts.year}-${parts.month}-${parts.day}` !== workout.workoutDate) return null;
  return { minutes:Number(parts.hour) * 60 + Number(parts.minute), label:`${parts.hour}:${parts.minute}` };
}

function renderDayModal() {
  const { days, title, counts } = calendarData();
  const columns = Array.from({ length: days }, (_, index) => {
    const date = `${state.calendarMonth}-${String(index+1).padStart(2,"0")}`;
    const weekday = new Intl.DateTimeFormat("es-EC", { weekday:"short", timeZone:"UTC" }).format(new Date(`${date}T12:00:00Z`));
    const workouts = state.workouts.filter((workout) => workout.workoutDate === date);
    let previousTop = -100;
    const cards = workouts.map((workout) => {
      const clock = workoutClock(workout);
      const top = Math.max(clock ? clock.minutes * .6 : 874, previousTop + 100);
      previousTop = top;
      const exerciseCount = new Set((workout.sets || []).map((set) => set.exercise)).size;
      return `<button class="agenda-event" data-style="top:${Math.min(top, 894)}px" data-action="calendar-routine" data-routine="${escapeHtml(workout.name.trim().toLocaleLowerCase("es"))}" data-id="${workout.id}" aria-label="${escapeHtml(workout.name)}, ${formatDate(date)}. Ver progreso"><small>${clock?.label || "Hora no disponible"}</small><strong>${escapeHtml(workout.name)}</strong><span>${exerciseCount} ejercicios · ${workout.durationMinutes} min</span><b aria-hidden="true">${icon("arrow-up-right")}</b></button>`;
    }).join("");
    return `<div class="agenda-column ${date === state.calendarSelectedDate ? "is-selected" : ""}" data-date="${date}"><button class="agenda-day" data-action="agenda-select-day" data-date="${date}" aria-pressed="${date === state.calendarSelectedDate}"><small>${escapeHtml(weekday)}</small><strong>${index+1}</strong>${counts.get(date) ? '<i aria-hidden="true"></i>' : ""}</button><div class="agenda-lane">${cards}</div></div>`;
  }).join("");
  const hours = Array.from({ length:25 }, (_, hour) => `<span data-style="top:${hour*36}px">${String(hour).padStart(2,"0")}:00</span>`).join("");
  return `<div class="modal-backdrop calendar-backdrop" data-key="backdrop:calendar" data-exit data-dismiss><section class="modal agenda-modal" role="dialog" aria-modal="true" aria-label="Entrenamientos por día y hora">
    <span class="sheet-grabber" aria-hidden="true"></span>
    <header class="agenda-head" data-key="agenda-head"><div><p class="section-label">${escapeHtml(title)}</p><h2>${formatDate(state.calendarSelectedDate)}</h2><small>Desliza los días y toca una rutina para ver su progreso.</small></div><div><button class="icon-button" data-action="calendar-back" aria-label="Volver al calendario">${icon("arrow-left")}</button><button class="icon-button" data-action="close-modal" aria-label="Cerrar agenda">${icon("close")}</button></div></header>
    <div class="agenda-scroll sheet-swap" data-key="agenda-body"><div class="agenda-axis"><div class="agenda-axis-head">HORA</div><div class="agenda-hours">${hours}</div></div><div class="agenda-board">${columns}</div></div></section></div>`;
}

function positionAgenda(smooth) {
  const scroll = document.querySelector(".agenda-scroll");
  const selected = document.querySelector(".agenda-column.is-selected");
  if (!scroll || !selected) return;
  const event = selected.querySelector(".agenda-event");
  scroll.scrollTo({
    left: Math.max(0, selected.offsetLeft - scroll.clientWidth / 2),
    top: Math.max(0, (event ? parseFloat(event.style.top) : 540) - 110),
    behavior: smooth && !reduceMotion.matches ? "smooth" : "auto",
  });
}

function moveCalendarMonth(delta) {
  const [year, month] = state.calendarMonth.split("-").map(Number);
  state.calendarMonth = new Date(Date.UTC(year, month - 1 + delta, 1)).toISOString().slice(0, 7);
  state.calendarSelectedDate = null;
  state.calendarDirection = delta > 0 ? "forward" : "back";
  render();
  ensureWorkoutsFrom(`${state.calendarMonth}-01`);
}

function renderTrain() {
  const train = state.train;
  if (train.stage === "choose") {
    const routines = deriveRoutines();
    return `
      <div class="page-head"><div><p class="section-label">ENTRENAR</p><h1 class="page-title">¿Cómo quieres empezar?</h1><p class="muted">SETTA te muestra únicamente el siguiente paso.</p></div></div>
      ${renderAssignedRoutines()}
      <button class="choice" data-action="new-workout"><span class="choice-icon">${icon("plus")}</span><span class="choice-text"><strong>Crear una sesión nueva</strong><small>Define el día y registra los ejercicios uno por uno.</small></span>${icon("chevron-right")}</button>
      ${routines.length ? `<section class="card accent"><p class="section-label">INICIO RÁPIDO</p><h2>Repite una rutina</h2><p class="muted">Recupera tu sesión anterior y recibe ajustes según cómo llegas hoy.</p><div class="routine-grid">${routines.map((routine, index) => routineCard(routine, index)).join("")}</div></section>` : ""}
    `;
  }

  if (train.stage === "readiness") return renderReadiness();
  if (train.stage === "details") return renderWorkoutDetails();
  return renderExerciseEditor();
}

function renderReadiness() {
  const train = state.train;
  const r = train.readiness || { energyLevel: 3, recoveryLevel: 3, issueType: "none", issueArea: "", issueNote: "" };
  return `
    <div class="page-head"><div><p class="section-label">SETTA COACH · PASO 1 DE 2</p><h1 class="page-title">${train.routine?.assigned ? "Antes de empezar" : "Antes de repetir"} ${escapeHtml(train.routine?.name || train.name)}</h1><p class="muted">Cuéntame cómo llegas para no copiar una carga sin considerar tu recuperación.</p></div></div>
    <section class="card form-grid">
      ${ratingField("energyLevel", "¿Cómo está tu energía?", r.energyLevel)}
      ${ratingField("recoveryLevel", "¿Cómo sientes tu recuperación?", r.recoveryLevel)}
      <label class="field">¿Hay alguna molestia hoy?
        <select data-readiness="issueType"><option value="none" ${r.issueType === "none" ? "selected" : ""}>No, me siento normal</option><option value="soreness" ${r.issueType === "soreness" ? "selected" : ""}>Fatiga muscular normal</option><option value="discomfort" ${r.issueType === "discomfort" ? "selected" : ""}>Sí, una molestia</option></select>
      </label>
      ${r.issueType === "discomfort" ? `<div class="grid two"><label class="field">Zona afectada<input data-readiness="issueArea" value="${escapeHtml(r.issueArea)}" placeholder="Ej. Hombro" /></label><label class="field">Nota opcional<input data-readiness="issueNote" value="${escapeHtml(r.issueNote)}" placeholder="Ej. Molestia al empujar" maxlength="200" /></label></div>` : ""}
      ${state.profile?.hasLimitations ? `<div class="notice warning"><strong>Tomaré en cuenta tu indicación.</strong><br>${escapeHtml(state.profile.limitationsNote || "SETTA evitará aumentos automáticos.")}</div>` : ""}
      <div class="editor-actions"><button class="btn ghost" data-action="cancel-train">Cancelar</button><button class="btn" data-action="apply-routine">Ver recomendaciones${icon("arrow-right")}</button></div>
    </section>
  `;
}

function ratingField(key, label, value) {
  return `<div class="field"><span>${label}</span><div class="segmented">${[1,2,3,4,5].map((number) => `<button type="button" class="${Number(value) === number ? "active" : ""}" data-rating="${key}" data-value="${number}">${number}</button>`).join("")}</div></div>`;
}

function renderWorkoutDetails() {
  const train = state.train;
  return `
    <div class="page-head"><div><p class="section-label">${train.editingIds.length ? "EDITAR SESIÓN" : "PASO 1 DE 2"}</p><h1 class="page-title">Datos de la sesión</h1><p class="muted">Primero define el plan. Los ejercicios aparecerán después, uno por uno.</p></div></div>
    <section class="card">
      <div class="grid two">
        <label class="field">Nombre de la sesión<input data-train="name" value="${escapeHtml(train.name)}" placeholder="Ej. Push Day" /></label>
        <label class="field">Fecha<input data-train="workoutDate" type="date" value="${escapeHtml(train.workoutDate)}" /></label>
        <label class="field">Grupo principal<select data-train="muscleGroup">${muscleOptions(train.muscleGroup)}</select></label>
        <label class="field">N.º de ejercicios<select data-train="exerciseCount">${Array.from({length:Math.max(10,train.exercises.length)},(_,index)=>`<option ${train.exercises.length === index + 1 ? "selected" : ""}>${index+1}</option>`).join("")}</select></label>
        <label class="field">Duración (min)<input data-train="durationMinutes" type="number" min="1" value="${escapeHtml(train.durationMinutes)}" /></label>
      </div>
      <div class="editor-actions"><button class="btn ghost" data-action="cancel-train">Cancelar</button><button class="btn" data-action="continue-exercises">Continuar a ejercicios${icon("arrow-right")}</button></div>
    </section>
  `;
}

function renderExerciseEditor() {
  const train = state.train;
  const index = Math.min(train.activeExercise, train.exercises.length - 1);
  const exercise = train.exercises[index];
  const complete = train.exercises.every(exerciseComplete);
  const finished = index === train.exercises.length - 1;
  const done = train.exercises.filter(exerciseComplete).length;
  const direction = index >= navigation.exercise ? "forward" : "back";
  navigation.exercise = index;
  const tutorial = state.modal === "tutorial";
  const suggestions = state.suggestOpen && !tutorial ? exerciseSuggestions(exercise.exercise) : [];
  const lastTime = exercise.exercise.trim() && !exercise.coach && !tutorial
    ? exerciseHistory().get(exerciseIdentity(exercise.slug, exercise.exercise))?.sessions.filter((session) => !train.editingIds.includes(session.id)).at(-1)
    : null;
  return `
    <div class="page-head"><div><p class="section-label">${train.routine ? "PLAN PREPARADO" : "PASO 2 DE 2"}</p><h1 class="page-title">${escapeHtml(train.name)}</h1><p class="muted">Completa un ejercicio para avanzar al siguiente.</p></div></div>
    ${train.routine?.assigned && !tutorial ? `<div class="notice"><strong>Rutina de tu entrenador · ${escapeHtml(train.routine.assigned.gymName || "tu gimnasio")}.</strong> ${train.routine.assigned.notes ? `${escapeHtml(train.routine.assigned.notes)} ` : ""}Energía ${train.readiness.energyLevel}/5 · Recuperación ${train.readiness.recoveryLevel}/5.</div>`
      : train.readiness ? `<div class="notice"><strong>Rutina reutilizada con SETTA Coach.</strong> Energía ${train.readiness.energyLevel}/5 · Recuperación ${train.readiness.recoveryLevel}/5.</div>` : ""}
    <section class="exercise-card">
      <div class="exercise-head"><div><p class="section-label">EJERCICIO ${index + 1} DE ${train.exercises.length}</p><h2>Uno a la vez</h2></div><span class="pill">${done}/${train.exercises.length} listos</span></div>
      <div class="progress-line"><span data-style="width:${((index + 1) / train.exercises.length) * 100}%"></span></div>
      <div class="exercise-body" data-key="exercise:${index}" data-dir="${direction}">
        ${state.profile?.rirFamiliarity === "new" && index === 0 ? '<div class="notice"><strong>RIR rápido:</strong> indica cuántas repeticiones más podías hacer con buena técnica. Si te quedaban 2, registra RIR 2.</div>' : ""}
        <div class="grid two"><div class="exercise-name"><label class="field">Ejercicio<input data-exercise="exercise" value="${escapeHtml(exercise.exercise)}" placeholder="Ej. Press banca" autocomplete="off" /></label>${suggestions.length ? `<div class="exercise-suggestions" data-key="suggestions">${suggestions.map((item) => `<button type="button" data-action="pick-exercise" data-slug="${item.slug}"><strong>${escapeHtml(item.name)}</strong><small>${escapeHtml(item.group)} · ${escapeHtml(item.equipment)}</small></button>`).join("")}</div>` : ""}</div><label class="field">Grupo<select data-exercise="muscleGroup">${muscleOptions(exercise.muscleGroup)}</select></label></div>
        ${exercise.coach && !tutorial ? `<div class="notice coach-note" data-key="coach-note">${icon("sparkles")}<span><strong>Coach:</strong> ${escapeHtml(exercise.coach)}</span></div>` : ""}
        ${lastTime ? lastTimeBlock(lastTime) : ""}
        <div class="set-list">${exercise.sets.map((set, setIndex) => setRow(set, setIndex)).join("")}</div>
        <button class="btn ghost full" data-action="add-set">${icon("plus")}Añadir serie</button>
        ${tutorial ? "" : renderRestChoices()}
      </div>
      <div class="editor-actions"><button class="btn ghost" data-action="previous-exercise">${icon("arrow-left")}${index ? "Anterior" : "Datos"}</button>${finished ? "" : `<button class="btn" data-action="next-exercise">Siguiente ejercicio${icon("arrow-right")}</button>`}</div>
    </section>
    ${finished ? `<button class="btn secondary full add-exercise" data-action="add-exercise">${icon("plus")}Añadir otro ejercicio a esta rutina</button>` : ""}
    ${finished ? `<section class="card"><label class="field">Notas opcionales<textarea data-train="notes" placeholder="Técnica, sensaciones o algo para recordar...">${escapeHtml(train.notes)}</textarea></label></section>` : ""}
    ${finished && complete ? `<div class="save-panel" data-key="save-panel"><div><strong>Sesión completa</strong><small class="muted">Revisa y guarda cuando estés listo.</small></div><button class="btn" data-action="save-workout">${train.editingIds.length ? "Guardar cambios" : "Guardar entrenamiento"}</button></div>` : ""}
    ${finished && !complete ? `<div class="notice warning centered" data-key="save-pending">Aún falta completar ${train.exercises.length - done} ${train.exercises.length - done === 1 ? "ejercicio" : "ejercicios"}.</div>` : ""}
    <button class="btn ghost full" data-action="cancel-train">Cancelar sesión</button>
  `;
}

// Rest timer between sets. It counts down to an end time, so it survives
// renders, a tab change and a locked phone; each second only its own node is
// updated. It lives in memory and is never saved with the workout.
const REST_CHOICES = [60, 90, 120, 180];
const rest = { endsAt: 0, total: 0, timer: 0 };

function restKey() { return `setta-rest:${state.user?.id || "guest"}`; }

function restPreference() {
  try {
    const saved = Number(localStorage.getItem(restKey()));
    return REST_CHOICES.includes(saved) ? saved : 90;
  } catch { return 90; }
}

function restLeft() {
  return Math.max(0, Math.ceil((rest.endsAt - Date.now()) / 1000));
}

function formatClock(seconds) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function startRest(seconds) {
  if (state.modal === "tutorial") return;
  try { localStorage.setItem(restKey(), String(seconds)); } catch {}
  rest.total = seconds;
  rest.endsAt = Date.now() + seconds * 1000;
  render();
  tickRest();
}

function extendRest(seconds) {
  if (!rest.endsAt) return;
  rest.endsAt += seconds * 1000;
  rest.total = Math.max(rest.total, restLeft());
  tickRest();
}

function stopRest() {
  clearTimeout(rest.timer);
  rest.endsAt = 0;
}

function tickRest() {
  clearTimeout(rest.timer);
  if (!rest.endsAt) return;
  const left = restLeft();
  if (!left) {
    stopRest();
    toast("Descanso terminado. Vamos con la siguiente serie.");
    navigator.vibrate?.([180, 90, 180]);
    render();
    return;
  }
  const node = document.querySelector(".rest-timer");
  if (node) {
    node.querySelector(".rest-clock").textContent = formatClock(left);
    const bar = node.querySelector(".rest-bar");
    const css = `--rest-left:${(left / rest.total).toFixed(4)}`;
    bar.setAttribute("data-style", css);
    setInlineStyle(bar, css);
  }
  rest.timer = setTimeout(tickRest, (rest.endsAt - Date.now()) % 1000 || 1000);
}

function renderRestChoices() {
  const preferred = restPreference();
  return `<div class="rest-choices" data-key="rest-choices"><span>${icon("timer")}Descanso</span><div>${REST_CHOICES.map((seconds) => `<button type="button" class="${seconds === preferred ? "active" : ""}" data-action="rest-start" data-seconds="${seconds}" aria-label="Descansar ${seconds} segundos">${formatClock(seconds)}</button>`).join("")}</div></div>`;
}

function renderRestTimer() {
  if (!rest.endsAt || state.modal === "tutorial") return "";
  const left = restLeft();
  return `<aside class="rest-timer" data-key="rest-timer" data-exit role="timer" aria-label="Descanso entre series">
    <span class="metric-icon">${icon("timer")}</span>
    <div><small>DESCANSO</small><strong class="rest-clock">${formatClock(left)}</strong></div>
    <button type="button" class="btn ghost" data-action="rest-extend">+15 s</button>
    <button type="button" class="icon-button" data-action="rest-stop" aria-label="Terminar el descanso">${icon("close")}</button>
    <i class="rest-bar" data-style="--rest-left:${(left / rest.total).toFixed(4)}" aria-hidden="true"></i>
  </aside>`;
}

function lastTimeBlock(session) {
  const unit = state.train.unit || "kg";
  const plan = coachPlan(session.sets, Boolean(state.profile?.hasLimitations), null, unit);
  return `<div class="last-time" data-key="last-time">
    <div><small>ÚLTIMA VEZ · ${formatDate(session.date)}</small><strong>${session.sets.map((set) => `${formatWeight(set.weight, unit)} × ${set.reps}`).join(" · ")}</strong><p>${icon("sparkles")}<span>${escapeHtml(plan.reason)}</span></p></div>
    <button type="button" class="btn secondary" data-action="apply-coach">Aplicar</button>
  </div>`;
}

function setRow(set, index) {
  const unit = state.train.unit || "kg";
  return `<div class="set-row"><span class="set-label">S${index+1}</span><label class="field">${unit === "lb" ? "Lb" : "Kg"}<input data-set="weight" data-set-index="${index}" type="text" inputmode="decimal" autocomplete="off" placeholder="${unit === "lb" ? "25" : "12,5"}" aria-label="Peso en ${unit === "lb" ? "libras" : "kg"} para serie ${index+1}, admite decimales" value="${escapeHtml(set.weight)}" /></label><label class="field">Reps<input data-set="reps" data-set-index="${index}" type="number" min="1" inputmode="numeric" value="${escapeHtml(set.reps)}" /></label><label class="field">RIR<input data-set="rir" data-set-index="${index}" type="number" step="0.5" min="0" max="5" inputmode="decimal" value="${escapeHtml(set.rir)}" /></label><button class="btn ghost icon-btn" data-action="remove-set" data-set-index="${index}" ${index === 0 && !set.weight && !set.reps ? "disabled" : ""} aria-label="Quitar serie ${index+1}">${icon("close")}</button></div>`;
}

// Progress in plain words: three questions anyone can answer at a glance
// (am I stronger, what did I train this week, am I training at the right effort).
function renderProgress() {
  const routineGroups = rirRoutineGroups();
  if (!routineGroups.some((routine) => routine.key === state.progressRoutine)) {
    state.progressRoutine = routineGroups[0]?.key || null;
  }
  const routines = deriveRoutines();
  return `
    <div class="page-head"><div><p class="section-label">TU PROGRESO</p><h1 class="page-title">¿Cómo vas?</h1><p class="muted">Lo que has logrado con tus sesiones, explicado simple.</p></div></div>
    ${state.workouts.length ? "" : `<section class="card progress-empty">${emptyState("Registra tu primera sesión y aquí verás si te estás haciendo más fuerte.")}</section>`}
    ${renderStrengthCard()}
    ${renderVolumeCard()}
    <div class="grid dashboard">
      ${renderEffortCard(routineGroups)}
      <aside class="card accent coach-card"><p class="section-label">SETTA COACH</p><h2>${escapeHtml(coachSummary().title)}</h2><p class="muted">${escapeHtml(coachSummary().text)}</p>${renderInsights()}${routines[0] ? `<button class="btn full" data-action="repeat-routine" data-routine="${escapeHtml(routines[0].key)}">Preparar ${escapeHtml(routines[0].name)}</button>` : ""}</aside>
    </div>
  `;
}

// How hard a set was, in words. RIR = reps left in the tank when the set ended.
const EFFORT_ZONES = {
  hard: { label: "Al límite", tone: "hard", text: "Terminas casi sin fuerzas. Baja un poco el peso para cuidar la técnica." },
  good: { label: "Justo bien", tone: "good", text: "Así se progresa sin lastimarse." },
  easy: { label: "Muy suave", tone: "easy", text: "Te sobran muchas repeticiones. Puedes subir el peso." },
};
function effortZone(rir) {
  return rir < 1 ? EFFORT_ZONES.hard : rir <= 3 ? EFFORT_ZONES.good : EFFORT_ZONES.easy;
}

const shortDate = (date) => new Intl.DateTimeFormat("es-EC", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${date}T12:00:00Z`)).replace(".", "");

// Strength on one exercise over its sessions: estimated one-rep max, or reps
// when it is done without added weight.
function renderStrengthCard() {
  // Most trained first; between equals, the heavier lift, which is usually the main one.
  const exercises = [...exerciseHistory().values()]
    .sort((a, b) => b.sessions.length - a.sessions.length || b.sessions.at(-1).best1rm - a.sessions.at(-1).best1rm)
    .slice(0, 12);
  if (!exercises.length) return "";
  if (!exercises.some((exercise) => exercise.key === state.progressExercise)) state.progressExercise = exercises[0].key;
  const selected = exercises.find((exercise) => exercise.key === state.progressExercise);
  const older = state.olderBests[selected.key];
  const weighted = selected.sessions.some((session) => session.topWeight > 0) || older?.topWeight > 0;
  const value = (session) => (weighted ? fromKg(session.best1rm) : session.topReps);
  const unit = weighted ? weightUnit() : "reps";
  const show = (n) => `${formatNumber(Math.round(n * 10) / 10)} ${unit}`;
  // The chart, the sentence, the change and "desde" all start at the same session: the first one drawn.
  const sessions = selected.sessions.slice(-30);
  const trimmed = selected.sessions.length > sessions.length;
  const values = sessions.map(value);
  const best = Math.max(...selected.sessions.map(value), older ? (weighted ? fromKg(older.best1rm) : older.topReps) : 0);
  const first = values[0];
  const now = values.at(-1);
  const several = sessions.length > 1;
  const change = several && first > 0 ? Math.round(((now - first) / first) * 100) : null;
  const since = trimmed ? `desde el ${shortDate(sessions[0].date)}` : "desde que empezaste";
  const verdict = !several
    ? { tone: "start", icon: "flag", title: "Este es tu punto de partida", text: "Repite este ejercicio y aquí verás si subes." }
    : change >= 3
      ? { tone: "up", icon: "trend", title: "¡Sí! Estás más fuerte", text: `Subiste ${change} % ${since}.` }
      : change <= -3
        ? { tone: "down", icon: "arrow-down", title: "Bajaste un poco", text: "Pasa a todos: duerme bien, repite el peso y vuelve a subir." }
        : { tone: "flat", icon: "minus", title: "Te mantienes igual", text: "Para subir, intenta una repetición más que la vez pasada." };
  const startWord = trimmed ? `el ${shortDate(sessions[0].date)}` : "al empezar";
  const sentence = weighted
    ? `Hoy podrías levantar unos <b>${show(now)}</b> una sola vez${several ? `; ${startWord} eran <b>${show(first)}</b>` : ""}.`
    : `Tu mejor serie: <b>${show(now)}</b> seguidas${several ? `; ${startWord} eran <b>${show(first)}</b>` : ""}.`;
  const low = Math.min(...values);
  const span = Math.max(...values) - low;
  // Percent coordinates: the line stretches with the card, the dots and numbers keep their size.
  const points = values.map((item, index) => [
    values.length === 1 ? 50 : (index * 100) / (values.length - 1),
    span ? 88 - ((item - low) / span) * 76 : 50,
  ]);
  const line = points.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(" ");
  const area = points.length > 1 ? `M${points[0][0].toFixed(2)},100 L${line.replaceAll(" ", " L")} L${points.at(-1)[0].toFixed(2)},100 Z` : "";
  const number = (n) => formatNumber(Math.round(n * 10) / 10);
  return `<section class="card strength-card">
    <p class="section-label">FUERZA</p><h2>¿Estás más fuerte?</h2>
    <div class="routine-switcher" role="tablist" aria-label="Elegir ejercicio">${exercises.map((exercise) => `<button role="tab" aria-selected="${exercise.key === selected.key}" class="${exercise.key === selected.key ? "active" : ""}" data-action="select-exercise" data-exercise-key="${escapeHtml(exercise.key)}">${escapeHtml(exercise.name)}</button>`).join("")}</div>
    <div class="progress-verdict is-${verdict.tone}" data-key="strength-verdict:${selected.key}"><span class="verdict-icon">${icon(verdict.icon)}</span><div><strong>${verdict.title}</strong><p>${verdict.text}</p></div></div>
    <p class="progress-sentence">${sentence}</p>
    <div class="rir-summary">
      <div><small>HOY</small><strong>${number(now)}<span> ${unit}</span></strong></div>
      <div><small>TU RÉCORD</small><strong>${number(best)}<span> ${unit}</span></strong></div>
      <div><small>DESDE ${shortDate(sessions[0].date).toUpperCase()}</small><strong class="${change > 0 ? "is-up" : change < 0 ? "is-down" : ""}">${change === null ? "Inicio" : `${change > 0 ? "+" : ""}${change}%`}</strong></div>
    </div>
    <div class="strength-chart" role="img" aria-label="${escapeHtml(selected.name)}: de ${show(first)} a ${show(now)} en ${sessions.length} sesiones">
      <div class="sc-plot">
        ${several ? `<span class="sc-label is-first" data-style="top:${points[0][1].toFixed(2)}%">${number(first)}</span>` : ""}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <defs><linearGradient id="strength-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="sc-fill-top"/><stop offset="1" class="sc-fill-bottom"/></linearGradient></defs>
          ${area ? `<path class="sc-area" d="${area}"/>` : ""}
          ${several ? `<polyline points="${line}"/>` : ""}
        </svg>
        ${points.map(([x, y], index) => `<i class="sc-dot${index === points.length - 1 ? " latest" : ""}" data-style="left:${x.toFixed(2)}%;top:${y.toFixed(2)}%"></i>`).join("")}
        <span class="sc-label is-now" data-style="top:${points.at(-1)[1].toFixed(2)}%">${number(now)}</span>
      </div>
    </div>
    <div class="chart-range"><span>${trimmed ? `Últimas ${sessions.length} sesiones · desde ${shortDate(sessions[0].date)}` : shortDate(sessions[0].date)}</span><span>${sessions.length > 1 ? shortDate(sessions.at(-1).date) : "Repite el ejercicio para ver tu línea"}</span></div>
    <p class="chart-note">${weighted ? "Cada punto es una sesión. Lo calculamos con tu mejor serie: si levantas 80 kg 8 veces, podrías levantar unos 100 kg una sola vez." : "Cada punto es una sesión: la mayor cantidad de repeticiones seguidas que hiciste."}</p>
  </section>`;
}

// Sets per muscle group, this week against the previous one, in words.
function renderVolumeCard() {
  const week = currentWeek();
  const start = week[0].date;
  const previousStart = new Date(new Date(`${start}T12:00:00Z`).getTime() - 7 * 86_400_000).toISOString().slice(0, 10);
  const totals = new Map();
  for (const workout of state.workouts) {
    const slot = workout.workoutDate >= start && workout.workoutDate <= week[6].date ? 0 : workout.workoutDate >= previousStart && workout.workoutDate < start ? 1 : -1;
    if (slot === -1) continue;
    for (const set of workout.sets || []) {
      const group = catalog.bySlug.get(set.exerciseSlug)?.group || set.muscleGroup;
      if (!totals.has(group)) totals.set(group, [0, 0]);
      totals.get(group)[slot] += 1;
    }
  }
  if (!totals.size) return "";
  const rows = [...totals].sort((a, b) => b[1][0] - a[1][0] || b[1][1] - a[1][1]);
  const thisWeek = rows.reduce((sum, [, [current]]) => sum + current, 0);
  const lastWeek = rows.reduce((sum, [, [, previous]]) => sum + previous, 0);
  const status = (current, previous) => !current
    ? { tone: "none", text: previous ? `Aún nada · la semana pasada ${previous}` : "Aún nada" }
    : current > previous
      ? { tone: "up", text: previous ? `Más que la semana pasada (${previous})` : "Nuevo esta semana" }
      : current === previous
        ? { tone: "same", text: "Igual que la semana pasada" }
        : { tone: "down", text: `Te faltan ${previous - current} para igualar la semana pasada` };
  return `<section class="card volume-card">
    <p class="section-label">ESTA SEMANA</p><h2>¿Qué entrenaste?</h2>
    <p class="progress-sentence">${thisWeek ? `Llevas <b>${thisWeek} ${thisWeek === 1 ? "serie" : "series"}</b> esta semana; la pasada hiciste <b>${lastWeek}</b>.` : `Esta semana aún no entrenas. La pasada hiciste <b>${lastWeek} series</b>.`} Una serie es cada vez que haces un ejercicio de corrido, sin parar.</p>
    <div class="volume-rows">${rows.map(([group, [current, previous]]) => {
      if (!thisWeek) return `<div class="volume-row is-same"><i aria-hidden="true"></i><span class="truncate">${escapeHtml(group)}</span><strong>${previous}</strong><small>series la semana pasada</small></div>`;
      const st = status(current, previous);
      return `<div class="volume-row is-${st.tone}"><i aria-hidden="true"></i><span class="truncate">${escapeHtml(group)}</span><strong>${current}</strong><small>${st.text}</small></div>`;
    }).join("")}</div>
  </section>`;
}

// Effort per routine: whether the sets ended with 1 to 3 reps in reserve.
function renderEffortCard(routineGroups) {
  const head = `<p class="section-label">ESFUERZO</p><h2>¿Entrenas con la intensidad correcta?</h2>`;
  const selected = routineGroups.find((routine) => routine.key === state.progressRoutine);
  if (!selected) return `<section class="card rir-progress-card">${head}${emptyState("Cuando anotes cuántas repeticiones te sobraban en cada serie, aquí verás si entrenas justo bien.")}</section>`;
  const sessionIndex = selected.sessions.findIndex((session) => String(session.id) === String(state.progressSessionId));
  const picked = sessionIndex >= 0;
  const current = selected.sessions[picked ? sessionIndex : selected.sessions.length - 1];
  const zone = effortZone(current.averageRir);
  const recent = selected.sessions.slice(-8);
  const good = recent.filter((session) => effortZone(session.averageRir) === EFFORT_ZONES.good).length;
  const position = Math.max(2, Math.min(98, (current.averageRir / 5) * 100));
  return `<section class="card rir-progress-card">
    ${head}
    <p class="progress-sentence">Al terminar cada serie anotas cuántas repeticiones más podías hacer (eso es el RIR). Lo ideal: que te queden <b>1 a 3</b>.</p>
    <div class="routine-switcher" role="tablist" aria-label="Elegir rutina">${routineGroups.map((routine) => `<button role="tab" aria-selected="${routine.key === state.progressRoutine}" class="${routine.key === state.progressRoutine ? "active" : ""}" data-action="select-rir-routine" data-routine="${escapeHtml(routine.key)}">${escapeHtml(routine.name)}</button>`).join("")}</div>
    <div class="progress-verdict is-${zone.tone}" data-key="effort-verdict"><span class="verdict-icon">${icon(zone.tone === "good" ? "check" : zone.tone === "hard" ? "flame" : "arrow-up")}</span><div><strong>${zone.label}</strong><p>${picked ? `El ${formatDate(current.date)}` : "En tu última sesión"} te quedaban unas ${formatNumber(Math.round(current.averageRir * 10) / 10)} repeticiones. ${zone.text}</p></div></div>
    <div class="effort-scale" data-key="effort-scale" aria-label="${zone.label}: te quedaban unas ${formatNumber(Math.round(current.averageRir * 10) / 10)} repeticiones">
      <div class="rir-scale"><span data-style="left:${position}%"></span></div>
      <div class="effort-labels"><small>Al límite</small><small>Justo bien</small><small>Muy suave</small></div>
    </div>
    <div class="effort-history" data-key="effort-history">
      <p class="effort-history-title">${good === recent.length ? `<b>${good} de ${recent.length}</b> sesiones justo bien. ¡Así se hace!` : `<b>${good} de ${recent.length}</b> sesiones justo bien`}</p>
      <div class="effort-dots">${recent.map((session) => { const z = effortZone(session.averageRir); return `<button type="button" class="effort-dot is-${z.tone}${session.id === current.id ? " is-current" : ""}" data-action="progress-session" data-id="${session.id}" aria-label="${formatDate(session.date)}: ${z.label}" aria-pressed="${session.id === current.id}"><i></i><small>${shortDate(session.date)}</small></button>`; }).join("")}</div>
      ${picked ? `<button class="btn ghost progress-latest" data-action="progress-latest">Ver la más reciente${icon("arrow-right")}</button>` : ""}
    </div>
    <div class="rir-exercise-block"><p class="section-label">${picked ? `SESIÓN DEL ${shortDate(current.date).toUpperCase()}` : "ÚLTIMA SESIÓN"}</p><div class="rir-exercises">${current.exercises.map(rirExerciseRow).join("")}</div></div>
  </section>`;
}

function renderHistory() {
  return `
    <div class="page-head"><div><p class="section-label">REGISTRO</p><h1 class="page-title">Historial de sesiones</h1><p class="muted">Revisa, corrige o reutiliza cualquier entrenamiento.</p></div><button class="btn secondary" data-action="new-workout">${icon("plus")}Nueva sesión</button></div>
    <section class="card"><div class="list">${state.workouts.length ? state.workouts.map(workoutRow).join("") : emptyState("Tu historial está listo para empezar.")}</div>
    ${state.workoutsCursor ? `<button class="btn ghost full history-more" data-action="history-more" ${state.workoutsLoading ? "disabled" : ""}>${state.workoutsLoading ? "Cargando…" : `Cargar sesiones anteriores al ${formatDate(state.workouts.at(-1).workoutDate)}`}</button>` : ""}</section>
  `;
}

function workoutRow(workout) {
  const exercises = new Set((workout.sets || []).map((set) => set.exercise)).size;
  return `<article class="list-item" data-key="workout:${workout.id}" data-exit="collapse"><div><strong>${escapeHtml(workout.name)}</strong><small>${formatDate(workout.workoutDate)} · ${workout.durationMinutes} min · ${exercises} ejercicios · ${(workout.sets || []).length} series</small></div><div class="row-actions"><button class="btn ghost icon-btn" data-action="edit-workout" data-id="${workout.id}" aria-label="Editar">${icon("pencil")}</button><button class="btn ghost icon-btn" data-action="delete-workout" data-id="${workout.id}" aria-label="Eliminar">${icon("trash")}</button></div></article>`;
}

// Gyms. The panel and the member list come from aggregated, paginated API
// routes; a member's own workouts never leave /api/workouts.
const ROLE_LABELS = { owner: "Dueño", coach: "Entrenador", member: "Socio" };
const RISK_DAYS = 10; // keep in sync with RISK_DAYS in src/worker.js
const ROLE_CHOICES = [
  ["owner", "Ve el panel, cambia roles, renueva el código y edita la marca."],
  ["coach", "Ve el panel, invita socios y asigna rutinas."],
  ["member", "Registra sus sesiones. No ve datos de nadie más."],
];

function normalizeInviteCode(value) {
  const code = String(value || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  return /^[A-HJ-NP-Z2-9]{8}$/.test(code) ? code : null;
}

// Gym brand. The owner picks a color; SETTA derives the whole accent family
// from it and sets those tokens on <html>, so every screen follows. A color too
// dark to read on the app's surfaces is lightened until it reaches 4.5:1.
const DEFAULT_BRAND = "#ff9d2e";
const BRAND_PRESETS = ["#ff9d2e", "#ff5a5f", "#ff5fa2", "#a78bfa", "#3fa7ff", "#22d3ee", "#34d399", "#a3e635", "#facc15"];
const hexRgb = (hex) => { const value = parseInt(hex.slice(1), 16); return [(value >> 16) & 255, (value >> 8) & 255, value & 255]; };
const rgbHex = (rgb) => `#${rgb.map((value) => Math.round(value).toString(16).padStart(2, "0")).join("")}`;
const mixRgb = (from, to, amount) => from.map((value, index) => value + (to[index] - value) * amount);

function luminance(rgb) {
  const [r, g, b] = rgb.map((value) => { const channel = value / 255; return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(a, b) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

const brandBase = {};
function brandTokens(hex) {
  if (!brandBase.surface) {
    const styles = getComputedStyle(document.documentElement);
    brandBase.surface = hexRgb(styles.getPropertyValue("--color-surface-1").trim());
    brandBase.ink = hexRgb(styles.getPropertyValue("--color-accent-ink").trim());
  }
  const white = [255, 255, 255];
  let accent = hexRgb(hex);
  let adjusted = false;
  for (let step = 0; step < 20 && contrastRatio(accent, brandBase.surface) < 4.5; step += 1) {
    accent = mixRgb(accent, white, 0.12);
    adjusted = true;
  }
  const light = mixRgb(accent, white, 0.2);
  const mid = mixRgb(accent, [0, 0, 0], 0.12);
  const strong = mixRgb(accent, [0, 0, 0], 0.2);
  const deep = mixRgb(accent, [0, 0, 0], 0.38);
  const ink = contrastRatio(accent, brandBase.ink) >= contrastRatio(accent, white) ? brandBase.ink : white;
  const triplet = (rgb) => rgb.map(Math.round).join(", ");
  return {
    adjusted,
    tokens: {
      "--accent-rgb": triplet(accent),
      "--accent-mid-rgb": triplet(mid),
      "--accent-strong-rgb": triplet(strong),
      "--accent-deep-rgb": triplet(deep),
      "--color-accent": rgbHex(accent),
      "--color-accent-light": rgbHex(light),
      "--color-accent-strong": rgbHex(strong),
      "--color-accent-deep": rgbHex(deep),
      "--color-accent-ink": rgbHex(ink),
      "--color-accent-soft": `rgba(${triplet(accent)}, .1)`,
      "--color-accent-line": `rgba(${triplet(accent)}, .28)`,
      "--gradient-accent": `linear-gradient(135deg, ${rgbHex(light)}, ${rgbHex(accent)} 52%, ${rgbHex(strong)})`,
      "--gradient-heat": `linear-gradient(90deg, ${rgbHex(deep)}, ${rgbHex(strong)}, ${rgbHex(accent)})`,
      "--shadow-accent": `0 8px 22px rgba(${triplet(strong)}, .2)`,
    },
  };
}

function brandStyle(hex) {
  return Object.entries(brandTokens(hex).tokens).map(([name, value]) => `${name}:${value}`).join(";");
}

let appliedBrand = null;
function applyBrand() {
  const gym = state.user ? activeGym() : null;
  const color = gym && gym.brandColor !== DEFAULT_BRAND ? gym.brandColor : null;
  if (color === appliedBrand) return;
  const root = document.documentElement;
  if (appliedBrand) for (const name of Object.keys(brandTokens(appliedBrand).tokens)) root.style.removeProperty(name);
  if (color) for (const [name, value] of Object.entries(brandTokens(color).tokens)) root.style.setProperty(name, value);
  appliedBrand = color;
}

function isStaff(gym) {
  return Boolean(gym) && (gym.role === "owner" || gym.role === "coach");
}

function activeGym() {
  return state.gyms.find((gym) => gym.id === state.gymId) || state.gyms[0] || null;
}

function gymStorageKey() { return `setta-gym:${state.user?.id || "guest"}`; }

function emptyMembers() {
  return { key: null, items: [], nextOffset: 0, loading: false, error: false };
}

function emptyRoutines() {
  return { key: null, items: [], loading: false, error: false };
}

function emptyPanel() {
  return { key: null, data: null, loading: false, error: false, loadedAt: 0 };
}

// Coming back to the tab after a minute reloads the panel and the list.
function refreshGymIfStale() {
  if (Date.now() - state.gymPanel.loadedAt < 60_000) return;
  state.gymPanel = emptyPanel();
  state.gymMembers = emptyMembers();
}

async function loadGymPanel() {
  const gym = activeGym();
  if (!isStaff(gym) || state.gymPanel.loading) return;
  const key = gym.id;
  state.gymPanel = { ...emptyPanel(), key, loading: true };
  try {
    const data = await api(`/api/gyms/${gym.id}/dashboard`);
    if (state.gymPanel.key !== key) return;
    state.gymPanel = { key, data, loading: false, error: false, loadedAt: Date.now() };
  } catch {
    if (state.gymPanel.key === key) state.gymPanel = { ...state.gymPanel, loading: false, error: true };
  }
  render();
}

async function loadGyms() {
  try {
    state.gyms = (await api("/api/gyms")).gyms || [];
  } catch {
    state.gyms = [];
  }
  let saved = null;
  try { saved = Number(localStorage.getItem(gymStorageKey())); } catch {}
  state.gymId = (state.gyms.find((gym) => gym.id === saved) || state.gyms[0])?.id ?? null;
}

function selectGym(id) {
  state.gymId = id;
  state.gymMembers = emptyMembers();
  state.gymRoutines = emptyRoutines();
  state.routineDraft = null;
  state.gymPanel = emptyPanel();
  state.finance = emptyPanel();
  state.payDraft = null;
  state.expenseDraft = null;
  try { localStorage.setItem(gymStorageKey(), String(id)); } catch {}
}

async function loadInvitePreview() {
  if (!state.gymInvite.code) return;
  try {
    state.gymInvite.preview = (await api(`/api/gyms/invite?code=${encodeURIComponent(state.gymInvite.code)}`)).gym;
  } catch (error) {
    state.gymInvite.error = error.message;
  }
}

function openGymJoin() {
  state.gymForm.code = state.gymInvite.code || "";
  state.modal = "gym-join";
}

function clearGymInvite() {
  state.gymInvite = { code: null, preview: null };
  const url = new URL(location.href);
  if (url.searchParams.has("gym")) {
    url.searchParams.delete("gym");
    history.replaceState({}, "", `${url.pathname}${url.search}${url.hash}`);
  }
}

function dismissGymJoin() {
  clearGymInvite();
  state.modal = null;
  continueOnboarding();
  render();
}

async function joinGym() {
  const code = normalizeInviteCode(state.gymForm.code);
  if (!code) return toast("El código tiene 8 letras y números.", "error");
  try {
    const { gym } = await api("/api/gyms/join", { method: "POST", body: JSON.stringify({ code }) });
    clearGymInvite();
    await loadGyms();
    selectGym(gym.id);
    state.modal = null;
    toast(`Ya eres parte de ${gym.name}.`);
    continueOnboarding();
    render();
  } catch (error) {
    toast(error.message, "error");
  }
}

async function createGym() {
  const name = state.gymForm.name.replace(/\s+/g, " ").trim();
  if (name.length < 2) return toast("Escribe el nombre del gimnasio.", "error");
  try {
    const { gym } = await api("/api/gyms", { method: "POST", body: JSON.stringify({ name }) });
    await loadGyms();
    selectGym(gym.id);
    state.modal = null;
    state.tab = "gym";
    toast(`${gym.name} está listo. Comparte el código para invitar a tus socios.`);
    render();
  } catch (error) {
    toast(error.message, "error");
  }
}

async function leaveGym() {
  const gym = state.gyms.find((item) => item.id === state.gymLeaveId);
  if (!gym) return;
  try {
    await api(`/api/gyms/${gym.id}/leave`, { method: "POST" });
    state.assignedRoutines = state.assignedRoutines.filter((routine) => routine.gymId !== gym.id);
    await loadGyms();
    state.gymMembers = emptyMembers();
    openProfile();
    toast(`Saliste de ${gym.name}.`);
    render();
  } catch (error) {
    toast(error.message, "error");
  }
}

async function rotateInviteCode() {
  const gym = activeGym();
  try {
    const { gym: updated } = await api(`/api/gyms/${gym.id}/invite`, { method: "POST" });
    Object.assign(gym, updated);
    state.modal = null;
    toast("Código nuevo listo. El anterior ya no sirve.");
    render();
  } catch (error) {
    toast(error.message, "error");
  }
}

function inviteLink(gym) {
  return `${location.origin}/?gym=${gym.inviteCode}`;
}

async function copyInviteLink() {
  const link = inviteLink(activeGym());
  try {
    await navigator.clipboard.writeText(link);
    toast("Enlace copiado. Pégalo en WhatsApp o donde quieras.");
  } catch {
    toast(link);
  }
}

async function shareInviteLink() {
  const gym = activeGym();
  try {
    await navigator.share({ title: gym.name, text: `Únete a ${gym.name} en SETTA`, url: inviteLink(gym) });
  } catch {
    // Closing the share sheet is not an error worth showing.
  }
}

async function loadGymMembers(more = false) {
  const gym = activeGym();
  if (!isStaff(gym)) return;
  const key = `${gym.id}:${state.gymFilter}`;
  const list = state.gymMembers;
  if (list.loading || (!more && list.key === key)) return;
  const keep = more && list.key === key;
  const offset = keep ? list.nextOffset : 0;
  if (offset === null) return;
  state.gymMembers = { key, items: keep ? list.items : [], nextOffset: offset, loading: true, error: false };
  try {
    const data = await api(`/api/gyms/${gym.id}/members?filter=${state.gymFilter}&offset=${offset}&limit=25`);
    if (state.gymMembers.key !== key) return;
    state.gymMembers = { key, items: [...state.gymMembers.items, ...data.members], nextOffset: data.nextOffset, loading: false, error: false };
  } catch {
    if (state.gymMembers.key === key) state.gymMembers = { ...state.gymMembers, loading: false, error: true };
  }
  render();
}

async function saveGymRole() {
  const gym = activeGym();
  const member = state.gymMembers.items.find((item) => item.userId === state.gymMemberId);
  const role = state.gymRoleDraft;
  if (!member) return;
  try {
    await api(`/api/gyms/${gym.id}/members/${member.userId}`, { method: "PATCH", body: JSON.stringify({ role }) });
    member.role = role;
    state.modal = null;
    toast(`${member.displayName} ahora es ${ROLE_LABELS[role].toLowerCase()}.`);
    if (member.userId === state.user.id) await loadGyms();
    if (state.gymFilter !== "all") state.gymMembers = emptyMembers();
    state.gymPanel = emptyPanel();
    render();
  } catch (error) {
    toast(error.message, "error");
  }
}

function renderGym() {
  const gym = activeGym();
  if (state.routineDraft) return renderRoutineEditor();
  const staffGyms = state.gyms.filter(isStaff);
  if (state.gymRoutines.key !== gym.id && !state.gymRoutines.loading) queueMicrotask(loadGymRoutines);
  if (state.gymPanel.key !== gym.id && !state.gymPanel.loading) queueMicrotask(loadGymPanel);
  if (state.gymMembers.key !== `${gym.id}:${state.gymFilter}` && !state.gymMembers.loading) queueMicrotask(() => loadGymMembers());
  const panel = state.gymPanel.key === gym.id ? state.gymPanel.data : null;
  // A gym nobody has joined yet starts with its invite.
  const empty = panel && !panel.summary.members;
  const finance = gym.role === "owner" && state.gymView === "finance";
  const views = gym.role === "owner" ? `<div class="routine-switcher gym-view-switcher" role="tablist" aria-label="Sección del gimnasio">${[["panel", "Panel"], ["finance", "Finanzas"]].map(([value, label]) => `<button role="tab" aria-selected="${state.gymView === value}" class="${state.gymView === value ? "active" : ""}" data-action="gym-view" data-view="${value}">${label}</button>`).join("")}</div>` : "";
  const head = `
    <div class="page-head"><div><p class="section-label">GIMNASIO · ${ROLE_LABELS[gym.role].toUpperCase()}</p><h1 class="page-title">${escapeHtml(gym.name)}</h1><p class="muted">${finance ? "Balanced Scorecard, churn, ingresos y costos del gimnasio." : "Quién entrena, quién se está alejando y qué récords hubo esta semana."}</p></div></div>
    ${staffGyms.length > 1 ? `<div class="routine-switcher gym-switcher" role="tablist" aria-label="Elegir gimnasio">${staffGyms.map((item) => `<button role="tab" aria-selected="${item.id === gym.id}" class="${item.id === gym.id ? "active" : ""}" data-action="gym-select" data-gym-id="${item.id}">${escapeHtml(item.name)}</button>`).join("")}</div>` : ""}
    ${views}`;
  if (finance) return head + renderFinance(gym);
  return `${head}
    ${empty ? renderInviteCard(gym) : ""}
    ${renderGymStats(panel)}
    ${renderMembersCard(gym)}
    ${renderRoutinesCard(gym)}
    ${renderGymRecords(panel)}
    ${empty ? "" : renderInviteCard(gym)}
    ${gym.role === "owner" ? renderBrandCard(gym) : ""}
  `;
}

function renderBrandCard(gym) {
  if (state.brandDraft?.gymId !== gym.id) state.brandDraft = { gymId: gym.id, name: gym.name, color: gym.brandColor };
  const draft = state.brandDraft;
  const { adjusted } = brandTokens(draft.color);
  const changed = draft.name.trim() !== gym.name || draft.color !== gym.brandColor;
  return `<section class="card brand-card">
    <p class="section-label">MARCA</p><h2>Nombre y color</h2>
    <p class="muted">Tus socios ven el nombre y el color del gimnasio en toda la app.</p>
    <div class="form-grid brand-form">
      <label class="field">Nombre del gimnasio<input data-brand-field="name" value="${escapeHtml(draft.name)}" maxlength="60" /></label>
      <div class="field"><span>Color</span><div class="swatches" role="radiogroup" aria-label="Color de marca">${BRAND_PRESETS.map((color) => `<button type="button" class="swatch ${draft.color === color ? "active" : ""}" role="radio" aria-checked="${draft.color === color}" aria-label="Color ${color}" data-action="brand-pick" data-color="${color}" data-style="--swatch:${color}"></button>`).join("")}${BRAND_PRESETS.includes(draft.color) ? `<label class="swatch custom" aria-label="Elegir otro color">${icon("plus")}<input type="color" data-brand-field="color" value="${escapeHtml(draft.color)}" /></label>` : `<label class="swatch custom active" aria-label="Otro color, ${escapeHtml(draft.color)}" data-style="--swatch:${escapeHtml(draft.color)}"><input type="color" data-brand-field="color" value="${escapeHtml(draft.color)}" /></label>`}</div></div>
      <div class="brand-preview" data-style="${brandStyle(draft.color)}" aria-hidden="true"><p class="section-label">${escapeHtml((draft.name.trim() || gym.name).toUpperCase())}</p><div><span class="pill">Meta cumplida</span><span class="btn">Guardar entrenamiento</span></div><i class="week-meter"><b></b></i></div>
      ${adjusted ? '<p class="chart-note">Aclaramos un poco este color para que se lea sobre el fondo oscuro.</p>' : ""}
    </div>
    <button class="btn full brand-save" data-action="brand-save" ${changed ? "" : "disabled"}>Guardar marca</button>
  </section>`;
}

async function saveBrand() {
  const gym = activeGym();
  const draft = state.brandDraft;
  const name = draft.name.replace(/\s+/g, " ").trim();
  if (name.length < 2) return toast("El nombre del gimnasio debe tener al menos 2 caracteres.", "error");
  try {
    const { gym: updated } = await api(`/api/gyms/${gym.id}`, { method: "PATCH", body: JSON.stringify({ name, brandColor: draft.color }) });
    Object.assign(gym, updated);
    state.brandDraft = null;
    toast("Marca guardada. Tus socios la verán al abrir SETTA.");
    render();
  } catch (error) {
    toast(error.message, "error");
  }
}

function renderGymStats(panel) {
  const summary = panel?.summary;
  const value = (number) => (summary ? formatNumber(number) : "—");
  const share = summary?.members ? `${Math.round((summary.trainedThisWeek / summary.members) * 100)} % de los socios` : "";
  return `<section class="card gym-stats-card">
    <p class="section-label">ESTA SEMANA</p><h2>Adherencia del gimnasio</h2>
    <div class="gym-stats">
      <div><small>SOCIOS</small><strong>${value(summary?.members)}</strong><span>con la cuenta activa</span></div>
      <div><small>ENTRENARON</small><strong>${value(summary?.trainedThisWeek)}</strong><span>${share || "esta semana"}</span></div>
      <div><small>CUMPLEN SU META</small><strong>${value(summary?.metGoal)}</strong><span>${summary ? `${formatNumber(summary.sessionsThisWeek)} ${summary.sessionsThisWeek === 1 ? "sesión" : "sesiones"} en total` : "días por semana"}</span></div>
      <div class="${summary?.atRisk ? "is-risk" : ""}"><small>EN RIESGO</small><strong>${value(summary?.atRisk)}</strong><span>${RISK_DAYS} días o más sin registrar</span></div>
    </div>
    ${state.gymPanel.error ? '<div class="notice warning list-status">No se pudo cargar el panel. <button class="inline-link" data-action="gym-panel-retry">Reintentar</button></div>' : ""}
  </section>`;
}

function renderGymRecords(panel) {
  const records = panel?.records || [];
  const count = panel?.recordCount || 0;
  return `<section class="card gym-records-card">
    <p class="section-label">RÉCORDS DE LA SEMANA</p><h2>${count ? `${count} ${count === 1 ? "récord nuevo" : "récords nuevos"}` : "Récords nuevos"}</h2>
    <div class="list record-list">${records.length ? records.map((record, index) => `<article class="list-item record-row" data-key="record:${index}:${record.userId}"><div><strong>${escapeHtml(record.displayName)}</strong><small>${escapeHtml(record.exercise)}</small></div><div class="record-value"><strong>${formatWeight(record.best, weightUnit(), 1)}</strong><small>+${formatNumber(Math.round(((record.best - record.previous) / record.previous) * 1000) / 10)} %</small></div></article>`).join("") : panel ? emptyState("Aún no hay récords esta semana.") : '<p class="muted list-status">Cargando…</p>'}</div>
    <p class="chart-note">${count > records.length ? "Se muestran los 10 que más mejoraron. " : ""}1RM estimado con la mejor serie de la semana frente a la mejor del año anterior.</p>
  </section>`;
}

function renderInviteCard(gym) {
  const code = gym.inviteCode;
  return `<section class="card invite-card">
    <div class="invite-qr" data-key="qr:${code}">${qrSvg(inviteLink(gym), `Código QR para unirse a ${gym.name}`)}</div>
    <div class="invite-body">
      <p class="section-label">INVITACIÓN</p><h2>Únete con este código</h2>
      <p class="muted">Pon el QR en la recepción o comparte el enlace por WhatsApp. Cada persona confirma antes de unirse.</p>
      <strong class="invite-code" aria-label="Código ${[...code].join(" ")}">${code.slice(0, 4)} ${code.slice(4)}</strong>
      <div class="invite-actions">
        <button class="btn secondary" data-action="gym-copy-link">${icon("copy")}Copiar enlace</button>
        ${navigator.share ? `<button class="btn secondary" data-action="gym-share-link">${icon("share")}Compartir</button>` : ""}
        ${gym.role === "owner" ? `<button class="btn ghost" data-action="gym-rotate-code">${icon("refresh")}Nuevo código</button>` : ""}
      </div>
    </div>
  </section>`;
}

function renderMembersCard(gym) {
  const list = state.gymMembers;
  const filters = [["risk", "En riesgo"], ["all", "Todos"], ["staff", "Equipo"]];
  const emptyText = state.gymFilter === "risk" ? `Nadie lleva ${RISK_DAYS} días o más sin registrar.` : "Aún no se ha unido nadie. Comparte el código de invitación.";
  const rows = list.items.map((member) => memberRow(member, gym)).join("");
  return `<section class="card members-card">
    <p class="section-label">PERSONAS</p><h2>Socios y equipo</h2>
    <div class="routine-switcher" role="tablist" aria-label="Filtrar personas">${filters.map(([value, label]) => `<button role="tab" aria-selected="${state.gymFilter === value}" class="${state.gymFilter === value ? "active" : ""}" data-action="gym-filter" data-filter="${value}">${label}</button>`).join("")}</div>
    <div class="list member-list" data-key="members:${list.key}">${rows || (list.loading || !list.key ? '<p class="muted list-status">Cargando…</p>' : list.error ? "" : emptyState(emptyText))}</div>
    ${list.error ? `<div class="notice warning list-status">No se pudo cargar la lista. <button class="inline-link" data-action="gym-members-retry">Reintentar</button></div>` : ""}
    ${list.items.length && list.nextOffset !== null ? `<button class="btn ghost full" data-action="gym-members-more" ${list.loading ? "disabled" : ""}>${list.loading ? "Cargando…" : "Cargar más"}</button>` : ""}
  </section>`;
}

// ---------------------------------------------------------------- SETTA administration
// SETTA's own business: which gyms are clients, what they pay SETTA, SETTA's
// costs and its scorecard. Of a gym's members it only shows counts.
const CONTRACT_LABELS = { piloto: "Piloto", activo: "Activo", cancelado: "Cancelado" };
const SETTA_COST_LABELS = { nomina: "Nómina (tu sueldo con IESS y beneficios)", ventas: "Ventas (comisiones u otros gastos de venta)", infraestructura: "Infraestructura (Cloudflare, correo, dominio)", herramientas: "Herramientas", marketing: "Marketing (campañas pagadas)", otros: "Otros" };
// Monthly costs of the year-1 model approved for SETTA (a one-person team: the founder builds, sells and supports), shown as a reference next to the form.
const SETTA_COST_REFERENCE = { nomina: 1894.92, infraestructura: 26, marketing: 300 };

function emptyAdmin() {
  return { overview: emptyPanel(), forecast: emptyPanel(), gyms: emptyPanel(), charges: emptyPanel(), gym: emptyPanel(), gymId: null, contract: null, costs: null, chargeMonth: null, market: null, churnView: "with", planScenario: "base", forecastTech: false, churn: emptyPanel(), advisor: freshChat() };
}

// ---------------------------------------------------------------- line charts
// One component for every chart: lines only, one y-axis, a legend, and a column
// per month that shows every value on hover or tap. Series classes set the
// color: s-real (what happened), s-1/s-2/s-3 (the three forecast models or
// other measures), s-ref (costs) and s-goal (a target), both dashed.
function niceTop(value) {
  if (!(value > 0)) return 1;
  const power = 10 ** Math.floor(Math.log10(value));
  const step = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((s) => s * power >= value);
  return step * power;
}

function lineChart({ id, label, months, series, format = (v) => money(v), divider = null, dividerLabel = "Hoy", height = "md", note = "" }) {
  const n = months.length;
  const values = series.flatMap((s) => s.values.filter((v) => Number.isFinite(v)));
  const top = niceTop(Math.max(0, ...values));
  const x = (i) => ((i + 0.5) / n) * 100;
  const y = (v) => 100 - (Math.max(0, v) / top) * 100;
  const path = (list) => {
    let d = "";
    let open = false;
    list.forEach((v, i) => {
      if (!Number.isFinite(v)) { open = false; return; }
      d += `${open ? "L" : "M"}${x(i).toFixed(2)} ${y(v).toFixed(2)}`;
      open = true;
    });
    return d;
  };
  const grid = [0.25, 0.5, 0.75, 1].map((f) => `<line class="lc-grid" x1="0" x2="100" y1="${y(top * f).toFixed(2)}" y2="${y(top * f).toFixed(2)}" />`).join("");
  const future = divider === null ? "" : `<rect class="lc-future" x="${((divider + 1) / n * 100).toFixed(2)}" y="0" width="${(100 - (divider + 1) / n * 100).toFixed(2)}" height="100" />`;
  const lines = series.map((s) => `<path class="lc-line ${s.cls}${s.dashed ? " is-dashed" : ""}" d="${path(s.values)}" />`).join("");
  const axis = [0, 0.5, 1].map((f) => `<span data-style="top:${y(top * f).toFixed(2)}%">${format(top * f)}</span>`).join("");
  const every = n > 18 ? 3 : n > 12 ? 2 : 1;
  // On a phone only every other shown label stays (is-minor hides the rest).
  const xLabels = months.map((month, i) => `<span class="${(i % every !== 0 || (i / every) % 2 === 1) ? "is-minor" : ""}" data-style="left:${x(i).toFixed(2)}%">${i % every === 0 || i === n - 1 ? `${MONTH_NAMES[Number(month.slice(5, 7)) - 1]}${month.slice(5, 7) === "01" || i === 0 ? ` ${month.slice(2, 4)}` : ""}` : ""}</span>`).join("");
  const hits = months.map((month, i) => {
    const shown = series.filter((s) => Number.isFinite(s.values[i]) && !(s.tipSkip || []).includes(i));
    if (!shown.length) return "";
    const dots = shown.map((s) => `<i class="lc-dot ${s.cls}" data-style="top:${y(s.values[i]).toFixed(2)}%"></i>`).join("");
    const rows = shown.map((s) => `<span><i class="lc-swatch ${s.cls}${s.dashed ? " is-dashed" : ""}"></i>${escapeHtml(s.label)}<b>${format(s.values[i])}</b></span>`).join("");
    const side = x(i) > 50 ? " is-left" : "";
    return `<div class="lc-hit" tabindex="0" data-style="left:${(i / n * 100).toFixed(2)}%;width:${(100 / n).toFixed(2)}%" aria-label="${escapeHtml(`${monthLabel(month)}: ${shown.map((s) => `${s.label} ${format(s.values[i])}`).join(", ")}`)}">
      <span class="lc-guide"></span>${dots}<div class="lc-tip${side}"><strong>${monthLabel(month)}${divider !== null && i > divider ? " · proyección" : ""}</strong>${rows}</div></div>`;
  }).join("");
  const legend = series.length > 1 ? `<div class="lc-legend">${series.map((s) => `<span><i class="lc-swatch ${s.cls}${s.dashed ? " is-dashed" : ""}"></i>${escapeHtml(s.label)}</span>`).join("")}</div>` : "";
  const dividerMark = divider === null ? "" : `<span class="lc-divider" data-style="left:${((divider + 1) / n * 100).toFixed(2)}%"><b>${escapeHtml(dividerLabel)}</b></span>`;
  return `<figure class="line-chart is-${height}" data-key="chart:${id}">
    ${legend}
    <div class="lc-body">
      <div class="lc-yaxis" aria-hidden="true">${axis}</div>
      <div class="lc-plot" role="img" aria-label="${escapeHtml(label)}">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${future}${grid}<line class="lc-base" x1="0" x2="100" y1="100" y2="100" />${lines}</svg>
        ${dividerMark}
        <div class="lc-hits">${hits}</div>
      </div>
    </div>
    <div class="lc-xaxis" aria-hidden="true">${xLabels}</div>
    ${note ? `<figcaption class="chart-note">${note}</figcaption>` : ""}
  </figure>`;
}

// A small trend line for a stat tile, with the change against the previous month.
function sparkline(values, { format = formatNumber, better = "higher" } = {}) {
  const list = values.filter((v) => Number.isFinite(v));
  if (list.length < 2) return "";
  const top = Math.max(...list);
  const bottom = Math.min(...list);
  const span = top - bottom || 1;
  const points = list.map((v, i) => `${(i / (list.length - 1) * 100).toFixed(2)},${(90 - ((v - bottom) / span) * 80).toFixed(2)}`).join(" ");
  const change = list[list.length - 1] - list[list.length - 2];
  const good = change === 0 ? "is-flat" : (change > 0) === (better === "higher") ? "is-up" : "is-down";
  const arrow = change > 0 ? "▲" : change < 0 ? "▼" : "＝";
  return `<svg class="sparkline" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polyline points="${points}" /></svg>
    <em class="tile-delta ${good}">${arrow} ${change === 0 ? "igual" : format(Math.abs(change))} vs. mes anterior</em>`;
}

async function loadAdminPart(part, path) {
  const admin = state.admin;
  if (admin[part].loading) return;
  admin[part] = { ...emptyPanel(), key: path, loading: true };
  try {
    const data = await api(path);
    if (state.admin !== admin || admin[part].key !== path) return;
    admin[part] = { key: path, data, loading: false, error: false, loadedAt: Date.now() };
    if (part === "overview" && !admin.costs) fillAdminCosts(data.referenceMonth);
    if (part === "gym") admin.contract = contractDraft(data);
  } catch {
    if (state.admin === admin && admin[part].key === path) admin[part] = { ...admin[part], loading: false, error: true };
  }
  render();
}

function adminData(part, path) {
  const panel = state.admin[part];
  if (panel.key !== path && !panel.loading) queueMicrotask(() => loadAdminPart(part, path));
  return panel.key === path ? panel.data : null;
}

function reloadAdmin(...parts) {
  for (const part of parts) state.admin[part] = emptyPanel();
  render();
}

function adminStatus(panel, label) {
  if (panel.error) return `<section class="card"><div class="notice warning">No se pudo cargar ${label}. <button class="inline-link" data-action="admin-retry">Reintentar</button></div></section>`;
  return '<section class="card"><p class="muted list-status">Cargando…</p></section>';
}

function renderAdmin() {
  const titles = {
    "admin-summary": ["Resumen", "Cómo va SETTA como empresa: clientes, ingreso recurrente, costos y su Balanced Scorecard."],
    "admin-forecast": ["Proyección", "Cuántos gimnasios y cuánto dinero esperamos en los próximos 12 meses, mes a mes y en tres caminos."],
    "admin-gyms": ["Gimnasios", "Todos los gimnasios que usan SETTA, su contrato y cuánto usan la app."],
    "admin-charges": ["Cobros", "Licencias y fees de mantenimiento que SETTA cobra a cada gimnasio."],
    "admin-costs": ["Costos", "Lo que le cuesta a SETTA operar cada mes."],
  };
  const [title, lead] = state.tab === "admin-gyms" && state.admin.gymId ? ["Gimnasio", "Contrato, cobros y uso de la app."] : titles[state.tab];
  const head = `<div class="page-head"><div><p class="section-label">SETTA · ADMINISTRACIÓN</p><h1 class="page-title">${title}</h1><p class="muted">${lead}</p></div></div>`;
  if (state.tab === "admin-gyms") return head + (state.admin.gymId ? renderAdminGym() : renderAdminGyms());
  if (state.tab === "admin-charges") return head + renderAdminCharges();
  if (state.tab === "admin-costs") return head + renderAdminCosts();
  if (state.tab === "admin-forecast") return head + renderAdminForecast();
  return head + renderAdminSummary();
}

function renderAdminSummary() {
  const data = adminData("overview", "/api/admin/overview");
  if (!data) return adminStatus(state.admin.overview, "el resumen");
  const totals = data.totals;
  const rows = data.months.slice(-12);
  const trend = (key) => rows.map((row) => row[key]);
  const tiles = `<section class="card gym-stats-card"><p class="section-label">HOY · ${monthLabel(data.today.slice(0, 7)).toUpperCase()}</p><h2>Clientes e ingreso recurrente</h2>
    <div class="gym-stats has-trend">
      <div><small>PAGANDO</small><strong>${formatNumber(totals.payingGyms)}</strong><span>gimnasios con contrato activo</span>${sparkline(trend("payingGyms"))}</div>
      <div><small>EN PILOTO</small><strong>${formatNumber(totals.pilotGyms)}</strong><span>gimnasios probando gratis</span>${sparkline(trend("pilotGyms"))}</div>
      <div><small>MRR</small><strong>${money(totals.mrr)}</strong><span>fees de mantenimiento al mes</span>${sparkline(trend("mrr"), { format: (v) => money(v) })}</div>
      <div><small>ARR</small><strong>${money(totals.mrr * 12)}</strong><span>MRR × 12</span>${sparkline(rows.map((row) => row.mrr * 12), { format: (v) => money(v) })}</div>
    </div></section>`;
  const year = totals.year;
  const yearCard = year ? `<section class="card gym-stats-card"><p class="section-label">ÚLTIMOS 12 MESES · ${monthLabel(year.from).toUpperCase()} A ${monthLabel(year.to).toUpperCase()}</p><h2>Ingresos del año de operación</h2>
    <div class="gym-stats">
      <div><small>LICENCIAS</small><strong>${money(year.licenses)}</strong><span>implementaciones cobradas</span></div>
      <div><small>FEES</small><strong>${money(year.fees)}</strong><span>mantenimiento cobrado</span></div>
      <div><small>INGRESOS</small><strong>${money(year.revenue)}</strong><span>licencias + fees</span></div>
      <div><small>RESULTADO</small><strong class="${year.result < 0 ? "is-negative" : ""}">${money(year.result)}</strong><span>ingresos − costos (${money(year.costs)})</span></div>
    </div></section>` : "";
  const ref = rows.find((row) => row.month === data.referenceMonth) || rows[rows.length - 1];
  const gap = ref.costs === null ? null : ref.costs - ref.mrr;
  const chart = `<section class="card chart-card"><p class="section-label">INGRESO RECURRENTE</p><h2>MRR frente a costos</h2>
    <p class="muted">${gap === null ? "Registra los costos del mes para ver cuánto falta para el equilibrio." : gap > 0 ? `En ${monthLabel(ref.month)} el MRR cubre ${percent(ref.mrr / ref.costs)} de los costos: faltan ${money(gap)} al mes para el punto de equilibrio.` : `En ${monthLabel(ref.month)} el MRR ya cubre los costos.`} Cuando la línea del MRR cruce la de costos, SETTA se paga sola con lo recurrente.</p>
    ${lineChart({
      id: "summary-mrr", label: "MRR, cobrado y costos por mes", months: rows.filter((row) => row.complete).map((row) => row.month),
      series: [
        { label: "MRR", cls: "s-real", values: rows.filter((row) => row.complete).map((row) => row.mrr) },
        { label: "Cobrado (licencias + fees)", cls: "s-3", values: rows.filter((row) => row.complete).map((row) => row.revenue) },
        { label: "Costos", cls: "s-ref", dashed: true, values: rows.filter((row) => row.complete).map((row) => row.costs) },
      ],
      note: "Meses completos. Pasa el cursor o toca un mes para ver sus valores. Cobrado sube los meses en que entra una licencia.",
    })}</section>`;
  const table = `<section class="card money-card"><p class="section-label">MES A MES</p><h2>Clientes, ingresos y costos</h2>
    <div class="money-table admin-table" role="table" aria-label="Clientes, ingresos y costos por mes">
      <div class="money-row money-head" role="row"><span role="columnheader">Mes</span><span role="columnheader">Pagando</span><span role="columnheader">MRR</span><span role="columnheader">Cobrado</span><span role="columnheader">Costos</span><span role="columnheader">Resultado</span></div>
      ${rows.slice().reverse().map((row) => `<div class="money-row" role="row"><span role="cell">${monthLabel(row.month)}${row.complete ? "" : " (en curso)"}</span><span role="cell">${row.payingGyms}${row.pilotGyms ? ` +${row.pilotGyms}p` : ""}</span><span role="cell">${money(row.mrr)}</span><span role="cell">${row.revenue ? money(row.revenue) : "—"}</span><span role="cell">${row.costs === null ? "—" : money(row.costs)}</span><span role="cell" class="${row.result !== null && row.result < 0 ? "is-negative" : ""}">${row.result === null ? "—" : money(row.result)}</span></div>`).join("")}
    </div>
    <p class="chart-note">«+Np»: gimnasios en piloto ese mes. Cobrado incluye licencias y fees pagados. Resultado = cobrado − costos.</p></section>`;
  const strategy = data.objectives ? `<section class="card strategy-card"><p class="section-label">ESTRATEGIA Y MAPA ESTRATÉGICO</p><h2>Qué tiene que pasar para que SETTA gane</h2>
    <p class="strategy-statement">${escapeHtml(data.strategy)}</p>
    <div class="strategy-map">${PERSPECTIVES.map(([name]) => `<div class="strategy-layer"><small>${name.toUpperCase()}</small><div class="strategy-objectives">${data.objectives.filter((o) => o.perspective === name).map((o) => `<span class="strategy-objective"><b>${o.id}</b> ${escapeHtml(o.name)}${o.drives.length ? `<em>→ ${o.drives.join(", ")}</em>` : ""}</span>`).join("")}</div></div>`).join("")}</div>
    <p class="chart-note">Cada flecha es una hipótesis de causa y efecto: si el objetivo de abajo mejora, el de arriba debería mejorar. Se revisa cada trimestre con los datos; si un impulsor está en meta y su resultado no, la hipótesis está mal y se cambia.</p></section>` : "";
  const scorecard = renderScorecard({ ...data, today: data.today }, {
    label: "BALANCED SCORECARD DE SETTA",
    lead: "Cada perspectiva responde una pregunta del dueño de SETTA. Los indicadores de resultado dicen si se logró el objetivo; los impulsores avisan antes y cada uno trae la iniciativa a lanzar si queda bajo meta.",
    questions: {
      "Financiera": "¿SETTA gana más de lo que gasta y el ingreso recurrente crece?",
      "Cliente": "¿Ganamos gimnasios del mercado objetivo y los retenemos?",
      "Procesos internos": "¿Vendemos bien (pilotos que convierten, a bajo costo) y mantenemos sanos a los clientes?",
      "Aprendizaje y crecimiento": "¿El producto crea hábito y la plataforma escala con IA y bajo costo?",
    },
  });
  const churn = adminData("churn", "/api/admin/churn");
  return tiles + yearCard + renderAdvisor(data, churn) + strategy + scorecard + chart + table;
}

// Each Bass scenario keeps its color in every chart, card and table of the forecast.
// Short scenario names for table headers on a phone, where the full ones overrun the column.
const SCENARIO_SHORT = { conservador: "Cons.", base: "Base", optimista: "Opt." };
const SCENARIO_CLASSES = { conservador: "s-2", base: "s-1", optimista: "s-3" };
const COMPARISON_CLASSES = { linear: "s-1", holt: "s-2", funnel: "s-3" };

function marketDraft(data) {
  return Object.fromEntries(data.bass.market.map((row) => [row.scenario, { gyms: row.gyms === null ? "" : String(row.gyms), basis: row.basis || "" }]));
}

function renderMarketCard(data) {
  if (!state.admin.market) state.admin.market = marketDraft(data);
  const draft = state.admin.market;
  const rows = data.bass.market.map((row) => `<div class="market-row">
      <span class="scenario-tag"><i class="lc-swatch ${SCENARIO_CLASSES[row.scenario]}"></i>${row.label}</span>
      <label class="field">Gimnasios (m)<input data-market="${row.scenario}:gyms" inputmode="numeric" value="${escapeHtml(draft[row.scenario].gyms)}" placeholder="${row.scenario === "conservador" ? data.bass.pilots : ""}" /></label>
      <label class="field">De dónde sale<input data-market="${row.scenario}:basis" maxlength="160" value="${escapeHtml(draft[row.scenario].basis)}" placeholder="Ej.: gimnasios contactados en el año 1" /></label>
    </div>`).join("");
  return `<section class="card market-card"><p class="section-label">TAMAÑO DEL MERCADO (m)</p><h2>Cuántos gimnasios pueden llegar a usar SETTA</h2>
    <p class="muted">Con solo ${data.bass.adopted} gimnasios que ya pagan, los datos todavía no dicen cuál es el mercado: el error del ajuste es casi el mismo con cualquier m. Por eso cada escenario toma un tamaño del embudo comercial y Bass ajusta p y q con ese tamaño. Hoy hay ${data.bass.pilots} gimnasios que hicieron piloto.</p>
    <div class="market-grid">${rows}</div>
    <button class="btn full" data-action="admin-market-save">Guardar tamaños del mercado</button></section>`;
}

function renderAdminForecast() {
  const data = adminData("forecast", "/api/admin/forecast");
  if (!data) return adminStatus(state.admin.forecast, "la proyección");
  const history = data.history;
  const ref = history[history.length - 1];
  const at = history.length - 1;
  const months = [...history.map((row) => row.month), ...data.future];
  const goal = data.goal;
  const goalPct = Math.round((goal.factor - 1) * 100);
  const lastFuture = data.future[data.future.length - 1];
  const models = data.models.filter((m) => !m.error);
  const broken = data.models.filter((m) => m.error);
  const cls = (m) => SCENARIO_CLASSES[m.key];
  const number1 = (v) => new Intl.NumberFormat("es-EC", { maximumFractionDigits: 1 }).format(v);
  const decimals = (v, digits) => new Intl.NumberFormat("es-EC", { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(v);
  const fmtShort = (v) => (Math.abs(v) >= 10000 ? `$${new Intl.NumberFormat("es-EC", { maximumFractionDigits: 1 }).format(v / 1000)} mil` : money(v));
  const gymsNeeded = data.averageFee && data.costsAhead ? Math.ceil(data.costsAhead / data.averageFee) : null;

  const explainer = `<section class="card bass-card"><p class="section-label">MODELO DE DIFUSIÓN DE BASS</p><h2>Cómo se riega SETTA entre los gimnasios</h2>
    <p class="muted">Bass predice cuántos gimnasios adoptan SETTA cada mes. Unos lo adoptan por su cuenta (innovadores) y otros porque ven que otros gimnasios ya lo usan (imitadores). Mientras más gimnasios lo usan, más rápido se suman los demás, hasta que el mercado se llena.</p>
    <div class="bass-formula" aria-label="Gimnasios nuevos del mes igual a p más q por N sobre m, por m menos N">
      <span>Gimnasios nuevos del mes</span><b>=</b><span>(<em class="is-p">p</em> + <em class="is-q">q</em> × N ÷ <em class="is-m">m</em>) × (<em class="is-m">m</em> − N)</span>
    </div>
    <dl class="bass-terms">
      <div><dt class="is-p">p · innovación</dt><dd>Parte del mercado que adopta sola cada mes, por ventas y marketing.</dd></div>
      <div><dt class="is-q">q · imitación</dt><dd>Cuánto empuja cada gimnasio que ya usa SETTA a que otros se sumen (boca a boca, referidos).</dd></div>
      <div><dt class="is-m">m · mercado</dt><dd>Gimnasios que en total pueden llegar a usar SETTA.</dd></div>
      <div><dt>N</dt><dd>Gimnasios que ya adoptaron: hoy ${data.bass.adopted}, contando a los que pagaron y cancelaron.</dd></div>
    </dl>
    <p class="chart-note">Cada gimnasio nuevo paga la licencia promedio (${money(data.averageLicense)}) y suma el fee promedio (${money(data.averageFee)}) al MRR; cada mes cancela el ${percent(data.bass.churn)} de los que pagan, como en el año 1.</p>
  </section>`;

  if (!models.length) {
    return `${explainer}${broken.map((m) => `<div class="notice warning">${escapeHtml(m.scenario)}: ${escapeHtml(m.error)}</div>`).join("")}
      <div class="notice">Escribe el tamaño del mercado de cada escenario para ver la proyección.</div>${renderMarketCard(data)}`;
  }

  const ends = models.map((m) => m.endMrr);
  const breakevens = models.filter((m) => m.breakeven).map((m) => m.breakeven).sort();
  const met = models.filter((m) => m.meetsGoal).length;
  const tiles = `<section class="card gym-stats-card"><p class="section-label">EN UNA MIRADA · BASE ${monthLabel(data.referenceMonth).toUpperCase()}</p><h2>De dónde parte SETTA y a dónde va</h2>
    <div class="gym-stats">
      <div><small>MRR DE ${monthLabel(data.referenceMonth).toUpperCase()}</small><strong>${money(ref.mrr)}</strong><span>${ref.payingGyms} gimnasios pagando · ${data.bass.adopted} adoptaron desde el inicio</span></div>
      <div><small>MRR EN ${monthLabel(lastFuture).toUpperCase()}</small><strong>${money(Math.min(...ends))}–${money(Math.max(...ends))}</strong><span>entre los ${models.length} escenarios de Bass</span></div>
      <div class="${met === models.length ? "is-good" : ""}"><small>META DE VENTAS +${goalPct} %</small><strong>${fmtShort(goal.target)}</strong><span>${met} de ${models.length} escenarios la alcanzan · año pasado ${fmtShort(goal.lastYearSales)}</span></div>
      <div class="${breakevens.length ? "is-good" : "is-risk"}"><small>PUNTO DE EQUILIBRIO</small><strong>${breakevens.length ? monthLabel(breakevens[0]) : "Aún no"}</strong><span>${data.costsAhead ? `costos de ${money(data.costsAhead)}/mes${gymsNeeded ? ` = unos ${gymsNeeded} gimnasios pagando` : ""}` : "registra los costos"}</span></div>
    </div></section>`;

  // Bass is drawn on cumulative adopters: with under one new gym a month, the monthly count is 0 or 1 and
  // reads as noise; the cumulative curve is what Bass describes (the S of adoption) and it never goes down.
  const running = (list) => list.reduce((out, v) => [...out, (out[out.length - 1] || 0) + v], []);
  const realAdopted = running(history.map((row) => row.adopters));
  const adoptionChart = lineChart({
    id: "bass-adoption", label: "Gimnasios que adoptaron SETTA, acumulado: reales y según Bass", months, divider: at, dividerLabel: `Hoy · ${monthLabel(data.referenceMonth)}`, height: "lg", format: number1,
    series: [
      { label: "Adoptaron (reales)", cls: "s-real", values: [...realAdopted, ...data.future.map(() => null)] },
      ...models.map((m) => ({ label: `${m.scenario} · m = ${m.market}`, cls: cls(m), dashed: true, values: [...running(m.fitted), ...m.months.map((row) => row.cumulative)] })),
    ],
    note: `Acumulado: cada punto es el total de gimnasios que empezaron a pagar hasta ese mes. A la izquierda de «Hoy», el ajuste de Bass; a la derecha, su proyección desde los ${data.bass.adopted} reales. Se ajusta al total acumulado porque es la forma de la curva de Bass y no baja nunca.`,
  });

  const mrrChart = lineChart({
    id: "bass-mrr", label: "MRR histórico y proyectado con Bass", months, divider: at, dividerLabel: `Hoy · ${monthLabel(data.referenceMonth)}`, height: "lg",
    series: [
      { label: "MRR real", cls: "s-real", values: [...history.map((row) => row.mrr), ...data.future.map(() => null)] },
      ...models.map((m) => ({ label: `Bass · ${m.scenario}`, cls: cls(m), dashed: true, values: [...Array(at).fill(null), ref.mrr, ...m.months.map((row) => row.mrr)], tipSkip: [at] })),
      { label: "Costos", cls: "s-ref", dashed: true, values: [...history.map((row) => row.costs), ...data.future.map(() => data.costsAhead)] },
    ],
    note: `MRR = gimnasios que pagan × fee promedio. Los costos futuros se asumen iguales a los de ${monthLabel(data.referenceMonth)}.`,
  });

  // One view at a time: paying with churn, paying if nobody cancelled, or the gyms lost to churn.
  const gone = data.bass.adopted - ref.payingGyms;
  const churnView = ["with", "without", "lost"].includes(state.admin.churnView) ? state.admin.churnView : "with";
  const churnViews = {
    with: { tab: "Con churn", pick: (row) => row.clients, real: true,
      lead: (m) => `${number1(m.endClients)} pagando`, note: `Gimnasios que siguen pagando: cada mes se suman los nuevos de Bass y cancela el ${percent(data.bass.churn)} de los que pagan, como en el año 1.` },
    without: { tab: "Sin churn", pick: (row) => row.withoutChurn + gone, real: true, history: realAdopted,
      lead: (m) => `${number1(m.endWithoutChurn + gone)} pagando`, note: "Lo que pasaría si ningún gimnasio cancelara: todos los que adoptaron SETTA, los reales y los nuevos de Bass. Es la curva acumulada de arriba." },
    lost: { tab: "Perdidos por churn", pick: null, real: true, history: realAdopted.map((v, i) => v - history[i].payingGyms),
      lead: (m) => `${number1(m.lostGyms + gone)} perdidos · −${money(m.mrrLostToChurn)}/mes`, note: "Gimnasios que cancelaron desde el inicio, los reales y los que espera el churn. Es la diferencia entre «sin churn» y «con churn»." },
  };
  const view = churnViews[churnView];
  // Gyms that already cancelled: adopted minus the ones paying today.
  const lostSoFar = (m) => m.months.reduce((out, row) => [...out, (out[out.length - 1] || 0) + row.lost], []);
  const payingChart = lineChart({
    id: `bass-paying-${churnView}`, label: `Gimnasios: ${view.tab.toLowerCase()}`, months, divider: at, dividerLabel: `Hoy · ${monthLabel(data.referenceMonth)}`, height: "lg", format: number1,
    series: [
      { label: churnView === "lost" ? "Cancelaron (reales)" : churnView === "without" ? "Adoptaron (reales)" : "Pagando (reales)", cls: "s-real", values: [...(view.history || history.map((row) => row.payingGyms)), ...data.future.map(() => null)] },
      ...models.map((m) => ({
        label: m.scenario, cls: cls(m), tipSkip: [at],
        values: [...Array(at).fill(null), churnView === "lost" ? gone : churnView === "without" ? data.bass.adopted : ref.payingGyms, ...(view.pick ? m.months.map(view.pick) : lostSoFar(m).map((v) => v + gone))],
      })),
    ],
    note: view.note,
  });
  const churnSwitch = `<div class="routine-switcher churn-switcher" role="tablist" aria-label="Ver gimnasios con o sin churn">${Object.entries(churnViews).map(([value, item]) => `<button role="tab" aria-selected="${churnView === value}" class="${churnView === value ? "active" : ""}" data-action="admin-churn-view" data-view="${value}">${item.tab}</button>`).join("")}</div>`;
  const churnFigures = `<div class="churn-figures">${models.map((m) => `<div><span class="scenario-tag"><i class="lc-swatch ${cls(m)}"></i>${m.scenario}</span><strong>${view.lead(m)}</strong><small>en ${monthLabel(lastFuture)}</small></div>`).join("")}</div>`;
  const lostMost = models.reduce((a, b) => (b.lostGyms > a.lostGyms ? b : a));

  const best = data.bestModel;
  const cards = models.map((m) => `<article class="scenario ${cls(m)}" data-key="scenario:${m.id}">
      <header><span class="scenario-tag"><i class="lc-swatch ${cls(m)}"></i>${m.scenario}</span><span class="market-pill">m = ${m.market} gimnasios</span></header>
      <h3>${escapeHtml(m.basis || "Tamaño del mercado sin fuente")}</h3>
      <div class="scenario-figure"><small>MRR en ${monthLabel(lastFuture)}</small><strong>${money(m.endMrr)}</strong><span>${number1(m.endClients)} gimnasios pagando · ${number1(m.newGyms)} nuevos en 12 meses</span></div>
      <dl>
        <div><dt>p (innovación) · q (imitación)</dt><dd>${decimals(m.params.p, 4)} · ${decimals(m.params.q, 2)}</dd></div>
        <div><dt>Perdidos por churn (12 meses)</dt><dd class="is-down">${number1(m.lostGyms)} gim. · −${money(m.mrrLostToChurn)}/mes</dd></div>
        <div><dt>Pico de adopción</dt><dd>${m.peakMonth ? monthLabel(m.peakMonth) : `después de ${monthLabel(lastFuture)}`}</dd></div>
        <div><dt>Ventas del año</dt><dd>${money(m.sales)}</dd></div>
        <div><dt>vs. año pasado</dt><dd class="${m.growth >= goal.factor - 1 ? "is-up" : "is-down"}">${m.growth === null ? "—" : `${m.growth >= 0 ? "+" : ""}${percent(m.growth)}`}</dd></div>
        <div><dt>Meta +${goalPct} %</dt><dd>${m.meetsGoal === null ? "—" : m.meetsGoal ? "Cumple" : "No cumple"}</dd></div>
        <div><dt>Equilibrio</dt><dd>${m.breakeven ? monthLabel(m.breakeven) : "No en 12 meses"}</dd></div>
        <div><dt>Error en la prueba (MAPE)</dt><dd>${m.mape === null ? "—" : percent(m.mape)}</dd></div>
      </dl>
    </article>`).join("");

  const cumulative = (list) => list.reduce((out, v) => [...out, (out[out.length - 1] || 0) + v], []);
  const lastYear = history.slice(-12);
  const salesChart = lineChart({
    id: "bass-sales", label: "Ventas acumuladas del próximo año frente a la meta", months: data.future, height: "md",
    series: [
      { label: "Año pasado (mismo mes, un año antes)", cls: "s-real", values: cumulative(lastYear.map((row) => row.billed)) },
      ...models.map((m) => ({ label: `Bass · ${m.scenario}`, cls: cls(m), values: cumulative(m.months.map((row) => row.mrr + row.licenses)) })),
      { label: `Meta +${goalPct} %`, cls: "s-goal", dashed: true, values: data.future.map((_, i) => (goal.target * (i + 1)) / data.future.length) },
    ],
    note: `Ventas = licencias de los gimnasios nuevos + fees. La meta es vender ${goalPct} % más que en los últimos 12 meses (${money(goal.lastYearSales)} → ${money(goal.target)}), repartida en partes iguales por mes. «Año pasado» acumula lo vendido de ${monthLabel(goal.from)} a ${monthLabel(goal.to)}.`,
  });

  const bt = data.backtest;
  const backtestCard = bt.cut ? (() => {
    const tail = history.slice(Math.max(0, history.findIndex((row) => row.month === bt.cut) - 5));
    const cutAt = tail.findIndex((row) => row.month === bt.cut);
    const cutValue = tail[cutAt].mrr;
    return `<section class="card chart-card"><p class="section-label">¿QUÉ TAN CONFIABLE ES?</p><h2>Prueba hacia atrás</h2>
      <p class="muted">Bass recibió solo los datos hasta ${monthLabel(bt.cut)} y predijo ${bt.months.map(monthLabel).join(", ")}, que ya pasaron. Con tan pocos gimnasios, un mes bueno o malo mueve mucho el ajuste de Bass; por eso se compara con los otros modelos y se elige el de menor error.</p>
      ${lineChart({
        id: "bass-backtest", label: "Prueba hacia atrás: MRR real frente a Bass", months: tail.map((row) => row.month), divider: cutAt, dividerLabel: `Corte · ${monthLabel(bt.cut)}`, height: "sm",
        series: [
          { label: "MRR real", cls: "s-real", values: tail.map((row) => row.mrr) },
          ...models.map((m) => ({ label: `${m.scenario} · MAPE ${m.mape === null ? "—" : percent(m.mape)}`, cls: cls(m), dashed: true,
            values: [...Array(cutAt).fill(null), cutValue, ...(bt.predicted[m.id] || [])], tipSkip: [cutAt] })),
        ],
      })}</section>`;
  })() : "";

  const all = [...models.map((m) => ({ ...m, swatch: cls(m), label: `Bass · ${m.scenario}` })), ...data.comparison.map((m) => ({ ...m, swatch: "s-ref", label: m.name }))];
  const comparison = `<section class="card money-card"><p class="section-label">COMPARACIÓN</p><h2>Bass frente a los otros modelos</h2>
    <p class="muted">Los modelos anteriores siguen aquí para comparar: tendencia lineal, Holt amortiguado y embudo comercial. Bass es el único que modela cómo se adopta SETTA en el mercado; los otros extienden la curva del MRR o el ritmo actual del embudo.</p>
    <div class="money-table compare-table" role="table" aria-label="Comparación de modelos">
      <div class="money-row money-head" role="row"><span role="columnheader">Modelo</span><span role="columnheader">MRR ${monthLabel(lastFuture)}</span><span role="columnheader">Ventas del año</span><span role="columnheader">Meta +${goalPct} %</span><span role="columnheader">MAPE</span></div>
      ${all.map((m) => `<div class="money-row${m.id === best ? " is-best" : ""}" role="row"><span role="cell"><i class="lc-swatch ${m.swatch}"></i>${escapeHtml(m.label)}</span><span role="cell">${money(m.endMrr)}</span><span role="cell">${money(m.sales)}</span><span role="cell">${m.meetsGoal === null ? "—" : m.meetsGoal ? "Cumple" : "No"}</span><span role="cell">${m.mape === null || m.mape === undefined ? "—" : percent(m.mape)}</span></div>`).join("")}
    </div>
    <p class="chart-note">MAPE: error promedio en la prueba hacia atrás (${bt.cut ? `datos hasta ${monthLabel(bt.cut)}` : "sin datos suficientes"}). ${best ? `El de menor error es ${escapeHtml(all.find((m) => m.id === best)?.label || "")}, pero solo mira 3 meses: Bass sirve para pensar el mercado a más largo plazo.` : ""}</p></section>`;

  const table = `<section class="card money-card"><p class="section-label">MES A MES</p><h2>Proyección de Bass</h2>
    <div class="money-table forecast-table" role="table" aria-label="Gimnasios nuevos y MRR por escenario de Bass">
      <div class="money-row money-head" role="row"><span role="columnheader">Mes</span>${models.map((m) => `<span role="columnheader" aria-label="${escapeHtml(m.scenario)}"><i class="lc-swatch ${cls(m)}"></i><b class="th-long">${escapeHtml(m.scenario)}</b><b class="th-short" aria-hidden="true">${escapeHtml(SCENARIO_SHORT[m.key] || m.scenario)}</b></span>`).join("")}<span role="columnheader">Costos</span></div>
      ${data.future.map((month, i) => `<div class="money-row" role="row"><span role="cell">${monthLabel(month)}</span>${models.map((m) => `<span role="cell">${money(m.months[i].mrr)}<small>+${number1(m.months[i].adopters)} gim.</small></span>`).join("")}<span role="cell">${data.costsAhead === null ? "—" : money(data.costsAhead)}</span></div>`).join("")}
      <div class="money-row money-total" role="row"><span role="cell">Ventas del año</span>${models.map((m) => `<span role="cell">${money(m.sales)}</span>`).join("")}<span role="cell">${data.costsAhead === null ? "—" : money(data.costsAhead * data.future.length)}</span></div>
    </div>
    <p class="chart-note">Cada celda: MRR del mes y gimnasios nuevos que Bass espera ese mes. Ventas del año = fees + licencias.</p></section>`;

  const winner = all.find((m) => m.id === best);
  const recommended = winner && bt.cut && winner.mape !== null ? (() => {
    const isFunnel = winner.id === "funnel";
    const fp = winner.params || {};
    const why = isFunnel
      ? `SETTA vende a pocos gimnasios, uno por uno, con un piloto antes de cobrar. Por eso el modelo que mejor predice es el embudo: proyecta desde abajo lo que el equipo comercial hace cada mes (${number1(fp.newPilots)} pilotos nuevos al mes, ${percent(fp.conversion)} pasan a pagar, ${percent(fp.churn)} de los que pagan cancela al mes, fee de ${money(fp.fee)} y licencia promedio de ${money(fp.license)}).`
      : `Es el modelo que menos se equivocó al predecir meses que ya pasaron.`;
    const fs = isFunnel ? (data.funnelScenarios || []) : [];
    const fsCls = { conservador: "s-2", base: "s-1", optimista: "s-3" };
    const scenarioBlock = fs.length ? `
      <h3 class="forecast-sub">Tres escenarios del MRR</h3>
      <p class="muted">Mismo modelo, tres ritmos comerciales sacados del propio año: ${fs.map((sc) => `<b>${sc.label.toLowerCase()}</b>, ${escapeHtml(sc.basis.charAt(0).toLowerCase() + sc.basis.slice(1))}`).join(" ")}</p>
      ${lineChart({
        id: "funnel-scenarios", label: "MRR real y tres escenarios del embudo", months, divider: at, dividerLabel: `Hoy · ${monthLabel(data.referenceMonth)}`, height: "lg",
        series: [
          { label: "MRR real", cls: "s-real", values: [...history.map((row) => row.mrr), ...data.future.map(() => null)] },
          ...fs.map((sc) => ({ label: sc.label, cls: fsCls[sc.scenario], dashed: sc.scenario !== "base", values: [...Array(at).fill(null), ref.mrr, ...sc.months.map((row) => row.mrr)], tipSkip: [at] })),
        ],
        note: "MRR = gimnasios que pagan × fee de US$ 300. Pasa el cursor o toca un mes para ver los tres valores.",
      })}
      <div class="churn-figures">${fs.map((sc) => `<div><span class="scenario-tag"><i class="lc-swatch ${fsCls[sc.scenario]}"></i>${sc.label}</span><strong>${money(sc.endMrr)}</strong><small>MRR en ${monthLabel(lastFuture)} · ventas ${fmtShort(sc.sales)} · meta ${sc.meetsGoal ? "cumple" : "no cumple"}</small></div>`).join("")}</div>
      <h3 class="forecast-sub">Churn: cuánto le quita al crecimiento</h3>
      <p class="muted">El churn es la parte de los gimnasios que paga y cancela cada mes: en el año 1 fue ${percent(fp.churn)} al mes. La línea punteada muestra cuántos gimnasios pagarían si nadie cancelara; la distancia hasta la línea del escenario base son los gimnasios que se pierden por churn.</p>
      ${(() => {
        const base = fs.find((sc) => sc.scenario === "base");
        return lineChart({
          id: "funnel-churn", label: "Gimnasios pagando con y sin churn, escenario base", months, divider: at, dividerLabel: `Hoy · ${monthLabel(data.referenceMonth)}`, height: "md", format: number1,
          series: [
            { label: "Pagando (reales)", cls: "s-real", values: [...history.map((row) => row.payingGyms), ...data.future.map(() => null)] },
            { label: "Pagando con churn (base)", cls: "s-1", values: [...Array(at).fill(null), ref.payingGyms, ...base.months.map((row) => row.clients)], tipSkip: [at] },
            { label: "Si nadie cancelara", cls: "s-ref", dashed: true, values: [...Array(at).fill(null), ref.payingGyms, ...base.months.map((row) => row.withoutChurn)], tipSkip: [at] },
          ],
          note: `En 12 meses el churn se lleva ${number1(base.lostGyms)} gimnasios en el escenario base (${money(base.mrrLostToChurn)} de MRR al mes).`,
        });
      })()}
      <div class="churn-figures">${fs.map((sc) => `<div><span class="scenario-tag"><i class="lc-swatch ${fsCls[sc.scenario]}"></i>${sc.label} · churn ${percent(sc.churn)}</span><strong>${number1(sc.lostGyms)} perdidos</strong><small>−${money(sc.mrrLostToChurn)} de MRR al mes en ${monthLabel(lastFuture)}</small></div>`).join("")}</div>` : "";
    return `<section class="card gym-stats-card" data-key="forecast-recommended"><p class="section-label">MODELO RECOMENDADO · PRÓXIMOS 12 MESES</p><h2>${escapeHtml(winner.label)}: el que mejor predice a SETTA</h2>
      <p class="muted">${why} En la prueba hacia atrás (datos hasta ${monthLabel(bt.cut)}, predicción de ${bt.months.map(monthLabel).join(", ")}) se equivocó en promedio ${percent(winner.mape)}, menos que los demás modelos.</p>
      <div class="gym-stats">
        <div><small>MRR EN ${monthLabel(lastFuture).toUpperCase()}</small><strong>${money(winner.endMrr)}</strong><span>hoy ${money(ref.mrr)} · ${number1(winner.endClients)} gimnasios pagando</span></div>
        <div><small>VENTAS DEL AÑO</small><strong>${fmtShort(winner.sales)}</strong><span>licencias + fees · ${winner.growth === null ? "" : `${winner.growth >= 0 ? "+" : ""}${percent(winner.growth)} vs. año pasado`}</span></div>
        <div class="${winner.meetsGoal ? "is-good" : "is-risk"}"><small>META +${goalPct} %</small><strong>${winner.meetsGoal ? "Cumple" : "No cumple"}</strong><span>meta ${fmtShort(goal.target)}</span></div>
        <div class="${winner.breakeven ? "is-good" : "is-risk"}"><small>EQUILIBRIO</small><strong>${winner.breakeven ? monthLabel(winner.breakeven) : "No en 12 meses"}</strong><span>MRR ≥ costos del mes</span></div>
      </div>
      ${scenarioBlock}
      <p class="chart-note">${isFunnel ? "El embudo no sabe cuándo se acaba el mercado: Bass, abajo, pone ese techo. Úsalos juntos: el embudo para el plan y el presupuesto del año, Bass para saber hasta dónde puede crecer SETTA." : "Bass y los demás modelos quedan abajo para comparar."}</p></section>`;
  })() : "";

  const technical = `${tiles}
    ${explainer}
    ${broken.map((m) => `<div class="notice warning">${escapeHtml(m.scenario)}: ${escapeHtml(m.error)}</div>`).join("")}
    <section class="card chart-card"><p class="section-label">ADOPCIÓN · CURVA DE BASS</p><h2>Gimnasios que adoptaron SETTA, en total</h2>
      <p class="muted">Bass dibuja una S: al principio adoptan pocos, después muchos por imitación y al final se frena porque el mercado se llena. Con un mercado más grande, la curva sigue subiendo más tiempo.</p>
      ${adoptionChart}</section>
    <section class="scenarios">${cards}</section>
    <section class="card chart-card"><p class="section-label">HISTÓRICO Y PROYECCIÓN · 12 MESES</p><h2>Ingreso recurrente (MRR)</h2>
      <p class="muted">${breakevens.length ? `En el escenario que llega primero, el MRR cubre los costos en ${monthLabel(breakevens[0])}.` : `Ningún escenario cubre los costos en 12 meses${gymsNeeded ? `; hacen falta unos ${gymsNeeded} gimnasios pagando` : ""}.`}</p>
      ${mrrChart}</section>
    <section class="card chart-card" data-key="churn-card"><p class="section-label">CHURN · GIMNASIOS QUE CANCELAN</p><h2>Gimnasios pagando, con y sin churn</h2>
      <p class="muted">Bass cuenta los gimnasios que adoptan SETTA; el churn resta a los que cancelan. Con ${percent(data.bass.churn)} al mes, el churn promedio del año 1, en 12 meses se pierden entre ${number1(Math.min(...models.map((m) => m.lostGyms)))} y ${number1(lostMost.lostGyms)} gimnasios: en el escenario ${lostMost.scenario.toLowerCase()} son ${money(lostMost.mrrLostToChurn)} de MRR al mes que se van.</p>
      ${churnSwitch}
      ${churnFigures}
      ${payingChart}</section>
    <section class="card chart-card"><p class="section-label">META DE VENTAS · +${goalPct} % CONTRA EL AÑO PASADO</p><h2>${met === models.length ? `Los ${models.length} escenarios superan la meta` : `${met} de ${models.length} escenarios llegan a la meta`}</h2>
      ${salesChart}</section>
    ${backtestCard}
    ${comparison}
    ${renderMarketCard(data)}
    ${table}`;

  // ---- The page everyone reads: the plan in whole gyms, month by month, from the recommended funnel model.
  const fs = data.funnelScenarios || [];
  const fp = (data.comparison.find((m) => m.id === "funnel") || {}).params;
  if (!fs.length || !fp) return technical;
  const NAMES = { conservador: "Si vamos lento", base: "Si seguimos igual", optimista: "Si vamos rápido" };
  const SHORT = { conservador: "Lento", base: "Igual", optimista: "Rápido" };
  const COLORS = { conservador: "s-2", base: "s-1", optimista: "s-3" };
  const whole = (v) => new Intl.NumberFormat("es-EC", { maximumFractionDigits: 0 }).format(v);
  const costs = data.costsAhead || 0;
  // Whole gyms: the model gives expected values (0,7 gyms); a gym enters in the month the running total
  // of expected gyms reaches the next whole one, and the same for cancellations. Totals match the model.
  const plan = (sc) => {
    let joined = 0, left = 0, expectedIn = 0, prevWithout = ref.payingGyms;
    return sc.months.map((row) => {
      expectedIn += row.withoutChurn - prevWithout;
      prevWithout = row.withoutChurn;
      const joins = Math.round(expectedIn) - joined;
      const leaves = Math.round(row.lostSoFar) - left;
      joined += joins; left += leaves;
      const paying = ref.payingGyms + joined - left;
      const fees = paying * fp.fee;
      const licenses = joins * fp.license;
      return { month: row.month, joins, leaves, paying, fees, licenses, sold: fees + licenses, profit: fees + licenses - costs };
    });
  };
  const plans = fs.map((sc) => ({ ...sc, name: NAMES[sc.scenario] || sc.label, color: COLORS[sc.scenario], rows: plan(sc) }))
    .map((sc) => ({ ...sc, end: sc.rows[sc.rows.length - 1], sold: sc.rows.reduce((t, r) => t + r.sold, 0), joins: sc.rows.reduce((t, r) => t + r.joins, 0), leaves: sc.rows.reduce((t, r) => t + r.leaves, 0) }));
  const base = plans.find((sc) => sc.scenario === "base") || plans[0];
  const pace = data.bass.adopted / history.length;
  const pilotsForOne = fp.conversion ? 1 / fp.conversion : null;
  const emptyMonths = history.filter((row, i) => i > 0 && !row.adopters).length;

  const hero = `<section class="card plan-hero" data-key="plan-hero"><p class="section-label">PROYECCIÓN · PRÓXIMOS 12 MESES</p>
    <h2>Hoy ${ref.payingGyms} gimnasios nos pagan ${money(ref.mrr)} al mes. En ${monthLabel(lastFuture)}, si seguimos igual, serán ${base.end.paying} y ${money(base.end.fees)} al mes.</h2>
    <div class="plan-choices">${plans.map((sc) => `<div class="${sc.color}"><span class="scenario-tag"><i class="lc-swatch ${sc.color}"></i>${sc.name}</span><strong>${sc.end.paying} gimnasios</strong><b>${money(sc.end.fees)} al mes</b><small>${sc.joins} entran · ${sc.leaves} se van · vende ${fmtShort(sc.sold)} en el año</small></div>`).join("")}</div>
  </section>`;

  const rules = `<section class="card plan-rules" data-key="plan-rules"><p class="section-label">CÓMO CRECE SETTA</p><h2>Tres reglas, sacadas de lo que pasó este año</h2>
    <ol class="plan-steps">
      <li><b>1</b><div><strong>Gimnasios prueban SETTA gratis</strong><span>Este año, ${number1(fp.newPilots * 3)} pruebas nuevas cada 3 meses.</span></div></li>
      <li><b>2</b><div><strong>Casi todos se quedan y pagan</strong><span>${Math.round(fp.conversion * 10)} de cada 10 pruebas terminan pagando ${money(fp.license)} de licencia y ${money(fp.fee)} al mes.</span></div></li>
      <li><b>3</b><div><strong>Algunos se van</strong><span>De cada 100 gimnasios que pagan, ${number1(fp.churn * 100)} cancelan cada mes. Eso es el churn.</span></div></li>
    </ol>
    <p class="plan-callout">${emptyMonths ? `Este año hubo ${emptyMonths} ${emptyMonths === 1 ? "mes" : "meses"} sin gimnasio nuevo.` : `Este año entró al menos un gimnasio nuevo <b>todos los meses</b> (${number1(pace)} al mes en promedio).`}${pilotsForOne ? ` Para que siga entrando uno cada mes hacen falta ${number1(pilotsForOne)} pruebas nuevas al mes; hoy hay ${number1(fp.newPilots)}.` : ""}</p>
  </section>`;

  const gymsChart = lineChart({
    id: "plan-gyms", label: "Gimnasios que pagan: reales y tres caminos", months, divider: at, dividerLabel: `Hoy · ${monthLabel(data.referenceMonth)}`, height: "lg", format: whole,
    series: [
      { label: "Pagan (real)", cls: "s-real", values: [...history.map((row) => row.payingGyms), ...data.future.map(() => null)] },
      ...plans.map((sc) => ({ label: sc.name, cls: sc.color, dashed: sc.scenario !== "base", tipSkip: [at], values: [...Array(at).fill(null), ref.payingGyms, ...sc.rows.map((r) => r.paying)] })),
    ],
    note: "Cada escalón es un gimnasio que entra o que se va.",
  });
  const moneyChart = lineChart({
    id: "plan-money", label: "Dinero que entra cada mes por fees: real y tres caminos", months, divider: at, dividerLabel: `Hoy · ${monthLabel(data.referenceMonth)}`, height: "lg",
    series: [
      { label: "Cobrado (real)", cls: "s-real", values: [...history.map((row) => row.mrr), ...data.future.map(() => null)] },
      ...plans.map((sc) => ({ label: sc.name, cls: sc.color, dashed: sc.scenario !== "base", tipSkip: [at], values: [...Array(at).fill(null), ref.mrr, ...sc.rows.map((r) => r.fees)] })),
    ],
    note: `Gimnasios que pagan × ${money(fp.fee)}. Los gastos de SETTA son ${money(costs)} al mes: hoy ya se cubren ${costs ? number1(ref.mrr / costs) : "—"} veces.`,
  });

  const pick = plans.find((sc) => sc.scenario === state.admin.planScenario) || base;
  const planSwitch = `<div class="routine-switcher" role="tablist" aria-label="Elegir camino">${plans.map((sc) => `<button role="tab" aria-selected="${sc === pick}" class="${sc === pick ? "active" : ""}" data-action="admin-plan-scenario" data-view="${sc.scenario}">${SHORT[sc.scenario] || sc.name}</button>`).join("")}</div>`;
  const monthTable = `<section class="card money-card" data-key="plan-table"><p class="section-label">MES A MES</p><h2>Qué pasa cada mes</h2>
    <p class="muted">Elige un camino. Cada fila dice cuántos gimnasios entran y se van, cuántos pagan, cuánto se vende y cuánto queda después de los gastos (${money(costs)} al mes).</p>
    ${planSwitch}
    <div class="money-table plan-table" role="table" aria-label="Plan mes a mes: ${escapeHtml(pick.name)}">
      <div class="money-row money-head" role="row"><span role="columnheader">Mes</span><span role="columnheader">Entran</span><span role="columnheader">Se van</span><span role="columnheader">Pagan</span><span role="columnheader">Vendido</span><span role="columnheader">Queda</span></div>
      ${pick.rows.map((r) => `<div class="money-row" role="row"><span role="cell">${monthLabel(r.month)}</span><span role="cell" class="${r.joins ? "is-up" : ""}">${r.joins ? `+${r.joins}` : "0"}</span><span role="cell" class="${r.leaves ? "is-down" : ""}">${r.leaves ? `−${r.leaves}` : "0"}</span><span role="cell">${r.paying}</span><span role="cell">${money(r.sold)}<small>${r.licenses ? `${money(r.fees)} fees + ${money(r.licenses)} lic.` : "solo fees"}</small></span><span role="cell" class="${r.profit < 0 ? "is-negative" : ""}">${money(r.profit)}</span></div>`).join("")}
      <div class="money-row money-total" role="row"><span role="cell">Año</span><span role="cell">+${pick.joins}</span><span role="cell">−${pick.leaves}</span><span role="cell">${pick.end.paying}</span><span role="cell">${money(pick.sold)}</span><span role="cell">${money(pick.sold - costs * pick.rows.length)}</span></div>
    </div>
    <p class="chart-note">El modelo calcula promedios (por ejemplo 0,7 gimnasios en un mes); aquí se cuenta un gimnasio en el mes en que el total esperado llega al siguiente número entero, así que los totales del año coinciden con el modelo.</p></section>`;

  const metGoal = plans.filter((sc) => sc.sold >= goal.target).length;
  const goals = `<section class="card gym-stats-card" data-key="plan-goals"><p class="section-label">¿LLEGAMOS?</p><h2>La meta del año y los gastos</h2>
    <div class="gym-stats">
      <div class="${base.sold >= goal.target ? "is-good" : "is-risk"}"><small>META: VENDER ${fmtShort(goal.target)}</small><strong>${base.sold >= goal.target ? "Sí" : "No"}</strong><span>${goalPct} % más que el año pasado (${fmtShort(goal.lastYearSales)}). Si seguimos igual: ${fmtShort(base.sold)}. ${metGoal} de ${plans.length} caminos llegan.</span></div>
      <div class="${ref.mrr >= costs ? "is-good" : "is-risk"}"><small>¿CUBRIMOS LOS GASTOS?</small><strong>${ref.mrr >= costs ? "Sí" : "Aún no"}</strong><span>Entran ${money(ref.mrr)} al mes y se gastan ${money(costs)}.</span></div>
      <div><small>EL PEOR CAMINO</small><strong>${plans[0].end.paying} gimnasios</strong><span>${escapeHtml(plans[0].name.toLowerCase())}: menos pruebas y el doble de cancelaciones. ${plans[0].end.paying > ref.payingGyms ? "Aun así crece." : "No crece."}</span></div>
      <div><small>¿QUÉ TAN CONFIABLE?</small><strong>${percent(fs.length && data.comparison.find((m) => m.id === "funnel")?.mape || 0)}</strong><span>error al predecir ${bt.months.map(monthLabel).join(", ")} con datos hasta ${monthLabel(bt.cut || data.referenceMonth)}.</span></div>
    </div></section>`;

  const techToggle = `<button class="btn ghost full" data-action="admin-forecast-tech" aria-expanded="${Boolean(state.admin.forecastTech)}">${state.admin.forecastTech ? "Ocultar el detalle técnico" : "Ver el detalle técnico: Bass, prueba hacia atrás y otros modelos"}</button>`;
  return `${hero}
    ${rules}
    <section class="card chart-card" data-key="plan-gyms-card"><p class="section-label">GIMNASIOS</p><h2>¿Cuántos gimnasios nos pagan?</h2>${gymsChart}</section>
    <section class="card chart-card" data-key="plan-money-card"><p class="section-label">DINERO</p><h2>¿Cuánto entra cada mes?</h2>${moneyChart}</section>
    ${monthTable}
    ${renderChurnSection(adminData("churn", "/api/admin/churn"))}
    ${goals}
    ${techToggle}
    ${state.admin.forecastTech ? technical : ""}`;
}

async function saveMarket() {
  const draft = state.admin.market;
  const items = Object.fromEntries(Object.entries(draft).map(([scenario, row]) => [scenario, row.gyms.trim() === "" ? null : { gyms: Number(row.gyms), basis: row.basis }]));
  try {
    await api("/api/admin/market", { method: "PUT", body: JSON.stringify({ items }) });
    toast("Tamaños del mercado guardados.");
    state.admin.market = null;
    reloadAdmin("forecast");
  } catch (error) {
    toast(error.message, "error");
  }
}

function contractStatusPill(contract) {
  if (!contract) return '<span class="kpi-status is-none">Sin contrato</span>';
  const cls = contract.status === "activo" ? "is-ok" : contract.status === "cancelado" ? "is-bad" : "is-none";
  return `<span class="kpi-status ${cls}">${CONTRACT_LABELS[contract.status]}</span>`;
}

function renderAdminGyms() {
  const data = adminData("gyms", "/api/admin/gyms");
  if (!data) return adminStatus(state.admin.gyms, "los gimnasios");
  const rows = data.gyms.map((gym) => `<button type="button" class="list-item admin-gym-row" data-key="admin-gym:${gym.id}" data-action="admin-gym-open" data-gym-id="${gym.id}">
      <div><strong>${escapeHtml(gym.name)}</strong><small>${gym.ownerName ? `Dueño: ${escapeHtml(gym.ownerName)} · ` : ""}${gym.contract ? `${formatNumber(gym.contract.declaredUsers)} usuarios declarados · ${money(gym.contract.fee)}/mes${gym.contract.city ? ` · ${escapeHtml(gym.contract.city)}` : ""}` : "sin contrato con SETTA"}</small><small>${formatNumber(gym.members)} socios en la app · ${formatNumber(gym.activeLastMonth)} activos en ${monthLabel(data.lastMonth)} · ${formatNumber(gym.coaches)} entrenadores${gym.pending ? ` · <b class="is-pending">${money(gym.pending)} por cobrar</b>` : ""}</small></div>
      ${contractStatusPill(gym.contract)}
    </button>`).join("");
  return `<section class="card"><p class="section-label">CLIENTES</p><h2>${formatNumber(data.gyms.length)} ${data.gyms.length === 1 ? "gimnasio" : "gimnasios"}</h2>
    <div class="list admin-gym-list">${rows || emptyState("Aún no hay gimnasios en SETTA.")}</div></section>`;
}

function contractDraft(data) {
  const c = data.contract;
  return {
    gymId: data.gym.id,
    status: c?.status || "piloto",
    declaredUsers: String(c?.declaredUsers || ""),
    city: c?.city || "",
    pilotStart: c?.pilotStart || "",
    startDate: c?.startDate || "",
    endDate: c?.endDate || "",
    saving: false,
  };
}

function tierFor(tiers, users) {
  const count = Number(users);
  if (!Number.isInteger(count) || count < 1) return null;
  return tiers.find((tier) => tier.upTo === null || count <= tier.upTo);
}

function renderAdminGym() {
  const id = state.admin.gymId;
  const data = adminData("gym", `/api/admin/gyms/${id}`);
  const back = '<button class="btn ghost admin-back" data-action="admin-gym-close">← Todos los gimnasios</button>';
  if (!data) return back + adminStatus(state.admin.gym, "el gimnasio");
  const gym = data.gym;
  const draft = state.admin.contract;
  const tier = tierFor(data.tiers, draft.declaredUsers);
  const date = (field, label) => `<label class="field">${label}<input type="date" data-contract="${field}" value="${escapeHtml(draft[field])}" /></label>`;
  const usage = data.months.slice(-6).reverse();
  const charges = data.charges.map((charge) => `<article class="list-item payment-row" data-key="charge:${charge.id}"><div><strong>${charge.concept === "licencia" ? "Licencia" : "Fee de mantenimiento"} · ${monthLabel(charge.period)}</strong><small>${charge.status === "pagado" ? `Pagado el ${formatDate(charge.paidOn)}` : "Pendiente"}</small></div><div class="row-actions"><div class="record-value"><strong>${money(charge.amount, 2)}</strong></div>${charge.status === "pendiente" ? `<button class="btn ghost" data-action="admin-charge-paid" data-charge-id="${charge.id}">Marcar pagado</button>` : `<button class="btn ghost" data-action="admin-charge-unpaid" data-charge-id="${charge.id}">Deshacer</button>`}</div></article>`).join("");
  return `${back}
    <section class="card gym-stats-card"><p class="section-label">${escapeHtml(gym.name.toUpperCase())}</p><h2>${gym.ownerName ? `Dueño: ${escapeHtml(gym.ownerName)}` : "Sin dueño activo"}</h2>
      <div class="gym-stats">
        <div><small>SOCIOS</small><strong>${formatNumber(gym.members)}</strong><span>con cuenta en la app</span></div>
        <div><small>ENTRENADORES</small><strong>${formatNumber(gym.coaches)}</strong><span>${formatNumber(gym.routines)} rutinas creadas</span></div>
        <div><small>CONTRATO</small><strong>${data.contract ? CONTRACT_LABELS[data.contract.status] : "—"}</strong><span>${data.contract ? `${money(data.contract.fee)}/mes` : "sin contrato"}</span></div>
        <div><small>EN SETTA DESDE</small><strong>${formatDate(gym.createdAt.slice(0, 10))}</strong><span>creación del gimnasio</span></div>
      </div></section>
    <section class="card"><p class="section-label">CONTRATO CON SETTA</p><h2>Licencia y fee</h2>
      <div class="form-grid">
        <div class="form-row">
          <label class="field">Estado<select data-contract="status">${Object.entries(CONTRACT_LABELS).map(([value, label]) => `<option value="${value}" ${draft.status === value ? "selected" : ""}>${label}</option>`).join("")}</select></label>
          <label class="field">Usuarios declarados<input data-contract="declaredUsers" inputmode="numeric" value="${escapeHtml(draft.declaredUsers)}" placeholder="6000" /></label>
          <label class="field">Ciudad<input data-contract="city" value="${escapeHtml(draft.city)}" maxlength="60" /></label>
        </div>
        <div class="form-row">${date("pilotStart", "Inicio del piloto")}${date("startDate", "Paga desde")}${date("endDate", "Cancelado el")}</div>
        <p class="muted">${tier ? `Tramo: hasta ${tier.upTo ? formatNumber(tier.upTo) : "más de 9.000"} usuarios → licencia única de <b>${money(tier.license)}</b> y fee de <b>${money(tier.fee)}</b> al mes.` : "Escribe los usuarios declarados para ver la licencia y el fee."} Al guardar un contrato que ya paga, se emite su licencia en el mes de inicio.</p>
      </div>
      <button class="btn full" data-action="admin-contract-save" ${tier && !draft.saving ? "" : "disabled"}>${draft.saving ? "Guardando…" : "Guardar contrato"}</button>
    </section>
    <section class="card"><p class="section-label">COBROS</p><h2>Licencia y fees</h2><div class="list">${charges || emptyState("Aún no hay cobros para este gimnasio.")}</div></section>
    <section class="card money-card"><p class="section-label">USO DE LA APP</p><h2>Últimos 6 meses</h2>
      ${data.months.length > 1 ? lineChart({
        id: "gym-usage", label: "Socios activos y nuevos por mes", months: data.months.slice(-12).map((row) => row.month), height: "sm", format: formatNumber,
        series: [
          { label: "Socios activos", cls: "s-1", values: data.months.slice(-12).map((row) => row.activeUsers) },
          { label: "Socios nuevos", cls: "s-3", values: data.months.slice(-12).map((row) => row.newMembers) },
        ],
      }) : ""}
      <div class="money-table" role="table" aria-label="Uso de la app por mes">
        <div class="money-row money-head" role="row"><span role="columnheader">Mes</span><span role="columnheader">Activos</span><span role="columnheader">Hábito</span><span role="columnheader">Nuevos</span><span role="columnheader">Activación</span></div>
        ${usage.map((row) => `<div class="money-row" role="row"><span role="cell">${monthLabel(row.month)}</span><span role="cell">${formatNumber(row.activeUsers)}</span><span role="cell">${row.habit === null ? "—" : percent(row.habit)}</span><span role="cell">${formatNumber(row.newMembers)}</span><span role="cell">${row.activation === null ? "—" : percent(row.activation)}</span></div>`).join("")}
      </div>
      <p class="chart-note">Activos: socios con al menos una sesión en el mes. Hábito: activos con 8 o más sesiones. Activación: nuevos que entrenan en su primera semana. Solo cifras, nunca datos de un socio.</p>
    </section>`;
}

function renderAdminCharges() {
  const data = adminData("charges", "/api/admin/charges?status=pendiente");
  const month = state.admin.chargeMonth || monthShiftLocal(today().slice(0, 7), 0);
  const generator = `<section class="card"><p class="section-label">FEES DEL MES</p><h2>Emitir fees de mantenimiento</h2>
    <p class="muted">Crea el cobro del fee de cada gimnasio que paga ese mes. Si ya existe, no lo duplica.</p>
    <div class="form-row"><label class="field">Mes<input type="month" data-admin-month value="${escapeHtml(month)}" /></label></div>
    <button class="btn full" data-action="admin-charges-generate">Emitir fees de ${monthLabel(month)}</button></section>`;
  if (!data) return generator + adminStatus(state.admin.charges, "los cobros");
  const total = data.charges.reduce((sum, charge) => sum + charge.amount, 0);
  const rows = data.charges.map((charge) => `<article class="list-item payment-row" data-key="pending:${charge.id}"><div><strong>${escapeHtml(charge.gymName)}</strong><small>${charge.concept === "licencia" ? "Licencia" : "Fee de mantenimiento"} · ${monthLabel(charge.period)}</small></div><div class="row-actions"><div class="record-value"><strong>${money(charge.amount, 2)}</strong></div><button class="btn ghost" data-action="admin-charge-paid" data-charge-id="${charge.id}">Marcar pagado</button></div></article>`).join("");
  return `${generator}<section class="card"><p class="section-label">POR COBRAR</p><h2>${data.charges.length ? `${money(total)} pendientes` : "Nada pendiente"}</h2><div class="list">${rows || emptyState("Todos los cobros están pagados.")}</div></section>`;
}

function fillAdminCosts(month) {
  const values = {};
  for (const row of state.admin.overview.data?.costs || []) if (row.month === month) values[row.category] = String(row.amount);
  state.admin.costs = { month, values };
}

function renderAdminCosts() {
  const data = adminData("overview", "/api/admin/overview");
  if (!data) return adminStatus(state.admin.overview, "los costos");
  if (!state.admin.costs) fillAdminCosts(data.referenceMonth);
  const draft = state.admin.costs;
  const rows = data.months.slice(-6).reverse();
  return `<section class="card expense-card"><p class="section-label">COSTOS DE SETTA</p><h2>Costos del mes</h2>
      <p class="muted">Escribe lo que SETTA pagó en el mes. Con esto se calculan la cobertura de costos y el resultado. Ventas y marketing aparte, porque con ellos se calcula cuánto cuesta conseguir un gimnasio. La referencia es el modelo del año 1, con una sola persona: el fundador desarrolla, vende, da soporte y hace el marketing con un sueldo de US$ 1.500 más IESS patronal, décimos y vacaciones (US$ 1.894,92 al mes); sin vendedor ni comisiones; Cloudflare, correo y dominio; US$ 300 al mes en campañas pagadas.</p>
      <div class="form-grid">
        <label class="field">Mes<input type="month" data-admin-cost="month" value="${escapeHtml(draft.month)}" max="${data.today.slice(0, 7)}" /></label>
        <div class="expense-grid">${data.costCategories.map((category) => `<label class="field">${SETTA_COST_LABELS[category]}<input data-admin-cost="${category}" inputmode="decimal" value="${escapeHtml(draft.values[category] ?? "")}" placeholder="${SETTA_COST_REFERENCE[category] ? `Ref. ${formatNumber(SETTA_COST_REFERENCE[category])}` : "0,00"}" /></label>`).join("")}</div>
      </div>
      <button class="btn full" data-action="admin-costs-save">Guardar costos de ${monthLabel(draft.month)}</button>
    </section>
    <section class="card money-card"><p class="section-label">ÚLTIMOS 6 MESES</p><h2>Costos registrados</h2>
      <div class="money-table" role="table" aria-label="Costos por mes"><div class="money-row money-head" role="row"><span role="columnheader">Mes</span><span role="columnheader">Costos</span><span role="columnheader">MRR</span><span role="columnheader">Cobertura</span><span role="columnheader">Resultado</span></div>
      ${rows.map((row) => `<div class="money-row" role="row"><span role="cell">${monthLabel(row.month)}</span><span role="cell">${row.costs === null ? "—" : money(row.costs)}</span><span role="cell">${money(row.mrr)}</span><span role="cell">${row.coverage === null ? "—" : percent(row.coverage)}</span><span role="cell" class="${row.result !== null && row.result < 0 ? "is-negative" : ""}">${row.result === null ? "—" : money(row.result)}</span></div>`).join("")}</div>
    </section>`;
}

async function saveContract() {
  const draft = state.admin.contract;
  draft.saving = true;
  render();
  try {
    const data = await api(`/api/admin/gyms/${draft.gymId}/contract`, { method: "PUT", body: JSON.stringify({
      status: draft.status, declaredUsers: Number(draft.declaredUsers), city: draft.city,
      pilotStart: draft.pilotStart || null, startDate: draft.startDate || null, endDate: draft.endDate || null,
    }) });
    state.admin.gym = { key: `/api/admin/gyms/${draft.gymId}`, data, loading: false, error: false, loadedAt: Date.now() };
    state.admin.contract = contractDraft(data);
    state.admin.gyms = emptyPanel();
    state.admin.overview = emptyPanel();
    state.admin.forecast = emptyPanel();
    state.admin.charges = emptyPanel();
    toast("Contrato guardado.");
    render();
  } catch (error) {
    draft.saving = false;
    toast(error.message, "error");
    render();
  }
}

async function markCharge(id, paid) {
  try {
    await api(`/api/admin/charges/${id}`, { method: "PATCH", body: JSON.stringify(paid ? { status: "pagado", paidOn: today() } : { status: "pendiente" }) });
    toast(paid ? "Cobro marcado como pagado." : "El cobro vuelve a pendiente.");
    reloadAdmin("charges", "gym", "gyms", "overview", "forecast");
  } catch (error) {
    toast(error.message, "error");
  }
}

async function generateFees() {
  const month = state.admin.chargeMonth || today().slice(0, 7);
  try {
    const { created } = await api("/api/admin/charges/generate", { method: "POST", body: JSON.stringify({ month }) });
    toast(created ? `Se emitieron ${created} fees de ${monthLabel(month)}.` : `Los fees de ${monthLabel(month)} ya estaban emitidos.`);
    reloadAdmin("charges", "gyms", "overview", "forecast");
  } catch (error) {
    toast(error.message, "error");
  }
}

async function saveAdminCosts() {
  const draft = state.admin.costs;
  const items = Object.fromEntries(state.admin.overview.data.costCategories.map((category) => [category, draft.values[category] ?? ""]));
  try {
    await api("/api/admin/costs", { method: "PUT", body: JSON.stringify({ month: draft.month, items }) });
    toast(`Costos de ${monthLabel(draft.month)} guardados.`);
    reloadAdmin("overview", "forecast");
  } catch (error) {
    toast(error.message, "error");
  }
}

// ---------------------------------------------------------------- finances
// The owner records what each member paid and the month's costs; the scorecard
// reads them with what SETTA already knows. A figure without data says what to
// record instead of showing an estimate.
const PERSPECTIVES = [
  ["Financiera", "¿El gimnasio cobra lo que vende y gana dinero?"],
  ["Cliente", "¿Los socios se quedan?"],
  ["Procesos internos", "¿Los socios nuevos arrancan bien y nadie se queda atrás?"],
  ["Aprendizaje y crecimiento", "¿El equipo y SETTA ayudan a entrenar con constancia?"],
];
const EXPENSE_LABELS = { arriendo: "Arriendo", nomina: "Nómina", servicios: "Servicios básicos", mantenimiento: "Mantenimiento", marketing: "Marketing", otros: "Otros" };
const PLAN_LABELS = { mensual: "Mensual", trimestral: "Trimestral", semestral: "Semestral", anual: "Anual", otro: "Otro" };
const MONTH_NAMES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

function money(value, digits = 0) {
  return new Intl.NumberFormat("es-EC", { style: "currency", currency: "USD", minimumFractionDigits: digits, maximumFractionDigits: digits }).format(Number(value || 0));
}

function percent(value) {
  return new Intl.NumberFormat("es-EC", { style: "percent", minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(value);
}

function monthLabel(month) {
  return `${MONTH_NAMES[Number(month.slice(5, 7)) - 1]} ${month.slice(2, 4)}`;
}

function emptyPayDraft() {
  return { query: "", results: [], member: null, paidOn: today(), amount: "", plan: "mensual", months: "1", status: "pagado", saving: false };
}

async function loadFinance() {
  const gym = activeGym();
  if (gym?.role !== "owner" || state.finance.loading) return;
  const key = gym.id;
  state.finance = { ...emptyPanel(), key, loading: true };
  try {
    const data = await api(`/api/gyms/${gym.id}/finance`);
    if (state.finance.key !== key) return;
    state.finance = { key, data, loading: false, error: false, loadedAt: Date.now() };
    if (!state.expenseDraft || state.expenseDraft.gymId !== key) fillExpenseDraft(data.referenceMonth);
  } catch {
    if (state.finance.key === key) state.finance = { ...state.finance, loading: false, error: true };
  }
  render();
}

function fillExpenseDraft(month) {
  const data = state.finance.data;
  const values = {};
  for (const row of data?.expenses || []) if (row.month === month) values[row.category] = String(row.amount);
  state.expenseDraft = { gymId: activeGym().id, month, values };
}

function renderFinance(gym) {
  if (state.finance.key !== gym.id && !state.finance.loading) queueMicrotask(loadFinance);
  if (!state.payDraft) state.payDraft = emptyPayDraft();
  const data = state.finance.key === gym.id ? state.finance.data : null;
  if (state.finance.error) return `<section class="card"><div class="notice warning">No se pudieron cargar las finanzas. <button class="inline-link" data-action="finance-retry">Reintentar</button></div></section>`;
  if (!data) return '<section class="card"><p class="muted list-status">Cargando…</p></section>';
  const noMoney = !data.months.some((row) => row.payments);
  return `
    ${noMoney ? `<div class="notice">Aún no hay pagos registrados. Registra los pagos de tus socios abajo, uno por uno o con un archivo CSV, para ver la perspectiva financiera. Lo demás ya sale de lo que tus socios registran en SETTA.</div>` : ""}
    ${renderScorecard(data)}
    ${renderChurnCard(data)}
    ${renderMoneyCard(data)}
    ${renderPaymentCard(data)}
    ${renderExpenseCard(data)}
    ${renderRecentPayments(data)}`;
}

function kpiValue(kpi, value = kpi.value) {
  if (value === null || value === undefined) return "—";
  if (kpi.unit === "months") return `${new Intl.NumberFormat("es-EC", { maximumFractionDigits: 1 }).format(value)} meses`;
  if (kpi.unit === "count") return formatNumber(value);
  return kpi.unit === "usd" ? money(value, 2) : percent(value);
}

// Mini bot of the scorecard: free, in the browser, only with the scorecard's own figures. Each answer is
// a rule a manager can check: what is under target, what each indicator drives, and the initiative it carries.
const DECISION_QUESTIONS = [
  ["first", "¿Qué decido primero?"],
  ["churn", "¿Qué gimnasio se nos puede ir?"],
  ["risk", "¿Dónde está el riesgo?"],
  ["good", "¿Qué va bien?"],
  ["map", "¿Se cumple el mapa estratégico?"],
  ["plan", "Plan de 90 días"],
];

function decisionAnswer(data, question, churn = null) {
  const kpis = data.kpis;
  const objectives = data.objectives || [];
  const gap = (k) => (k.met === null || k.target === null || k.value === null ? null : k.better === "lower" ? (k.value - k.target) / Math.abs(k.target || 1) : (k.target - k.value) / Math.abs(k.target || 1));
  const show = (k) => `${escapeHtml(k.name)}: <b>${kpiValue(k)}</b> (meta ${k.better === "lower" ? "≤" : "≥"} ${kpiValue(k, k.target)})`;
  const objectiveOf = (k) => objectives.find((o) => o.id === k.objective);
  const below = kpis.filter((k) => k.met === false);
  const noData = kpis.filter((k) => k.met === null);
  const leads = (k) => objectiveOf(k)?.drives || [];
  // Priority: a lead indicator under target whose driven objective is also under target fixes the cause;
  // then the biggest gap. Lead before lag: the lag only moves when the lead moves.
  const drivenBelow = (k) => leads(k).some((id) => below.some((b) => b.objective === id));
  const ranked = below.slice().sort((a, b) => (drivenBelow(b) - drivenBelow(a)) || ((b.kind === "Impulsor") - (a.kind === "Impulsor")) || ((gap(b) || 0) - (gap(a) || 0)));
  const totals = data.totals || {};
  const mrr = totals.mrr || 0;
  const monthCosts = totals.year ? totals.year.costs / 12 : null;

  const ml = churn && churn.model ? churn : null;
  const riskyGyms = ml ? ml.gyms.filter((g) => g.risk !== "bajo") : [];
  if (question === "first") {
    if (!ranked.length) return `<p><b>Todo lo medido está en meta.</b> La decisión es no cambiar lo que funciona y subir una meta: la que más sobra es ${show(kpis.filter((k) => k.met).sort((a, b) => (gap(a) || 0) - (gap(b) || 0))[0])}.</p>${noData.length ? `<p>Antes, mide lo que falta: ${noData.map((k) => escapeHtml(k.name)).join(", ")}.</p>` : ""}`;
    const urgent = riskyGyms.filter((g) => g.risk === "alto");
    const churnFirst = urgent.length ? `<li><b>Retener a ${urgent.slice(0, 2).map((g) => escapeHtml(g.name)).join(" y ")}</b><br><small>Por qué: cumplen los criterios de riesgo alto de cancelación (pago atrasado o dos criterios o más, con el modelo de machine learning entre ellos). Cada gimnasio que se va resta ${money(300)} al mes y baja el NRR.</small></li>` : "";
    return `<p>Ordené lo que está bajo meta: primero lo que causa otros problemas, después lo que está más lejos de su meta.${urgent.length ? " Arriba va el churn, porque perder un cliente cuesta más que ganar uno." : ""}</p><ol>${churnFirst}${ranked.slice(0, 3).map((k) => `<li><b>${escapeHtml(k.decision || "Revisar este indicador")}</b><br><small>Por qué: ${show(k)}, ${percent(Math.abs(gap(k)))} lejos de la meta.${leads(k).length ? ` Mueve ${leads(k).join(", ")}.` : ""}</small></li>`).join("")}</ol>`;
  }
  if (question === "churn") {
    if (!churn) return "<p>Cargando el modelo de churn…</p>";
    const head = `<p>En 12 meses cancelaron <b>${churn.lostYear}</b> ${churn.lostYear === 1 ? "gimnasio" : "gimnasios"} (churn promedio ${percent(churn.yearRate || 0)} al mes, ${money(churn.mrrLostYear)} de MRR perdido).</p>`;
    if (!ml) return `${head}<p>${escapeHtml(churn.note || "El modelo aún no tiene datos.")}</p>`;
    const list = riskyGyms.length ? riskyGyms.slice(0, 4) : ml.gyms.slice(0, 2);
    const ACTION = {
      payment: "llama al dueño por la cuota pendiente antes de que se convierta en cancelación",
      usage: "visita al dueño con su caída de socios activos y arma una campaña de reactivación con sus entrenadores",
      coaching: "capacita a sus entrenadores para asignar rutinas: los socios con rutina abandonan menos",
      model: "pide a sus entrenadores que contacten a los socios que bajaron de ritmo",
    };
    const first = (g) => (g.criteria || []).find((c) => c.met && c.id === "payment") || (g.criteria || []).find((c) => c.met);
    if (!riskyGyms.length) return `${head}<p>Revisé los ${ml.gyms.length} gimnasios que pagan con los 4 criterios (uso, abandono previsto por el modelo de machine learning, pago y entrenadores) y ninguno cumple alguno. <b>Decisión:</b> sigue con el seguimiento mensual.</p>`;
    return `${head}<p>Revisé cada gimnasio que paga con 4 criterios: uso en caída, abandono previsto por el modelo de machine learning, pago atrasado y entrenadores inactivos.</p><ol>${list.map((g) => `<li><b>${escapeHtml(g.name)}</b> · riesgo ${g.risk}<br><small>${escapeHtml(g.reasons.join("; "))}. ${g.active} socios activos.</small>${first(g) ? `<br><small><b>Qué hacer:</b> ${ACTION[first(g).id]}.</small>` : ""}</li>`).join("")}</ol><p><b>Decisión:</b> empieza esta semana por ${escapeHtml(list[0].name)}${first(list[0]) ? `: ${ACTION[first(list[0]).id]}` : ""}. Cada gimnasio que se va son ${money(300)} al mes.</p>`;
  }
  if (question === "risk") {
    const items = [];
    if (riskyGyms.length) items.push(`Churn: el modelo de machine learning marca ${riskyGyms.length} ${riskyGyms.length === 1 ? "gimnasio" : "gimnasios"} en riesgo (${riskyGyms.slice(0, 3).map((g) => escapeHtml(g.name)).join(", ")}). Son ${money(riskyGyms.length * 300)} de MRR en juego.`);
    below.forEach((k) => items.push(`${show(k)}.`));
    if (monthCosts !== null) items.push(mrr >= monthCosts ? `Caja: el MRR (${money(mrr)}) cubre ${new Intl.NumberFormat("es-EC", { maximumFractionDigits: 1 }).format(mrr / monthCosts)} veces los costos del mes (${money(monthCosts)}). Riesgo bajo.` : `Caja: el MRR (${money(mrr)}) no cubre los costos del mes (${money(monthCosts)}). Faltan ${money(monthCosts - mrr)}.`);
    if (totals.payingGyms) items.push(`Concentración: cada gimnasio es ${percent(1 / totals.payingGyms)} del MRR. Si se va uno, se pierden ${money(mrr / totals.payingGyms)} al mes.`);
    noData.forEach((k) => items.push(`Sin datos: ${escapeHtml(k.name)}. No se puede decidir sobre lo que no se mide.`));
    return `<ul>${items.map((t) => `<li>${t}</li>`).join("")}</ul>`;
  }
  if (question === "good") {
    const good = kpis.filter((k) => k.met).sort((a, b) => (gap(a) || 0) - (gap(b) || 0));
    if (!good.length) return "<p>Aún no hay indicadores en meta.</p>";
    return `<p>${good.length} de ${kpis.length} indicadores están en meta. Los más holgados:</p><ul>${good.slice(0, 4).map((k) => `<li>${show(k)}.</li>`).join("")}</ul><p><b>Decisión:</b> cuando un indicador está muy por encima de la meta, la meta es fácil. Súbela el próximo trimestre.</p>`;
  }
  if (question === "map") {
    const lines = objectives.filter((o) => o.drives.length).map((o) => {
      const own = kpis.filter((k) => k.objective === o.id && k.met !== null);
      const ownOk = own.length && own.every((k) => k.met);
      const targets = o.drives.flatMap((id) => kpis.filter((k) => k.objective === id && k.met !== null));
      const targetsOk = targets.length && targets.every((k) => k.met);
      if (!own.length || !targets.length) return `<li><b>${o.id} → ${o.drives.join(", ")}</b>: faltan datos para probarlo.</li>`;
      if (ownOk && !targetsOk) return `<li><b>${o.id} → ${o.drives.join(", ")}: no se cumple.</b> ${escapeHtml(o.name)} está en meta, pero lo que impulsa no. Revisa esta hipótesis.</li>`;
      if (!ownOk && targetsOk) return `<li><b>${o.id} → ${o.drives.join(", ")}</b>: el resultado está en meta, pero ${escapeHtml(o.name.toLowerCase())} no. Es una alerta temprana: puede caer después.</li>`;
      return `<li><b>${o.id} → ${o.drives.join(", ")}</b>: ${ownOk ? "se cumple." : "los dos están bajo meta, la relación se sostiene. Arregla primero el de abajo."}</li>`;
    });
    return `<p>Cada flecha del mapa es una hipótesis: si mejora lo de abajo, mejora lo de arriba. Así está cada una con los datos:</p><ul>${lines.join("")}</ul>`;
  }
  if (question === "plan") {
    const picks = ranked.length ? ranked.slice(0, 3) : kpis.filter((k) => k.met === null).slice(0, 3);
    const steps = picks.length ? picks : kpis.slice(0, 1);
    const month = (n) => monthLabel(monthShiftLocal(data.today.slice(0, 7), n));
    return `<ol>${steps.map((k, i) => `<li><b>${month(i)}:</b> ${escapeHtml(k.decision || `medir ${k.name}`)}<br><small>Se mide con: ${escapeHtml(k.name)} (hoy ${k.value === null ? "sin dato" : kpiValue(k)}).</small></li>`).join("")}<li><b>${month(3)}:</b> revisar el scorecard completo y ajustar metas.</li></ol>`;
  }
  return "";
}

// Free text in rules mode goes to the closest prepared question.
function advisorRoute(text) {
  const t = text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  if (/churn|cancel|perder|se va|se van|retener|retencion|riesgo de|abandono|machine|modelo/.test(t)) return "churn";
  if (/riesgo|peligro|preocup|caja|concentr/.test(t)) return "risk";
  if (/bien|fuerte|logro|meta cumpl/.test(t)) return "good";
  if (/mapa|hipotesis|causa|estrateg/.test(t)) return "map";
  if (/plan|90|trimestre|proxim|semana/.test(t)) return "plan";
  return "first";
}

// The Advisor's door in the Resumen: what it will read and three questions; the chat opens in its own sheet.
function renderAdvisor(data, churn) {
  const ai = state.coachMode === "ai";
  const below = data.kpis.filter((k) => k.met === false).length;
  const risky = churn?.gyms ? churn.gyms.filter((g) => g.risk !== "bajo").length : null;
  return `<section class="card bot-teaser" data-key="advisor-teaser"><div class="bot-teaser-head"><span class="bot-orb is-big" data-state="${state.admin.advisor.sending ? "thinking" : "idle"}" aria-hidden="true"></span><div><p class="section-label">ASESOR DE SETTA · ${ai ? "IA GENERATIVA + MACHINE LEARNING" : "MACHINE LEARNING + REGLAS"}</p><h2>¿Qué decido con estos números?</h2></div></div>
    <p class="muted">Lee el Balanced Scorecard (${below} de ${data.kpis.length} indicadores bajo meta), el churn${risky === null ? "" : ` (${risky} ${risky === 1 ? "gimnasio" : "gimnasios"} en riesgo)`} y el modelo de machine learning, y te dice qué hacer esta semana.</p>
    <div class="bot-chips">${DECISION_QUESTIONS.slice(0, 3).map(([id, text], i) => `<button type="button" class="chip bot-chip" data-style="--i:${i}" data-action="bot-ask" data-kind="advisor" data-view="${id}" data-text="${escapeHtml(text)}">${escapeHtml(text)}</button>`).join("")}</div>
    <button class="btn bot-teaser-open" data-action="bot-open" data-kind="advisor">${icon("sparkles")}${state.admin.advisor.messages.length ? "Seguir la conversación" : "Abrir el Asesor"}</button>
  </section>`;
}

// Each variable in plain words: what happens to churn when the variable is high.
function churnImportanceText(w) {
  const up = w.highRate !== null && w.lowRate !== null && w.highRate > w.lowRate;
  const plain = {
    recency: up ? "Mientras más días pasan sin entrenar, más riesgo" : "Los días sin entrenar no suben el riesgo",
    sessions: up ? "Más sesiones en el mes, más riesgo" : "Más sesiones en el mes, menos riesgo",
    weeks: up ? "Entrenar en más semanas del mes sube el riesgo" : "Entrenar todas las semanas del mes baja el riesgo",
    previous: up ? "Haber entrenado mucho el mes anterior sube el riesgo si ahora baja" : "Haber entrenado el mes anterior baja el riesgo",
    trend: up ? "Subir de sesiones frente al mes anterior sube el riesgo" : "Bajar de sesiones frente al mes anterior sube el riesgo",
    tenure: up ? "Llevar más meses como socio sube el riesgo" : "Llevar más meses como socio baja el riesgo",
    newcomer: up ? "El primer mes en el gimnasio sube el riesgo" : "El primer mes en el gimnasio baja el riesgo",
    routine: up ? "Tener rutina del entrenador sube el riesgo" : "Tener rutina del entrenador baja el riesgo",
  };
  return plain[w.id] || w.label;
}

function decimalsLocal(v, digits) {
  return new Intl.NumberFormat("es-EC", { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(v);
}

function renderChurnSection(churn) {
  if (!churn) return adminStatus(state.admin.churn, "el churn");
  const rows = churn.gymChurn.filter((r) => r.rate !== null);
  const chart = rows.length ? lineChart({
    id: "setta-churn", label: "Churn de gimnasios por mes", months: rows.map((r) => r.month), height: "sm", format: (v) => percent(v),
    series: [
      { label: "Churn del mes (gimnasios que cancelan ÷ los que pagaban)", cls: "s-real", values: rows.map((r) => r.rate) },
      { label: "Promedio del año", cls: "s-ref", dashed: true, values: rows.map(() => churn.yearRate || 0) },
    ],
    note: "Un gimnasio que cancela en un mes con pocos clientes mueve mucho el porcentaje; por eso se mira el promedio del año.",
  }) : "";
  const top = `<section class="card gym-stats-card" data-key="churn-top"><p class="section-label">CHURN · GIMNASIOS QUE CANCELAN</p><h2>${churn.lostYear ? `${churn.lostYear} ${churn.lostYear === 1 ? "gimnasio canceló" : "gimnasios cancelaron"} en 12 meses` : "Ningún gimnasio canceló en 12 meses"}</h2>
    <div class="gym-stats">
      <div><small>CHURN MENSUAL</small><strong>${percent(churn.yearRate || 0)}</strong><span>promedio de 12 meses</span></div>
      <div><small>MRR PERDIDO</small><strong>${money(churn.mrrLostYear)}</strong><span>al mes, por las cancelaciones del año</span></div>
      <div class="${churn.gyms.some((g) => g.risk === "alto") ? "is-risk" : "is-good"}"><small>EN RIESGO HOY</small><strong>${churn.gyms.filter((g) => g.risk !== "bajo").length}</strong><span>gimnasios con riesgo alto o medio según los 4 criterios</span></div>
      <div><small>SOCIOS QUE SE IRÍAN</small><strong>${churn.members ? Math.round(churn.members.expectedLeaving) : "—"}</strong><span>${churn.members ? `de ${churn.members.active} activos (${percent(churn.members.predictedRate)}) este mes` : "sin modelo"}</span></div>
    </div>${chart}</section>`;
  if (!churn.model) return `${top}<section class="card"><p class="muted">${escapeHtml(churn.note || "")}</p></section>`;
  const ev = churn.evaluation;
  const aucTen = ev?.auc ? Math.round(ev.auc * 10) : null;
  const comparison = churn.model.comparison || [];
  const bestMean = Math.max(...comparison.map((c) => c.mean ?? 0));
  const champion = comparison.find((c) => c.champion);
  const tie = champion && champion.mean < bestMean;
  const folds = churn.model.folds || [];
  const table = comparison.length ? `<div class="money-table ml-table" role="table" aria-label="Comparación de modelos">
      <div class="money-row money-head" role="row"><span role="columnheader">Modelo</span>${folds.map((f) => `<span role="columnheader">${escapeHtml(monthLabel(f.month))}</span>`).join("")}<span role="columnheader" aria-label="Promedio"><b class="th-long">Promedio</b><b class="th-short" aria-hidden="true">Prom.</b></span></div>
      ${comparison.map((c) => `<div class="money-row${c.champion ? " is-champion" : ""}" role="row"><span role="cell">${escapeHtml(c.name)}${c.champion ? '<small class="champion-tag">En uso</small>' : ""}</span>${c.aucs.map((a) => `<span role="cell">${a === null ? "—" : decimalsLocal(a, 3)}</span>`).join("")}<span role="cell"><b>${c.mean === null ? "—" : decimalsLocal(c.mean, 3)}</b></span></div>`).join("")}
    </div>` : "";
  const model = `<section class="card ml-card" data-key="churn-ml"><p class="section-label">MACHINE LEARNING · QUIÉN SE PUEDE IR</p><h2>Tres modelos compiten; gana el que mejor predice</h2>
    <p class="muted">Un gimnasio cancela SETTA cuando sus socios dejan de usarla. Con <b>${formatNumber(churn.model.trainedOn)}</b> meses de socios (${monthLabel(churn.model.from)} a ${monthLabel(churn.model.through)}) probamos una regresión logística, un Random Forest y un Gradient Boosting. Cada uno aprendió con los meses anteriores y predijo ${folds.length || 3} meses que no vio. Ganó <b>${escapeHtml(churn.model.kind)}</b>${tie ? ": los tres quedaron a menos de 0,005 de AUC, y ante un empate gana el más simple, que se explica y se audita mejor" : ", con el mejor AUC promedio"}.</p>
    ${table}
    <p class="chart-note">AUC: la probabilidad de que el modelo le dé más riesgo a un socio que se fue que a uno que se quedó (0,5 es al azar, 1 es perfecto). Ningún modelo ve el mes con el que se le evalúa.</p>
    ${ev ? `<div class="gym-stats">
      <div class="${ev.auc >= 0.7 ? "is-good" : "is-risk"}"><small>¿DISTINGUE BIEN?</small><strong>${aucTen} de 10</strong><span>veces le da más riesgo al socio que se fue que al que se quedó (AUC ${decimalsLocal(ev.auc, 2)} en ${monthLabel(ev.month)}).</span></div>
      <div><small>PRUEBA CON ${monthLabel(ev.month).toUpperCase()}</small><strong>${ev.recall === null ? "—" : `${Math.round(ev.recall * ev.left)} de ${ev.left}`}</strong><span>socios que se fueron, detectados sin ver ${monthLabel(ev.month)}. ${ev.precision === null ? "" : `De cada 10 alertas, ${Math.round(ev.precision * 10)} fueron ciertas.`}</span></div>
    </div>` : ""}
    <h3 class="forecast-sub">Qué mira el modelo</h3>
    <ol class="plan-steps">${churn.model.importance.slice(0, 4).map((w, i) => `<li><b>${i + 1}</b><div><strong>${escapeHtml(churnImportanceText(w))}</strong><span>${escapeHtml(w.label)} · ${percent(w.importance)} del peso en el modelo · abandono ${percent(w.highRate || 0)} con valor alto y ${percent(w.lowRate || 0)} con valor bajo</span></div></li>`).join("")}</ol>
    <p class="chart-note">Solo cifras por gimnasio: el dueño de SETTA nunca ve socios ni sesiones. Los modelos se vuelven a entrenar y comparar cuando cambian los datos.</p></section>`;
  const criteria = churn.criteria || [];
  const risk = `<section class="card ml-card" data-key="churn-risk"><p class="section-label">RIESGO DE CANCELACIÓN · CRITERIOS</p><h2>¿Qué gimnasio nos puede cancelar?</h2>
    <p class="muted">Cada gimnasio cliente se revisa con ${criteria.length} criterios, cada uno sí o no, con lo que registra la app. <b>Riesgo alto:</b> un pago atrasado o dos criterios o más. <b>Medio:</b> un criterio. <b>Bajo:</b> ninguno.</p>
    <ol class="plan-steps">${criteria.map((c, i) => `<li><b>${i + 1}</b><div><strong>${escapeHtml(c.label)}</strong><span>${escapeHtml(c.rule)}</span></div></li>`).join("")}</ol>
    <div class="money-table churn-table" role="table" aria-label="Riesgo de cancelación por gimnasio">
      <div class="money-row money-head" role="row"><span role="columnheader">Gimnasio</span><span role="columnheader">Activos</span><span role="columnheader">Criterios</span><span role="columnheader">Riesgo</span></div>
      ${churn.gyms.map((g) => `<div class="money-row" role="row"><span role="cell">${escapeHtml(g.name)}${(g.criteria || []).filter((c) => c.met).map((c) => `<small>${escapeHtml(criteria.find((x) => x.id === c.id)?.label || "")}: ${escapeHtml(c.detail)}</small>`).join("")}</span><span role="cell">${g.active}</span><span role="cell">${(g.criteria || []).filter((c) => c.met).length} de ${criteria.length}</span><span role="cell"><span class="risk-pill is-${g.risk}">${g.risk}</span></span></div>`).join("")}
    </div></section>`;
  return top + risk + model;
}

function renderScorecard(data, options = {}) {
  const met = data.kpis.filter((kpi) => kpi.met === true).length;
  const measured = data.kpis.filter((kpi) => kpi.met !== null).length;
  const groups = PERSPECTIVES.map(([name, defaultQuestion]) => {
    const question = options.questions?.[name] || defaultQuestion;
    const kpiRow = (kpi) => {
      const status = kpi.met === null ? ["none", "Sin datos"] : kpi.met ? ["ok", "En meta"] : ["bad", "Bajo meta"];
      const target = kpi.target === null ? "—" : `${kpi.better === "higher" ? "≥" : "≤"} ${kpiValue(kpi, kpi.target)}`;
      const period = kpi.month ? (kpi.month === data.today.slice(0, 7) ? "hoy" : `altas de ${monthLabel(kpi.month)}`) : monthLabel(data.referenceMonth);
      return `<article class="kpi-row" data-key="kpi:${kpi.id}">
        <div class="kpi-main"><strong>${escapeHtml(kpi.name)}</strong>${kpi.kind ? `<small class="kpi-kind">${kpi.kind === "Resultado" ? "Indicador de resultado" : "Indicador impulsor"}</small>` : ""}<small>${escapeHtml(kpi.note)}</small><small class="kpi-basis">Meta: ${escapeHtml(kpi.basis)}</small>${kpi.decision ? `<small class="kpi-decision${kpi.met === false ? " is-due" : ""}">${kpi.met === false ? "Decisión ahora" : "Si baja de la meta"}: ${escapeHtml(kpi.decision)}</small>` : ""}</div>
        <div class="kpi-num"><small>${escapeHtml(period)}</small><strong>${kpiValue(kpi)}</strong></div>
        <div class="kpi-num"><small>META</small><span>${target}</span></div>
        <span class="kpi-status is-${status[0]}">${status[1]}</span>
      </article>`;
    };
    const own = data.kpis.filter((kpi) => kpi.perspective === name);
    const rows = data.objectives
      ? data.objectives.filter((o) => o.perspective === name).map((o) => {
        const drives = o.drives.map((id) => data.objectives.find((x) => x.id === id)).filter(Boolean);
        return `<div class="kpi-objective" data-key="objective:${o.id}"><p class="kpi-objective-head"><span class="objective-id">${o.id}</span><strong>${escapeHtml(o.name)}</strong></p>${drives.length ? `<small class="objective-drives">Impulsa → ${drives.map((x) => `${x.id} ${escapeHtml(x.name)}`).join(" · ")}</small>` : ""}${own.filter((kpi) => kpi.objective === o.id).map(kpiRow).join("")}</div>`;
      }).join("")
      : own.map(kpiRow).join("");
    return `<div class="kpi-group"><p class="section-label">${name.toUpperCase()}</p><p class="kpi-question">${question}</p>${rows}</div>`;
  }).join("");
  return `<section class="card scorecard-card">
    <p class="section-label">${options.label || "BALANCED SCORECARD"} · ${monthLabel(data.referenceMonth).toUpperCase()}</p>
    <h2>${measured ? `${met} de ${measured} indicadores en meta` : "Indicadores"}</h2>
    <p class="muted">${options.lead || "Se lee de abajo hacia arriba: un equipo que acompaña y socios con hábito hacen que los nuevos arranquen bien, eso sostiene la retención y la retención, los ingresos."} Se mide el último mes completo.</p>
    <div class="kpi-groups">${groups}</div>
  </section>`;
}

function renderChurnCard(data) {
  const rows = data.months.filter((row) => row.churn !== null);
  const last = rows[rows.length - 1];
  const target = data.kpis.find((kpi) => kpi.id === "churn").target;
  const chart = rows.length ? lineChart({
    id: "owner-churn", label: "Churn de socios por mes", months: rows.map((row) => row.month), height: "sm", format: (v) => percent(v),
    series: [
      { label: "Churn del mes", cls: "s-1", values: rows.map((row) => row.churn) },
      { label: `Meta ≤ ${percent(target)}`, cls: "s-goal", dashed: true, values: rows.map(() => target) },
    ],
  }) : emptyState("El churn aparece cuando haya dos meses con sesiones registradas.");
  return `<section class="card churn-card">
    <p class="section-label">CHURN</p>
    <h2>${last ? `${percent(last.churn)} en ${monthLabel(last.month)}` : "Churn mensual"}</h2>
    <p class="muted">${last ? `${formatNumber(last.churned)} socios que entrenaron en ${monthLabel(monthShiftLocal(last.month, -1))} no volvieron a entrenar en ${monthLabel(last.month)}. ` : ""}Mientras la línea esté por debajo de la meta (${percent(target)}), vas bien.</p>
    ${chart}
    <button class="btn ghost full" data-action="finance-risk">${icon("users")}Ver socios en riesgo</button>
  </section>`;
}

function monthShiftLocal(month, delta) {
  const [year, number] = month.split("-").map(Number);
  return new Date(Date.UTC(year, number - 1 + delta, 1)).toISOString().slice(0, 7);
}

function renderMoneyCard(data) {
  const rows = data.months.slice(-6).reverse();
  return `<section class="card money-card">
    <p class="section-label">INGRESOS Y COSTOS</p><h2>Últimos 6 meses</h2>
    <div class="money-table" role="table" aria-label="Ingresos y costos por mes">
      <div class="money-row money-head" role="row"><span role="columnheader">Mes</span><span role="columnheader">Cobrado</span><span role="columnheader">Pendiente</span><span role="columnheader">Costos</span><span role="columnheader">Margen</span></div>
      ${rows.map((row) => `<div class="money-row" role="row"><span role="cell">${monthLabel(row.month)}${row.complete ? "" : " (en curso)"}</span><span role="cell">${row.payments ? money(row.revenue) : "—"}</span><span role="cell">${row.pending ? money(row.pending) : "—"}</span><span role="cell">${row.expenses === null ? "—" : money(row.expenses)}</span><span role="cell">${row.margin === null ? "—" : percent(row.margin)}</span></div>`).join("")}
    </div>
    <p class="chart-note">Cobrado: pagos registrados como pagados en el mes. Margen: solo si registraste los costos de ese mes.</p>
  </section>`;
}

function renderPaymentCard(data) {
  const draft = state.payDraft;
  const results = draft.member ? "" : draft.results.map((member) => `<button type="button" class="list-item pay-result" data-action="pay-pick" data-user-id="${member.userId}" data-name="${escapeHtml(member.displayName)}"><strong>${escapeHtml(member.displayName)}</strong></button>`).join("");
  return `<section class="card payment-card">
    <p class="section-label">PAGOS</p><h2>Registrar un pago</h2>
    <div class="form-grid">
      <label class="field">Socio${draft.member ? `<span class="picked">${escapeHtml(draft.member.displayName)} <button type="button" class="inline-link" data-action="pay-unpick">Cambiar</button></span>` : `<input data-pay="query" value="${escapeHtml(draft.query)}" placeholder="Busca por nombre" autocomplete="off" />`}</label>
      ${results ? `<div class="list pay-results">${results}</div>` : ""}
      <div class="form-row">
        <label class="field">Fecha<input type="date" data-pay="paidOn" value="${escapeHtml(draft.paidOn)}" /></label>
        <label class="field">Monto (US$)<input data-pay="amount" inputmode="decimal" value="${escapeHtml(draft.amount)}" placeholder="32,00" /></label>
      </div>
      <div class="form-row">
        <label class="field">Plan<select data-pay="plan">${data.plans.map((plan) => `<option value="${plan}" ${draft.plan === plan ? "selected" : ""}>${PLAN_LABELS[plan]}</option>`).join("")}</select></label>
        <label class="field">Meses que cubre<input data-pay="months" inputmode="numeric" value="${escapeHtml(draft.months)}" /></label>
        <label class="field">Estado<select data-pay="status"><option value="pagado" ${draft.status === "pagado" ? "selected" : ""}>Pagado</option><option value="pendiente" ${draft.status === "pendiente" ? "selected" : ""}>Pendiente</option></select></label>
      </div>
    </div>
    <button class="btn full" data-action="pay-save" ${draft.member && draft.amount && !draft.saving ? "" : "disabled"}>${draft.saving ? "Guardando…" : "Guardar pago"}</button>
    <div class="import-box">
      <p class="section-label">IMPORTAR DESDE TU SISTEMA DE COBRO</p>
      <p class="muted">Un archivo CSV con las columnas <code>correo, fecha, monto, plan, meses, estado</code>. El correo es el de la cuenta de SETTA del socio; la fecha va como AAAA-MM-DD.</p>
      <label class="btn secondary file-btn">${icon("plus")}Elegir archivo CSV<input type="file" accept=".csv,text/csv" data-pay-file /></label>
    </div>
  </section>`;
}

function renderExpenseCard(data) {
  const draft = state.expenseDraft;
  return `<section class="card expense-card">
    <p class="section-label">COSTOS</p><h2>Costos del mes</h2>
    <p class="muted">Escribe lo que pagaste en el mes. Con esto se calcula el margen; deja vacío lo que no aplique.</p>
    <div class="form-grid">
      <label class="field">Mes<input type="month" data-expense="month" value="${escapeHtml(draft.month)}" max="${data.today.slice(0, 7)}" /></label>
      <div class="expense-grid">${data.expenseCategories.map((category) => `<label class="field">${EXPENSE_LABELS[category]}<input data-expense="${category}" inputmode="decimal" value="${escapeHtml(draft.values[category] ?? "")}" placeholder="0,00" /></label>`).join("")}</div>
    </div>
    <button class="btn full" data-action="expense-save">Guardar costos de ${monthLabel(draft.month)}</button>
  </section>`;
}

function renderRecentPayments(data) {
  const rows = data.recentPayments.map((payment) => `<article class="list-item payment-row" data-key="payment:${payment.id}" data-exit="collapse"><div><strong>${escapeHtml(payment.displayName)}</strong><small>${formatDate(payment.paidOn)} · ${PLAN_LABELS[payment.plan]} · ${payment.months} ${payment.months === 1 ? "mes" : "meses"}</small></div><div class="row-actions"><div class="record-value"><strong>${money(payment.amount, 2)}</strong><small class="${payment.status === "pendiente" ? "is-pending" : ""}">${payment.status === "pendiente" ? "Pendiente" : "Pagado"}</small></div><button class="btn ghost icon-btn" data-action="payment-delete" data-payment-id="${payment.id}" aria-label="Borrar pago de ${escapeHtml(payment.displayName)}">${icon("trash")}</button></div></article>`).join("");
  return `<section class="card">
    <p class="section-label">ÚLTIMOS PAGOS</p><h2>Registrados</h2>
    <div class="list">${rows || emptyState("Aún no registraste pagos.")}</div>
  </section>`;
}

async function searchPayMember(value) {
  const draft = state.payDraft;
  draft.query = value;
  const query = value.trim();
  if (query.length < 2) { draft.results = []; render(); return; }
  try {
    const data = await api(`/api/gyms/${activeGym().id}/members?q=${encodeURIComponent(query)}&limit=8`);
    if (state.payDraft === draft && draft.query === value) { draft.results = data.members; render(); }
  } catch {
    // A failed search leaves the previous suggestions.
  }
}

function reloadFinance() {
  state.finance = emptyPanel();
  render();
}

async function savePayment() {
  const draft = state.payDraft;
  if (!draft.member) return toast("Elige al socio.", "error");
  draft.saving = true;
  render();
  try {
    await api(`/api/gyms/${activeGym().id}/payments`, { method: "POST", body: JSON.stringify({ rows: [{ userId: draft.member.userId, paidOn: draft.paidOn, amount: draft.amount, plan: draft.plan, months: draft.months, status: draft.status }] }) });
    state.payDraft = { ...emptyPayDraft(), paidOn: draft.paidOn, plan: draft.plan, months: draft.months };
    toast(`Pago de ${draft.member.displayName} guardado.`);
    reloadFinance();
  } catch (error) {
    draft.saving = false;
    toast(error.data?.rejected?.[0]?.error || error.message, "error");
    render();
  }
}

// CSV from the gym's billing system: comma or semicolon, quotes allowed.
function parseCsv(text) {
  const lines = text.replace(/^﻿/, "").split(/\r?\n/).filter((line) => line.trim());
  if (!lines.length) return [];
  const separator = (lines[0].match(/;/g) || []).length > (lines[0].match(/,/g) || []).length ? ";" : ",";
  const split = (line) => {
    const cells = [];
    let cell = "";
    let quoted = false;
    for (let i = 0; i < line.length; i += 1) {
      const char = line[i];
      if (char === '"' && quoted && line[i + 1] === '"') { cell += '"'; i += 1; }
      else if (char === '"') quoted = !quoted;
      else if (char === separator && !quoted) { cells.push(cell.trim()); cell = ""; }
      else cell += char;
    }
    cells.push(cell.trim());
    return cells;
  };
  const NAMES = { correo: "email", email: "email", fecha: "paidOn", date: "paidOn", monto: "amount", amount: "amount", valor: "amount", plan: "plan", meses: "months", months: "months", estado: "status", status: "status" };
  const header = split(lines[0]).map((name) => NAMES[name.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")] || null);
  return lines.slice(1).map((line) => {
    const row = {};
    split(line).forEach((value, index) => { if (header[index]) row[header[index]] = value; });
    return row;
  });
}

async function importPayments(file) {
  if (!file) return;
  if (file.size > 2_000_000) return toast("El archivo pesa más de 2 MB. Divídelo en partes.", "error");
  const rows = parseCsv(await file.text());
  if (!rows.length) return toast("El archivo no tiene filas.", "error");
  if (rows.length > 2000) return toast("Importa hasta 2000 pagos por archivo.", "error");
  try {
    const result = await api(`/api/gyms/${activeGym().id}/payments`, { method: "POST", body: JSON.stringify({ rows }) });
    const first = result.rejected[0];
    toast(result.rejectedCount ? `Se guardaron ${result.saved} pagos. ${result.rejectedCount} filas con error; la primera es la ${first.row}: ${first.error}` : `Se guardaron ${result.saved} pagos.`, result.rejectedCount ? "error" : "success");
    reloadFinance();
  } catch (error) {
    const first = error.data?.rejected?.[0];
    toast(first ? `${error.message} Fila ${first.row}: ${first.error}` : error.message, "error");
  }
}

async function saveExpensesForm() {
  const draft = state.expenseDraft;
  const items = Object.fromEntries(state.finance.data.expenseCategories.map((category) => [category, draft.values[category] ?? ""]));
  try {
    await api(`/api/gyms/${activeGym().id}/expenses`, { method: "PUT", body: JSON.stringify({ month: draft.month, items }) });
    toast(`Costos de ${monthLabel(draft.month)} guardados.`);
    state.expenseDraft = { ...draft };
    reloadFinance();
  } catch (error) {
    toast(error.message, "error");
  }
}

async function deletePaymentRow(id) {
  try {
    await api(`/api/gyms/${activeGym().id}/payments/${id}`, { method: "DELETE" });
    toast("Pago borrado.");
    reloadFinance();
  } catch (error) {
    toast(error.message, "error");
  }
}

async function loadGymRoutines() {
  const gym = activeGym();
  if (!isStaff(gym) || state.gymRoutines.loading) return;
  const key = gym.id;
  state.gymRoutines = { ...emptyRoutines(), key, loading: true };
  try {
    const { routines } = await api(`/api/gyms/${gym.id}/routines`);
    if (state.gymRoutines.key === key) state.gymRoutines = { key, items: routines, loading: false, error: false };
  } catch {
    if (state.gymRoutines.key === key) state.gymRoutines = { ...state.gymRoutines, loading: false, error: true };
  }
  render();
}

function renderRoutinesCard(gym) {
  const list = state.gymRoutines;
  const rows = list.items.map((routine) => `<article class="list-item routine-row" data-key="routine:${routine.id}" data-exit="collapse"><div><strong>${escapeHtml(routine.name)}</strong><small>${routine.exercises.length} ${routine.exercises.length === 1 ? "ejercicio" : "ejercicios"} · ${routine.assignedCount ? `asignada a ${routine.assignedCount} ${routine.assignedCount === 1 ? "persona" : "personas"}` : "sin asignar"}</small></div><div class="row-actions"><button class="btn ghost" data-action="routine-assign" data-routine-id="${routine.id}">Asignar</button><button class="btn ghost icon-btn" data-action="routine-edit" data-routine-id="${routine.id}" aria-label="Editar ${escapeHtml(routine.name)}">${icon("pencil")}</button></div></article>`).join("");
  return `<section class="card routines-card">
    <div class="card-title-row"><div><p class="section-label">RUTINAS DEL GIMNASIO</p><h2>Plantillas para tus socios</h2></div><button class="btn secondary" data-action="routine-new">${icon("plus")}Nueva</button></div>
    <div class="list routine-list">${rows || (list.loading || list.key !== gym.id ? '<p class="muted list-status">Cargando…</p>' : list.error ? "" : emptyState("Arma una rutina con el catálogo y asígnala a tus socios."))}</div>
    ${list.error ? '<div class="notice warning list-status">No se pudieron cargar las rutinas. <button class="inline-link" data-action="routine-retry">Reintentar</button></div>' : ""}
  </section>`;
}

let templateKey = 0;
function templateExercise(item = null) {
  templateKey += 1;
  return { key: templateKey, slug: item?.exerciseSlug || null, query: item?.exercise || "", sets: String(item?.sets ?? 3), reps: String(item?.reps ?? 10), rir: String(item?.rir ?? 2) };
}

function openRoutineEditor(id = null) {
  const routine = state.gymRoutines.items.find((item) => item.id === id);
  state.routineDraft = routine
    ? { id: routine.id, name: routine.name, notes: routine.notes, exercises: routine.exercises.map(templateExercise) }
    : { id: null, name: "", notes: "", exercises: [templateExercise()] };
  state.routineSuggest = null;
  render();
}

function renderRoutineEditor() {
  const draft = state.routineDraft;
  return `
    <div class="page-head"><div><p class="section-label">RUTINA DEL GIMNASIO</p><h1 class="page-title">${draft.id ? "Editar rutina" : "Nueva rutina"}</h1><p class="muted">Elige los ejercicios del catálogo y marca series, repeticiones y RIR. El Coach ajusta el peso de cada socio.</p></div></div>
    <section class="card form-grid">
      <label class="field">Nombre de la rutina<input data-routine-field="name" value="${escapeHtml(draft.name)}" placeholder="Ej. Fuerza A" maxlength="100" /></label>
      <label class="field">Indicaciones (opcional)<textarea data-routine-field="notes" maxlength="500" placeholder="Ej. Calienta 10 minutos antes de empezar.">${escapeHtml(draft.notes)}</textarea></label>
    </section>
    ${draft.exercises.map(templateExerciseCard).join("")}
    <button class="btn secondary full add-exercise" data-action="routine-add-exercise" ${draft.exercises.length >= 20 ? "disabled" : ""}>${icon("plus")}Añadir ejercicio</button>
    <div class="editor-actions routine-actions"><button class="btn ghost" data-action="routine-cancel">Cancelar</button><button class="btn" data-action="routine-save">${draft.id ? "Guardar cambios" : "Guardar rutina"}</button></div>
    ${draft.id ? `<button class="btn danger full" data-action="routine-delete">${icon("trash")}Eliminar rutina</button>` : ""}
  `;
}

function templateExerciseCard(exercise, index) {
  const entry = exercise.slug ? catalog.bySlug.get(exercise.slug) : null;
  const suggestions = state.routineSuggest === index ? exerciseSuggestions(exercise.query) : [];
  const single = state.routineDraft.exercises.length === 1;
  return `<section class="card template-exercise" data-key="template:${exercise.key}" data-exit="collapse">
    <div class="template-head"><p class="section-label">EJERCICIO ${index + 1}</p><button class="btn ghost icon-btn" data-action="routine-remove-exercise" data-index="${index}" aria-label="Quitar el ejercicio ${index + 1}" ${single ? "disabled" : ""}>${icon("close")}</button></div>
    <div class="exercise-name"><label class="field">Ejercicio<input data-template="query" data-index="${index}" value="${escapeHtml(exercise.query)}" placeholder="Busca en el catálogo" autocomplete="off" /></label>${suggestions.length ? `<div class="exercise-suggestions" data-key="template-suggestions">${suggestions.map((item) => `<button type="button" data-action="routine-pick" data-index="${index}" data-slug="${item.slug}"><strong>${escapeHtml(item.name)}</strong><small>${escapeHtml(item.group)} · ${escapeHtml(item.equipment)}</small></button>`).join("")}</div>` : ""}</div>
    <p class="template-match ${entry || !exercise.query.trim() ? "" : "is-missing"}">${entry ? `${escapeHtml(entry.group)} · ${escapeHtml(entry.equipment)}` : exercise.query.trim() ? "Elige una opción de la lista del catálogo." : "Escribe al menos dos letras para buscar."}</p>
    <div class="template-numbers">
      <label class="field">Series<input data-template="sets" data-index="${index}" type="number" min="1" max="10" inputmode="numeric" value="${escapeHtml(exercise.sets)}" /></label>
      <label class="field">Reps<input data-template="reps" data-index="${index}" type="number" min="1" max="50" inputmode="numeric" value="${escapeHtml(exercise.reps)}" /></label>
      <label class="field">RIR<input data-template="rir" data-index="${index}" type="text" inputmode="decimal" value="${escapeHtml(exercise.rir)}" /></label>
    </div>
  </section>`;
}

async function saveRoutine() {
  const draft = state.routineDraft;
  const gym = activeGym();
  const exercises = draft.exercises.map((exercise) => ({ exerciseSlug: exercise.slug, sets: Number(exercise.sets), reps: Number(exercise.reps), rir: Number(String(exercise.rir).replace(",", ".")) }));
  if (!draft.name.trim()) return toast("Ponle nombre a la rutina.", "error");
  if (exercises.some((exercise) => !exercise.exerciseSlug)) return toast("Elige cada ejercicio de la lista del catálogo.", "error");
  if (exercises.some((exercise) => !Number.isInteger(exercise.sets) || exercise.sets < 1 || exercise.sets > 10 || !Number.isInteger(exercise.reps) || exercise.reps < 1 || exercise.reps > 50 || !Number.isFinite(exercise.rir) || exercise.rir < 0 || exercise.rir > 5)) {
    return toast("Revisa las series (1 a 10), las repeticiones (1 a 50) y el RIR (0 a 5).", "error");
  }
  try {
    const { routine } = await api(draft.id ? `/api/gyms/${gym.id}/routines/${draft.id}` : `/api/gyms/${gym.id}/routines`, { method: draft.id ? "PUT" : "POST", body: JSON.stringify({ name: draft.name, notes: draft.notes, exercises }) });
    state.routineDraft = null;
    state.gymRoutines = emptyRoutines();
    if (draft.id) toast("Rutina actualizada.");
    else {
      toast("Rutina guardada. Elige a quién asignarla.");
      openAssign(routine);
    }
    render();
  } catch (error) {
    toast(error.message, "error");
  }
}

async function deleteRoutine() {
  const gym = activeGym();
  const id = state.routineDeleteId;
  try {
    await api(`/api/gyms/${gym.id}/routines/${id}`, { method: "DELETE" });
    state.modal = null;
    state.routineDraft = null;
    state.gymRoutines = { ...state.gymRoutines, items: state.gymRoutines.items.filter((item) => item.id !== id) };
    toast("Rutina eliminada.");
    render();
  } catch (error) {
    toast(error.message, "error");
  }
}

// Assigning works on the paginated member list, searchable by name.
async function openAssign(routine) {
  const gym = activeGym();
  state.gymAssign = { routineId: routine.id, name: routine.name, query: "", items: [], nextOffset: 0, loading: true, original: new Set(), selected: new Set(), ready: false };
  state.modal = "gym-assign";
  render();
  try {
    const { userIds } = await api(`/api/gyms/${gym.id}/routines/${routine.id}/assignments`);
    if (state.gymAssign?.routineId !== routine.id) return;
    state.gymAssign.original = new Set(userIds);
    state.gymAssign.selected = new Set(userIds);
    state.gymAssign.ready = true;
  } catch (error) {
    toast(error.message, "error");
  }
  state.gymAssign.loading = false;
  loadAssignMembers();
}

async function loadAssignMembers(more = false) {
  const assign = state.gymAssign;
  const gym = activeGym();
  if (!assign || (assign.loading && more)) return;
  const query = assign.query.trim();
  const offset = more ? assign.nextOffset : 0;
  if (offset === null) return;
  assign.loading = true;
  if (!more) assign.items = [];
  render();
  try {
    const data = await api(`/api/gyms/${gym.id}/members?filter=all&limit=25&offset=${offset}&q=${encodeURIComponent(query)}`);
    if (state.gymAssign !== assign || assign.query.trim() !== query) return;
    assign.items = [...assign.items, ...data.members];
    assign.nextOffset = data.nextOffset;
  } catch (error) {
    toast(error.message, "error");
  }
  assign.loading = false;
  render();
}

let assignSearchTimer = 0;
function searchAssignMembers(value) {
  state.gymAssign.query = value;
  clearTimeout(assignSearchTimer);
  assignSearchTimer = setTimeout(() => loadAssignMembers(), 300);
}

async function saveAssignments() {
  const assign = state.gymAssign;
  const gym = activeGym();
  if (!assign.ready) return;
  const add = [...assign.selected].filter((id) => !assign.original.has(id));
  const remove = [...assign.original].filter((id) => !assign.selected.has(id));
  try {
    // The API takes up to 100 changes per call.
    for (let index = 0; index < Math.max(add.length, remove.length); index += 100) {
      await api(`/api/gyms/${gym.id}/routines/${assign.routineId}/assignments`, { method: "PUT", body: JSON.stringify({ add: add.slice(index, index + 100), remove: remove.slice(index, index + 100) }) });
    }
    const count = assign.selected.size;
    state.modal = null;
    state.gymAssign = null;
    state.gymRoutines = emptyRoutines();
    toast(count ? `${assign.name} quedó asignada a ${count} ${count === 1 ? "persona" : "personas"}.` : `${assign.name} ya no está asignada a nadie.`);
    render();
  } catch (error) {
    toast(error.message, "error");
  }
}

function renderAssignModal() {
  const assign = state.gymAssign;
  if (!assign) return "";
  const changed = assign.selected.size !== assign.original.size || [...assign.selected].some((id) => !assign.original.has(id));
  const rows = assign.items.map((member) => {
    const selected = assign.selected.has(member.userId);
    return `<button type="button" class="assign-row ${selected ? "active" : ""}" data-key="assign:${member.userId}" data-action="assign-toggle" data-user-id="${member.userId}" aria-pressed="${selected}"><span class="assign-check" aria-hidden="true">${selected ? icon("check") : ""}</span><span class="assign-text"><strong class="truncate">${escapeHtml(member.displayName)}</strong><small>${ROLE_LABELS[member.role]} · ${lastSessionText(member.lastWorkoutDate)}</small></span></button>`;
  }).join("");
  return `<div class="modal-backdrop" data-key="backdrop:gym-assign" data-exit data-dismiss><section class="modal gym-modal assign-modal" role="dialog" aria-modal="true" aria-label="Asignar rutina">
    <span class="sheet-grabber" aria-hidden="true"></span>
    ${sheetHead("ASIGNAR RUTINA", assign.name)}
    <div class="modal-body assign-body">
      <label class="field">Buscar por nombre<input data-assign="query" value="${escapeHtml(assign.query)}" placeholder="Ej. Mateo" autocomplete="off" /></label>
      <div class="assign-list">${rows || (assign.loading ? '<p class="muted list-status">Cargando…</p>' : `<p class="muted list-status">${assign.query.trim() ? "Nadie coincide con esa búsqueda." : "Aún no se ha unido nadie."}</p>`)}</div>
      ${assign.items.length && assign.nextOffset !== null ? `<button class="btn ghost full" data-action="assign-more" ${assign.loading ? "disabled" : ""}>${assign.loading ? "Cargando…" : "Cargar más"}</button>` : ""}
    </div>
    <footer class="modal-foot confirm-foot"><button class="btn secondary" data-action="close-modal">Cancelar</button><button class="btn" data-action="assign-save" ${!assign.ready || !changed ? "disabled" : ""}>${assign.selected.size ? `Asignar a ${assign.selected.size}` : "Guardar"}</button></footer>
  </section></div>`;
}

function renderRoutineDeleteModal() {
  const routine = state.gymRoutines.items.find((item) => item.id === state.routineDeleteId);
  return `<div class="modal-backdrop confirm-backdrop" data-key="backdrop:routine-delete" data-exit data-dismiss><section class="modal confirm-modal" role="alertdialog" aria-modal="true" aria-label="Eliminar rutina">
    <span class="sheet-grabber" aria-hidden="true"></span>
    <div class="modal-body"><span class="metric-icon danger">${icon("trash")}</span><h2>¿Eliminar esta rutina?</h2><p class="muted">${routine ? `${escapeHtml(routine.name)}. ` : ""}Desaparece de Entrenar para quienes la tienen asignada. Las sesiones que ya registraron no cambian.</p></div>
    <footer class="modal-foot confirm-foot"><button class="btn secondary" data-action="close-modal">Cancelar</button><button class="btn danger" data-action="routine-delete-confirm">Eliminar rutina</button></footer>
  </section></div>`;
}

function lastSessionText(date) {
  if (!date) return "Sin sesiones aún";
  const days = daysSince(date);
  return days <= 0 ? "Entrenó hoy" : days === 1 ? "Última sesión ayer" : `Última sesión hace ${days} días`;
}

function memberRow(member, gym) {
  const self = member.userId === state.user.id;
  const status = member.atRisk
    ? '<span class="pill risk">En riesgo</span>'
    : member.role !== "member" ? `<span class="pill quiet">${ROLE_LABELS[member.role]}</span>`
    : member.weekDays >= member.weekGoal ? '<span class="pill">Meta cumplida</span>' : "";
  const inner = `<div class="member-main"><strong>${escapeHtml(member.displayName)}${self ? " · tú" : ""}</strong><small>${lastSessionText(member.lastWorkoutDate)} · ${member.weekDays} de ${member.weekGoal} días esta semana</small><i class="week-meter" aria-hidden="true"><b data-style="width:${Math.min(100, (member.weekDays / member.weekGoal) * 100)}%"></b></i></div>${status}`;
  // The owner opens a person to change their role.
  return gym.role === "owner"
    ? `<button type="button" class="list-item member-row" data-key="member:${member.userId}" data-action="gym-member-role" data-user-id="${member.userId}" aria-label="${escapeHtml(member.displayName)}, ${ROLE_LABELS[member.role].toLowerCase()}. Cambiar rol">${inner}${icon("chevron-right")}</button>`
    : `<article class="list-item member-row" data-key="member:${member.userId}">${inner}</article>`;
}

// SETTA Coach with AI: questions about technique, progression and routines,
// answered with the member's own profile and recent sessions. The conversation
// lives only in this tab; the server keeps no copy of it.
const COACH_CONSENT_KEY = "setta-coach-consent";
const COACH_SUGGESTIONS = [
  "¿Cómo hago bien una sentadilla?",
  "¿Cuándo debería subir de peso en press de banca?",
  "Me estanqué en peso muerto, ¿qué cambio?",
  "¿Qué significa RIR 2 y cómo lo calculo?",
];

// Suggestions built from the member's own data: the exercise they train most,
// their last session and their week; the generic ones fill the gaps.
function coachSuggestions() {
  const out = [];
  const history = [...exerciseHistory().values()].sort((a, b) => b.sessions.length - a.sessions.length);
  const last = state.workouts[0];
  if (last) out.push(`Arma mi próxima sesión con pesos según mi «${last.name}» del ${formatDate(last.workoutDate)}`);
  if (state.workouts.length >= 4) out.push("¿Qué predice el machine learning de mi progreso y mi constancia?");
  if (history[0]) out.push(`¿Cuánto peso pongo hoy en ${history[0].name}?`);
  if (history[1]) out.push(`¿Me estoy estancando en ${history[1].name}?`);
  if (history[0]) out.push(`Calentamiento para ${history[0].name}`);
  if (state.workouts.length) out.push("Revisa mi constancia de las últimas 4 semanas");
  for (const text of COACH_SUGGESTIONS) if (out.length < 5) out.push(text);
  return out.slice(0, 6);
}

// Light markdown for the coach's answers: ### headings, lists, **bold**. Escaped first.
function coachMarkdown(text) {
  const lines = escapeHtml(text).split("\n");
  const html = [];
  let list = null;
  const close = () => { if (list) { html.push(`</${list}>`); list = null; } };
  const inline = (line) => line.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  for (const raw of lines) {
    const line = raw.trim();
    let m;
    if ((m = line.match(/^#{1,4}\s+(.*)$/))) { close(); html.push(`<h4>${inline(m[1])}</h4>`); }
    else if ((m = line.match(/^[-•*]\s+(.*)$/))) { if (list !== "ul") { close(); list = "ul"; html.push("<ul>"); } html.push(`<li>${inline(m[1])}</li>`); }
    else if ((m = line.match(/^\d+[.)]\s+(.*)$/))) { if (list !== "ol") { close(); list = "ol"; html.push("<ol>"); } html.push(`<li>${inline(m[1])}</li>`); }
    else if (!line) { close(); }
    else { close(); html.push(`<p>${inline(line)}</p>`); }
  }
  close();
  return html.join("");
}

function coachConsented() {
  try { return localStorage.getItem(COACH_CONSENT_KEY) === "1"; } catch { return false; }
}

function renderProfileCoach() {
  if (!state.coachEnabled) return "";
  return `<div class="profile-coach" data-key="profile-coach"><span class="bot-orb" data-state="idle" aria-hidden="true"></span><div><strong>Pregúntale al Coach</strong><small>${state.coachMode === "ai" ? "IA y machine learning con tus datos: pesos, técnica, progreso y constancia." : "Tu próxima sesión con pesos, estancamientos, técnica y constancia, calculados con machine learning sobre tus registros."}</small></div><button class="btn" data-action="bot-open" data-kind="coach">${icon("sparkles")}Abrir el Coach</button></div>`;
}

function coachText(text) {
  return escapeHtml(text).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/\n/g, "<br>");
}

// ---- The two bots: SETTA Coach (the member) and the Advisor (the owner of SETTA). They share one chat sheet:
// the answer streams in as the model writes it, and while it waits the sheet says which step is running (the
// server reports each one). Each bot opens with its own machine learning, in numbers, before any question.
const BOTS = {
  coach: {
    title: "SETTA Coach", fab: "Coach", url: "/api/coach/chat", placeholder: "Pregúntale al Coach…",
    stages: [["context", "Leo tu perfil, tus récords y tus últimas sesiones"], ["model", "Calculo tu riesgo y tu progreso con machine learning"], ["thinking", "Escribo tu respuesta"]],
  },
  advisor: {
    title: "Asesor de SETTA", fab: "Asesor", url: "/api/admin/advisor", placeholder: "Pregúntale al Asesor…",
    stages: [["context", "Leo el scorecard, los cobros y los costos"], ["model", "Comparo 3 modelos de machine learning de churn"], ["forecast", "Proyecto los próximos 12 meses"], ["thinking", "Escribo la recomendación"]],
  },
};

function freshChat() {
  return { messages: [], draft: "", sending: false, error: null, stage: null, abort: null };
}

function botChat(kind) {
  return kind === "advisor" ? state.admin.advisor : state.coach;
}

function botLive(chat) {
  if (!chat.sending) return "idle";
  const last = chat.messages.at(-1);
  return last?.role === "assistant" && last.content ? "writing" : "thinking";
}

function botRows(text) {
  const lines = String(text || "").split("\n").reduce((n, line) => n + Math.max(1, Math.ceil(line.length / 38)), 0);
  return Math.min(5, Math.max(1, lines));
}

function htmlText(html) {
  const template = document.createElement("template");
  template.innerHTML = html;
  return template.content.textContent.replace(/\s+/g, " ").trim();
}

function renderBotFab() {
  if (state.modal && state.modal !== "tutorial") return "";
  const kind = isAdmin() ? "advisor" : state.coachEnabled && ["dashboard", "progress", "history"].includes(state.tab) ? "coach" : null;
  if (!kind) return "";
  const busy = botChat(kind).sending;
  return `<button class="bot-fab" data-key="bot-fab:${kind}" data-exit data-action="bot-open" data-kind="${kind}" aria-label="Abrir ${BOTS[kind].title}"><span class="bot-orb" data-state="${busy ? "thinking" : "idle"}" aria-hidden="true"></span><span>${BOTS[kind].fab}</span></button>`;
}

function renderBotModal(kind) {
  const chat = botChat(kind);
  const ai = state.coachMode === "ai";
  const consent = kind !== "coach" || !ai || coachConsented();
  const live = botLive(chat);
  const status = live === "thinking" ? "Pensando…" : live === "writing" ? "Escribiendo…" : ai ? "IA generativa + machine learning" : "Con tus datos · sin salir de la app";
  const last = chat.messages.at(-1);
  const settled = !chat.sending && last?.role === "assistant" && !last.streaming && last.shown === undefined;
  const body = consent
    ? `<div class="bot-log" aria-live="polite">${chat.messages.length ? "" : renderBotEmpty(kind)}${chat.messages.map((m, i) => renderBotMessage(kind, m, i)).join("")}${live === "thinking" ? renderBotSteps(kind, chat.stage) : ""}${settled ? renderBotFollowups(kind) : ""}</div>${chat.error ? `<div class="notice warning bot-error" data-key="bot-error" role="alert">${escapeHtml(chat.error)}</div>` : ""}`
    : `<div class="bot-consent" data-key="coach-consent"><span class="bot-orb is-big" data-state="idle" aria-hidden="true"></span><h3>Antes de empezar</h3><p>Para responderte, el Coach envía tu pregunta, tu perfil (edad, peso, objetivo, experiencia y limitaciones que declaraste), un resumen de tus últimas 8 sesiones, tus récords, tu constancia, lo que predice el machine learning con tus datos, la rutina de tu entrenador y las molestias del último mes a Anthropic, el proveedor de la IA.</p><p>SETTA no guarda la conversación. El Coach no reemplaza a un médico ni a tu entrenador.</p></div>`;
  const sendButton = chat.sending && ai
    ? `<button type="button" class="bot-send is-stop" data-action="bot-stop" data-kind="${kind}" aria-label="Detener la respuesta">${icon("stop")}</button>`
    : `<button type="submit" class="bot-send" aria-label="Enviar" ${chat.draft.trim() && !chat.sending ? "" : "disabled"}>${icon("arrow-up")}</button>`;
  const foot = consent
    ? `<form id="bot-form" class="bot-composer" data-kind="${kind}" novalidate><textarea data-bot-draft="${kind}" rows="${botRows(chat.draft)}" maxlength="1500" placeholder="${BOTS[kind].placeholder}" aria-label="Tu pregunta" enterkeyhint="send">${escapeHtml(chat.draft)}</textarea>${sendButton}</form>`
    : `<footer class="modal-foot confirm-foot"><button type="button" class="btn secondary" data-action="close-modal">Ahora no</button><button type="button" class="btn" data-action="coach-consent">Entendido</button></footer>`;
  return `<div class="modal-backdrop" data-key="backdrop:${kind}" data-exit data-dismiss><section class="modal bot-modal coach-modal" role="dialog" aria-modal="true" aria-label="${BOTS[kind].title}">
    <span class="sheet-grabber" aria-hidden="true"></span>
    <header class="bot-head"><span class="bot-orb" data-state="${live}" aria-hidden="true"></span><div class="bot-title"><h2>${BOTS[kind].title}</h2><small class="bot-status" data-key="status:${live}">${status}</small></div>${chat.messages.length && !chat.sending ? `<button type="button" class="icon-button" data-action="bot-reset" data-kind="${kind}" aria-label="Nueva conversación">${icon("refresh")}</button>` : ""}<button type="button" class="icon-button" data-action="close-modal" aria-label="Cerrar">${icon("close")}</button></header>
    <div class="modal-body bot-body">${body}</div>
    ${foot}
  </section></div>`;
}

function renderBotMessage(kind, m, i) {
  if (m.role === "user") return `<div class="bot-msg is-user" data-key="bot:${kind}:${i}"><p>${coachText(m.content)}</p></div>`;
  const revealing = m.shown !== undefined;
  const html = m.html ?? coachMarkdown(revealing ? m.content.slice(0, m.shown) : m.content);
  const done = !m.streaming && !revealing;
  return `<div class="bot-msg is-assistant${m.streaming || revealing ? " is-streaming" : ""}" data-key="bot:${kind}:${i}"><span class="bot-orb is-small" data-state="${m.streaming ? "writing" : "idle"}" aria-hidden="true"></span><div class="bot-bubble"><div class="coach-md">${html}</div>${done ? `<div class="bot-tools" data-key="tools:${kind}:${i}"><button type="button" class="bot-tool" data-action="bot-copy" data-kind="${kind}" data-index="${i}">${icon("copy")}Copiar</button>${m.note ? `<small>${escapeHtml(m.note)}</small>` : ""}</div>` : ""}</div></div>`;
}

// What the server is doing while the answer has not started: each step it reported, done or running.
function renderBotSteps(kind, stage) {
  if (state.coachMode !== "ai") return `<div class="bot-msg is-assistant is-working" data-key="bot-working"><span class="bot-orb is-small" data-state="thinking" aria-hidden="true"></span><div class="bot-bubble"><p class="coach-dots"><i></i><i></i><i></i><span class="sr-only">Calculando</span></p></div></div>`;
  const order = BOTS[kind].stages;
  const now = Math.max(0, order.findIndex(([id]) => id === stage));
  return `<div class="bot-msg is-assistant is-working" data-key="bot-working"><span class="bot-orb is-small" data-state="thinking" aria-hidden="true"></span><ol class="bot-steps">${order.map(([id, label], i) => `<li class="${i < now ? "is-done" : i === now ? "is-now" : ""}" data-key="step:${id}:${i < now ? "done" : i === now ? "now" : "wait"}"><span class="bot-step-dot">${i < now ? icon("check") : ""}</span>${label}</li>`).join("")}</ol></div>`;
}

function botQuestions(kind) {
  return kind === "advisor" ? DECISION_QUESTIONS.map(([id, text]) => ({ id, text })) : coachSuggestions().map((text) => ({ id: null, text }));
}

function renderBotChips(kind, list) {
  return list.map((q, i) => `<button type="button" class="chip bot-chip" data-key="chip:${kind}:${escapeHtml(q.text)}" data-style="--i:${i}" data-action="bot-suggest" data-kind="${kind}" data-text="${escapeHtml(q.text)}"${q.id ? ` data-view="${q.id}"` : ""}>${escapeHtml(q.text)}</button>`).join("");
}

function renderBotFollowups(kind) {
  const asked = new Set(botChat(kind).messages.filter((m) => m.role === "user").map((m) => m.content));
  const next = botQuestions(kind).filter((q) => !asked.has(q.text)).slice(0, 3);
  return next.length ? `<div class="bot-follow" data-key="follow:${kind}:${asked.size}"><small>Sigue con</small><div class="bot-chips">${renderBotChips(kind, next)}</div></div>` : "";
}

function renderBotEmpty(kind) {
  const first = escapeHtml(state.user.displayName.split(/\s+/)[0]);
  const ai = state.coachMode === "ai";
  const hello = kind === "coach"
    ? (state.workouts.length ? `Ya leí tus sesiones, tus récords y lo que predice el machine learning con tus datos. Pregúntame lo que le preguntarías a tu entrenador.` : "Cuando registres sesiones te daré pesos y ajustes con tus números. Mientras tanto, pregúntame lo que quieras.")
    : `Leo el Balanced Scorecard, el churn y los modelos de machine learning de SETTA, y te digo qué decidir esta semana${ai ? "" : ", con reglas que puedes comprobar"}.`;
  return `<div class="bot-empty" data-key="bot-empty:${kind}">
    <div class="bot-hero"><span class="bot-orb is-big" data-state="idle" aria-hidden="true"></span><h3>Hola, ${first}.</h3><p>${hello}</p></div>
    ${kind === "coach" ? renderCoachInsights() : renderAdvisorSignals()}
    <div class="bot-chips is-start">${renderBotChips(kind, botQuestions(kind).slice(0, kind === "coach" ? 5 : 6))}</div>
  </div>`;
}

// The member's own machine learning, before any question: drop-off risk, the trend of the main exercises and
// the habit. Each block asks the Coach about itself.
function renderCoachInsights() {
  const ins = state.coach.insights;
  if (!ins) return `<div class="bot-insights is-loading" data-key="ins-loading" aria-label="Calculando tus modelos"><span></span><span></span></div>`;
  if (ins.failed) return "";
  const blocks = [];
  const r = ins.risk;
  if (r) {
    const scale = Math.max(0.15, (r.baseRate || 0.05) * 3);
    const fill = r.trained ? Math.min(1, (r.probability || 0) / scale) : 1;
    const level = r.trained ? r.level : "alto";
    blocks.push(`<button type="button" class="ins-card ins-risk is-${level}" data-key="ins-risk" data-action="bot-suggest" data-kind="coach" data-text="¿Por qué mi riesgo de dejar de entrenar es ese y qué hago para bajarlo?">
      <small>RIESGO DE DEJAR DE ENTRENAR</small>
      <strong>${r.trained ? escapeHtml(r.shown) : "Alto"}</strong>
      <span class="ins-meter" aria-hidden="true"><i data-style="--fill:${fill.toFixed(3)}"></i><b data-style="--at:${Math.min(1, (r.baseRate || 0) / scale).toFixed(3)}"></b></span>
      <em>${r.trained ? `Riesgo ${level} · promedio de los socios ${escapeHtml(r.base)}` : "Sin sesiones el mes pasado"}</em>
      ${r.reasons?.length ? `<p>${r.risky ? "Lo sube" : "Te protege"}: ${escapeHtml(r.reasons.slice(0, 2).join("; "))}.</p>` : ""}
      <small class="ins-model">${escapeHtml(r.kind || "Modelo")} · el mejor de 3 modelos${r.auc ? ` · AUC ${decimalsLocal(r.auc, 2)}` : ""}</small>
    </button>`);
  }
  for (const p of ins.progress || []) {
    const up = p.perWeek >= 0;
    blocks.push(`<button type="button" class="ins-card ins-trend" data-key="ins-trend:${escapeHtml(p.name)}" data-action="bot-suggest" data-kind="coach" data-text="${escapeHtml(`¿Cómo voy en ${p.name} y qué peso pongo hoy?`)}">
      <small>${escapeHtml(p.name.toUpperCase())} · 1RM ESTIMADO</small>
      <strong class="${up ? "is-up" : "is-down"}">${up ? "+" : "−"}${formatWeight(Math.abs(p.perWeek), weightUnit(), 1)}<span>/sem</span></strong>
      ${trendSpark(p)}
      <em>En 4 semanas ≈ ${formatWeight(Math.max(0, p.in4), weightUnit(), 1)}</em>
      <small class="ins-model">${escapeHtml(p.modelName)}${p.mae !== null ? ` · error ${formatWeight(p.mae, weightUnit(), 1)}` : ""} · mejor de ${p.compared.length}</small>
    </button>`);
  }
  const c = ins.consistency;
  if (c && c.lastDate) {
    const goal = c.goal ? c.goal * 4 : null;
    blocks.push(`<button type="button" class="ins-card ins-habit" data-key="ins-habit" data-action="bot-suggest" data-kind="coach" data-text="Revisa mi constancia de las últimas 4 semanas">
      <small>CONSTANCIA · 28 DÍAS</small>
      <strong>${c.sessions28}<span>${goal ? ` de ${goal}` : " sesiones"}</span></strong>
      ${goal ? `<span class="ins-meter is-habit" aria-hidden="true"><i data-style="--fill:${Math.min(1, c.sessions28 / goal).toFixed(3)}"></i></span>` : ""}
      <em>${c.since === 0 ? "Entrenaste hoy" : `Última sesión hace ${c.since} ${c.since === 1 ? "día" : "días"}`}</em>
    </button>`);
  }
  if (!blocks.length) return "";
  return `<div class="bot-insights" data-key="ins-ready"><p class="bot-insights-label">${icon("sparkles")}Lo que dicen tus modelos</p><div class="ins-grid">${blocks.join("")}</div></div>`;
}

// The estimated 1RM of the last sessions (what happened) and where the winning curve takes it in 4 weeks (dashed).
function trendSpark(p) {
  const pts = p.points;
  if (!pts || pts.length < 2) return "";
  const t0 = Date.parse(pts[0].date);
  const xs = pts.map((x) => (Date.parse(x.date) - t0) / 86400000);
  const lastX = xs.at(-1);
  const endX = lastX + 28;
  const ys = [...pts.map((x) => x.e1rm), p.in4];
  const top = Math.max(...ys);
  const bottom = Math.min(...ys);
  const span = top - bottom || 1;
  const X = (d) => ((d / endX) * 100).toFixed(2);
  const Y = (v) => (88 - ((v - bottom) / span) * 76).toFixed(2);
  const real = pts.map((x, i) => `${X(xs[i])},${Y(x.e1rm)}`).join(" ");
  return `<svg class="ins-spark" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polyline class="s-real" points="${real}" /><polyline class="s-1" points="${X(lastX)},${Y(pts.at(-1).e1rm)} ${X(endX)},${Y(p.in4)}" /></svg>`;
}

// What the Advisor sees before any question, from the same data as the Resumen and the Proyección.
function renderAdvisorSignals() {
  const overview = state.admin.overview.data;
  const churn = state.admin.churn.data;
  if (!overview) return `<div class="bot-insights is-loading" data-key="ins-loading"><span></span><span></span></div>`;
  const below = overview.kpis.filter((k) => k.met === false);
  const blocks = [`<button type="button" class="ins-card ins-kpi${below.length ? " is-medio" : " is-bajo"}" data-key="sig-kpi" data-action="bot-suggest" data-kind="advisor" data-view="first" data-text="¿Qué decido primero?">
    <small>BALANCED SCORECARD</small><strong>${overview.kpis.length - below.length}<span> de ${overview.kpis.length} en meta</span></strong>
    <em>${below.length ? `Bajo meta: ${escapeHtml(below.slice(0, 3).map((k) => k.name).join(", "))}${below.length > 3 ? "…" : ""}` : "Todo lo medido está en meta"}</em></button>`];
  if (churn?.gyms) {
    const risky = churn.gyms.filter((g) => g.risk !== "bajo");
    const high = churn.gyms.filter((g) => g.risk === "alto");
    blocks.push(`<button type="button" class="ins-card ins-churn is-${high.length ? "alto" : risky.length ? "medio" : "bajo"}" data-key="sig-churn" data-action="bot-suggest" data-kind="advisor" data-view="churn" data-text="¿Qué gimnasio se nos puede ir?">
      <small>GIMNASIOS EN RIESGO</small><strong>${risky.length}<span> de ${churn.gyms.length}</span></strong>
      <em>${risky.length ? escapeHtml(risky.slice(0, 2).map((g) => `${g.name} (${g.risk})`).join(", ")) : "Ninguno cumple los criterios"}</em>
      <small class="ins-model">${money(risky.length * 300)} de MRR en juego</small></button>`);
  }
  if (churn?.model && churn.members) {
    blocks.push(`<button type="button" class="ins-card ins-model-card" data-key="sig-model" data-action="bot-suggest" data-kind="advisor" data-text="Explícame el modelo de machine learning: cuál ganó, qué tan confiable es y qué variables pesan más">
      <small>SOCIOS QUE DEJARÍAN DE ENTRENAR</small><strong>${Math.round(churn.members.expectedLeaving)}<span> de ${formatNumber(churn.members.active)}</span></strong>
      <em>${percent(churn.members.predictedRate)} este mes, según el modelo</em>
      <small class="ins-model">${escapeHtml(churn.model.kind)} · ganó entre 3${churn.evaluation?.auc ? ` · AUC ${decimalsLocal(churn.evaluation.auc, 2)}` : ""}</small></button>`);
  }
  return `<div class="bot-insights" data-key="ins-ready"><p class="bot-insights-label">${icon("sparkles")}Señales de hoy</p><div class="ins-grid">${blocks.join("")}</div></div>`;
}

async function loadCoachInsights(force = false) {
  const chat = state.coach;
  if (chat.insightsLoading || (!force && chat.insights && Date.now() - (chat.insightsAt || 0) < 300000)) return;
  chat.insightsLoading = true;
  try {
    chat.insights = await api("/api/coach/insights");
    chat.insightsAt = Date.now();
  } catch {
    chat.insights = chat.insights || { failed: true };
  }
  chat.insightsLoading = false;
  if (state.modal === "coach") render();
}

function openBot(kind) {
  const chat = botChat(kind);
  chat.error = null;
  state.modal = kind;
  if (kind === "coach") loadCoachInsights();
  if (kind === "advisor") { adminData("overview", "/api/admin/overview"); adminData("churn", "/api/admin/churn"); }
  render();
  scrollBot();
}

// The answer of the server, one JSON per line while the model writes; a JSON answer (the rules) comes whole.
async function streamBot(kind, messages, onEvent, signal) {
  const response = await fetch(BOTS[kind].url, {
    method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages, stream: true }), signal,
  });
  if (!(response.headers.get("Content-Type") || "").includes("ndjson")) {
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw Object.assign(new Error(data.error || "No se pudo completar la solicitud."), { data, status: response.status });
    onEvent({ whole: data.reply ?? "" });
    return;
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let cut;
    while ((cut = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, cut).trim();
      buffer = buffer.slice(cut + 1);
      if (line) onEvent(JSON.parse(line));
    }
  }
  if (buffer.trim()) onEvent(JSON.parse(buffer));
}

let botFrame = 0;
function scheduleBotRender() {
  if (botFrame) return;
  botFrame = requestAnimationFrame(() => {
    botFrame = 0;
    const log = document.querySelector(".bot-log");
    const near = !log || log.scrollHeight - log.scrollTop - log.clientHeight < 160;
    render();
    if (near) scrollBot();
  });
}

function scrollBot(smooth = false) {
  const log = document.querySelector(".bot-log");
  if (log) log.scrollTo({ top: log.scrollHeight, behavior: smooth && !reduceMotion.matches ? "smooth" : "auto" });
}

async function sendBot(kind, text, view = null) {
  const chat = botChat(kind);
  const question = String(text ?? chat.draft).trim();
  if (!question || chat.sending) return;
  chat.messages.push({ role: "user", content: question });
  chat.draft = "";
  chat.error = null;
  if (kind === "advisor" && state.coachMode !== "ai") {
    advisorRules(question, view);
    return;
  }
  chat.sending = true;
  chat.stage = null;
  const answer = { role: "assistant", content: "", streaming: true };
  const controller = new AbortController();
  chat.abort = controller;
  render();
  scrollBot(true);
  const history = chat.messages.slice(-12).map((m) => ({ role: m.role, content: m.content || (m.html ? htmlText(m.html) : "") })).filter((m) => m.content);
  let whole = false;
  let failed = null;
  try {
    await streamBot(kind, history, (event) => {
      if (event.error) throw new Error(event.error);
      if (event.stage) chat.stage = event.stage;
      if (event.t !== undefined || event.whole !== undefined || event.replace !== undefined) {
        if (!chat.messages.includes(answer)) chat.messages.push(answer);
        if (event.whole !== undefined) { answer.content = event.whole; whole = true; }
        else if (event.replace !== undefined) answer.content = event.replace;
        else answer.content += event.t;
      }
      scheduleBotRender();
    }, controller.signal);
    if (!answer.content) throw new Error("No llegó la respuesta. Prueba de nuevo.");
  } catch (error) {
    if (error.name === "AbortError") {
      if (answer.content) answer.note = "Detuviste la respuesta.";
    } else {
      failed = error;
    }
  }
  answer.streaming = false;
  chat.sending = false;
  chat.stage = null;
  chat.abort = null;
  if (failed && kind === "advisor") {
    // Without AI (no key, limit or error) the rules still answer, with the same figures.
    if (chat.messages.includes(answer)) chat.messages.splice(chat.messages.indexOf(answer), 1);
    chat.messages.pop();
    advisorRules(question, view, `La IA no respondió (${failed.message}); te contesto con las reglas.`);
    return;
  }
  if (failed) {
    if (!answer.content) {
      if (chat.messages.includes(answer)) chat.messages.splice(chat.messages.indexOf(answer), 1);
      chat.messages.pop();
      chat.draft = question;
    }
    chat.error = failed.message;
  }
  if (!answer.content && chat.messages.includes(answer)) chat.messages.splice(chat.messages.indexOf(answer), 1);
  if (whole) revealBot(kind, answer);
  else { render(); scrollBot(); }
}

// The Advisor without AI: the rules of decisionAnswer() over the scorecard and the churn model.
function advisorRules(question, view, error = null) {
  const chat = state.admin.advisor;
  if (!chat.messages.length || chat.messages.at(-1).content !== question) chat.messages.push({ role: "user", content: question });
  const overview = state.admin.overview.data;
  const churn = state.admin.churn.data;
  chat.messages.push({ role: "assistant", content: "", html: overview ? decisionAnswer(overview, view || advisorRoute(question), churn) : "<p>Cargando los datos…</p>" });
  chat.error = error;
  render();
  scrollBot(true);
}

// A whole answer (the free rules engine) appears as if it were being written, a few words at a time.
function revealBot(kind, message) {
  if (reduceMotion.matches) { render(); scrollBot(); return; }
  message.shown = 0;
  const step = Math.max(3, Math.ceil(message.content.length / 110));
  const tick = () => {
    if (state.modal !== kind || !botChat(kind).messages.includes(message)) { delete message.shown; render(); return; }
    message.shown = Math.min(message.content.length, message.shown + step);
    if (message.shown >= message.content.length) delete message.shown;
    scheduleBotRender();
    if (message.shown !== undefined) setTimeout(tick, 16);
  };
  tick();
}

function copyBot(kind, index) {
  const m = botChat(kind).messages[index];
  if (!m) return;
  const text = m.html ? htmlText(m.html) : m.content.replace(/\*\*(.+?)\*\*/g, "$1").replace(/^#{1,4}\s+/gm, "");
  navigator.clipboard?.writeText(text).then(() => toast("Respuesta copiada"), () => toast("No se pudo copiar", "error"));
}

function resetBot(kind) {
  const chat = botChat(kind);
  chat.abort?.abort();
  Object.assign(chat, freshChat());
  render();
}

function renderProfileGyms() {
  const rows = state.gyms.map((gym) => `<div class="profile-gym" data-key="profile-gym:${gym.id}"><span class="gym-swatch" data-style="--swatch:${escapeHtml(gym.brandColor)}" aria-hidden="true"></span><div><strong class="truncate">${escapeHtml(gym.name)}</strong><small>${ROLE_LABELS[gym.role]}</small></div><button class="btn ghost" data-action="gym-leave" data-gym-id="${gym.id}">Salir</button></div>`).join("");
  return `<div class="profile-gyms"><small>GIMNASIO</small>${rows || '<p class="muted">Aún no perteneces a un gimnasio.</p>'}<div class="profile-gym-actions"><button class="btn secondary" data-action="gym-join-open">Unirme con un código</button><button class="btn ghost" data-action="gym-create-open">Crear un gimnasio</button></div></div>`;
}

function sheetHead(label, title, closeAction = "close-modal") {
  return `<header class="modal-head sheet-head"><div><p class="section-label">${escapeHtml(label)}</p><h2>${escapeHtml(title)}</h2></div><button type="button" class="icon-button" data-action="${closeAction}" aria-label="Cerrar">${icon("close")}</button></header>`;
}

function renderGymJoinModal() {
  const preview = state.gymInvite.code ? state.gymInvite.preview : null;
  const name = preview ? `<strong>${escapeHtml(preview.name)}</strong>` : "tu gimnasio";
  return `<div class="modal-backdrop" data-key="backdrop:gym-join" data-exit><section class="modal gym-modal" role="dialog" aria-modal="true" aria-label="Unirte a un gimnasio">
    <span class="sheet-grabber" aria-hidden="true"></span>
    ${sheetHead("TU GIMNASIO", preview ? `Unirte a ${preview.name}` : "Unirte a un gimnasio", "gym-join-dismiss")}
    <form id="gym-join-form" class="sheet-form" novalidate>
      <div class="modal-body form-grid">
        ${preview ? `<div class="gym-preview"><span class="gym-swatch" data-style="--swatch:${escapeHtml(preview.brandColor)}" aria-hidden="true"></span><strong>${escapeHtml(preview.name)}</strong></div>` : `<label class="field">Código de invitación<input data-gym-field="code" value="${escapeHtml(state.gymForm.code)}" placeholder="Ej. QB9D 4QEG" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="12" /><small>Lo tienen la recepción o tu entrenador.</small></label>${state.gymInvite.error ? `<div class="notice warning">${escapeHtml(state.gymInvite.error)}</div>` : ""}`}
        <div class="notice">Al unirte, el dueño y los entrenadores de ${name} verán tu nombre, los días que entrenas, tu avance contra tu meta semanal y tus récords. No verán tus notas ni tus molestias. Puedes salir cuando quieras desde tu perfil.</div>
      </div>
      <footer class="modal-foot confirm-foot"><button type="button" class="btn secondary" data-action="gym-join-dismiss">Ahora no</button><button class="btn" type="submit">Unirme</button></footer>
    </form>
  </section></div>`;
}

function renderGymCreateModal() {
  return `<div class="modal-backdrop" data-key="backdrop:gym-create" data-exit data-dismiss><section class="modal gym-modal" role="dialog" aria-modal="true" aria-label="Crear un gimnasio">
    <span class="sheet-grabber" aria-hidden="true"></span>
    ${sheetHead("SETTA PARA GIMNASIOS", "Crear un gimnasio")}
    <form id="gym-create-form" class="sheet-form" novalidate>
      <div class="modal-body form-grid">
        <label class="field">Nombre del gimnasio<input data-gym-field="name" value="${escapeHtml(state.gymForm.name)}" placeholder="Ej. Fuerza Quito" maxlength="60" autocomplete="organization" /></label>
        <div class="notice">Quedarás como dueño. Después invitas a tus socios con un QR y nombras a tus entrenadores.</div>
      </div>
      <footer class="modal-foot confirm-foot"><button type="button" class="btn secondary" data-action="profile">Cancelar</button><button class="btn" type="submit">Crear gimnasio</button></footer>
    </form>
  </section></div>`;
}

function renderGymRoleModal() {
  const member = state.gymMembers.items.find((item) => item.userId === state.gymMemberId);
  if (!member) return "";
  return `<div class="modal-backdrop" data-key="backdrop:gym-role" data-exit data-dismiss><section class="modal gym-modal" role="dialog" aria-modal="true" aria-label="Cambiar rol">
    <span class="sheet-grabber" aria-hidden="true"></span>
    ${sheetHead(`ROL EN ${activeGym().name.toUpperCase()}`, member.displayName)}
    <div class="modal-body role-choices"><p class="muted">${lastSessionText(member.lastWorkoutDate)} · en el gimnasio desde ${formatDate(String(member.joinedAt).slice(0, 10))}.</p>${ROLE_CHOICES.map(([value, text]) => `<button type="button" class="profile-choice ${state.gymRoleDraft === value ? "active" : ""}" data-action="gym-role-pick" data-role="${value}" aria-pressed="${state.gymRoleDraft === value}">${ROLE_LABELS[value]}<small>${text}</small></button>`).join("")}</div>
    <footer class="modal-foot confirm-foot"><button class="btn secondary" data-action="close-modal">Cancelar</button><button class="btn" data-action="gym-role-save" ${state.gymRoleDraft === member.role ? "disabled" : ""}>Guardar rol</button></footer>
  </section></div>`;
}

function renderGymConfirmModal() {
  const leaving = state.modal === "gym-leave";
  const gym = leaving ? state.gyms.find((item) => item.id === state.gymLeaveId) : activeGym();
  if (!gym) return "";
  const title = leaving ? `¿Salir de ${gym.name}?` : "¿Generar un código nuevo?";
  const text = leaving
    ? "El gimnasio dejará de ver tus sesiones y sus rutinas. Tus entrenamientos siguen siendo tuyos. Puedes volver con un código."
    : "El QR y el enlace actuales dejarán de servir. Quien ya se unió sigue dentro.";
  return `<div class="modal-backdrop confirm-backdrop" data-key="backdrop:${state.modal}" data-exit data-dismiss><section class="modal confirm-modal" role="alertdialog" aria-modal="true" aria-label="${escapeHtml(title)}">
    <span class="sheet-grabber" aria-hidden="true"></span>
    <div class="modal-body"><span class="metric-icon ${leaving ? "danger" : ""}">${icon(leaving ? "arrow-left" : "refresh")}</span><h2>${escapeHtml(title)}</h2><p class="muted">${text}</p></div>
    <footer class="modal-foot confirm-foot"><button class="btn secondary" data-action="${leaving ? "profile" : "close-modal"}">Cancelar</button><button class="btn ${leaving ? "danger" : ""}" data-action="${leaving ? "gym-leave-confirm" : "gym-rotate-confirm"}">${leaving ? "Salir del gimnasio" : "Generar código"}</button></footer>
  </section></div>`;
}

function renderModal() {
  if (state.modal === "gym-join") return renderGymJoinModal();
  if (state.modal === "gym-assign") return renderAssignModal();
  if (state.modal === "routine-delete") return renderRoutineDeleteModal();
  if (state.modal === "gym-create") return renderGymCreateModal();
  if (state.modal === "gym-member") return renderGymRoleModal();
  if (state.modal === "gym-leave" || state.modal === "gym-rotate") return renderGymConfirmModal();
  if (state.modal === "calendar") return renderCalendarModal();
  if (state.modal === "calendar-day") return renderDayModal();
  if (state.modal === "profile") return renderProfileModal();
  if (state.modal === "coach" || state.modal === "advisor") return renderBotModal(state.modal);
  if (state.modal === "confirm-delete") return renderDeleteModal();
  if (state.modal === "tutorial") return renderTutorial();
  return "";
}

function renderDeleteModal() {
  const workout = state.workouts.find((item) => String(item.id) === String(state.pendingDeleteId));
  return `<div class="modal-backdrop confirm-backdrop" data-key="backdrop:confirm" data-exit data-dismiss><section class="modal confirm-modal" role="alertdialog" aria-modal="true" aria-label="Eliminar sesión">
    <span class="sheet-grabber" aria-hidden="true"></span>
    <div class="modal-body"><span class="metric-icon danger">${icon("trash")}</span><h2>¿Eliminar esta sesión?</h2><p class="muted">${workout ? `${escapeHtml(workout.name)} · ${formatDate(workout.workoutDate)}. ` : ""}Se borrará completa y esta acción no se puede deshacer.</p></div>
    <footer class="modal-foot confirm-foot"><button class="btn secondary" data-action="close-modal">Cancelar</button><button class="btn danger" data-action="confirm-delete">Eliminar sesión</button></footer></section></div>`;
}

function renderProfileModal() {
  const p = state.profileDraft;
  if (state.profile && !state.profileEditing) {
    const profile = state.profile;
    const goal = { strength:"Ganar fuerza", hypertrophy:"Ganar músculo", recomposition:"Recomposición", general:"Salud y constancia" }[profile.primaryGoal];
    return `<div class="modal-backdrop profile-backdrop" data-key="backdrop:profile" data-exit data-dismiss><section class="modal profile-modal" role="dialog" aria-modal="true" aria-label="Tu punto de partida"><span class="sheet-grabber" aria-hidden="true"></span><header class="modal-head" data-key="profile-head:summary"><button class="icon-button profile-close" data-action="close-modal" aria-label="Cerrar perfil">${icon("close")}</button><p class="section-label">SETTA COACH</p><h2>Tu punto de partida</h2><p class="muted">Así adapta SETTA las recomendaciones a tus sesiones.</p></header><div class="modal-body sheet-swap" data-key="profile-summary"><div class="profile-summary"><div><small>DATOS</small><strong>${profile.age} años · ${formatWeight(profile.weightKg, weightUnit(), 1)} · ${profile.heightCm} cm</strong></div><div><small>EXPERIENCIA</small><strong>${profile.hasTrainedBefore ? `${formatNumber(profile.trainingMonths / 12)} años entrenando` : "Estoy empezando"} · RIR ${profile.rirFamiliarity === "new" ? "nuevo" : profile.rirFamiliarity === "basic" ? "básico" : "habitual"}</strong></div><div><small>PLAN</small><strong>${goal} · ${profile.daysPerWeek} días por semana · pesos en ${weightUnit() === "lb" ? "libras" : "kilos"}</strong></div><div><small>RECUPERACIÓN</small><strong>${formatNumber(profile.sleepHours)} h de sueño · ${profile.hasLimitations ? "Con indicaciones" : "Sin limitaciones"}</strong></div></div>${renderProfileCoach()}${renderProfileGyms()}</div><footer class="modal-foot profile-foot" data-key="profile-foot:summary"><button class="btn ghost" data-action="show-tutorial">Ver tutorial</button><button class="btn secondary" data-action="logout">Cerrar sesión</button><button class="btn" data-action="edit-profile">Editar perfil</button></footer></section></div>`;
  }
  const step = state.profileStep;
  const titles = ["Datos físicos", "Experiencia y RIR", "Tu plan", "Recuperación"];
  const field = (label, key, type, attrs = "") => `<label class="field">${label}<input data-profile="${key}" type="${type}" ${attrs} value="${escapeHtml(p[key])}" /></label>`;
  const select = (label, key, options) => `<label class="field">${label}<select data-profile="${key}">${options.map(([value, text]) => `<option value="${value}" ${p[key] === value ? "selected" : ""}>${text}</option>`).join("")}</select></label>`;
  const content = [
    `<p class="muted">Los datos con los que empezamos a leer tu progreso.</p><div class="field"><span>Unidad de peso</span><div class="segmented unit-switch">${[["kg", "Kilos"], ["lb", "Libras"]].map(([value, text]) => `<button type="button" class="${p.weightUnit === value ? "active" : ""}" data-action="profile-unit" data-unit="${value}" aria-pressed="${p.weightUnit === value}">${text}</button>`).join("")}</div><small>Para tu peso, tus series y tus récords. Puedes cambiarla cuando quieras.</small></div><div class="grid two">${field("Edad", "age", "number", 'min="13" max="90" inputmode="numeric"')}${field(`Peso (${p.weightUnit})`, "weight", "text", `inputmode="decimal" placeholder="${p.weightUnit === "lb" ? "160" : "72,5"}"`)}${field("Altura (cm)", "heightCm", "number", 'min="100" max="250" inputmode="numeric"')}</div>`,
    `<p class="muted">Tu experiencia cambia cómo SETTA explica las métricas.</p><div class="profile-choices"><button type="button" class="profile-choice ${!p.hasTrainedBefore ? "active" : ""}" data-action="profile-experience" data-value="new" aria-pressed="${!p.hasTrainedBefore}">Estoy empezando<small>Primera etapa o poca experiencia</small></button><button type="button" class="profile-choice ${p.hasTrainedBefore ? "active" : ""}" data-action="profile-experience" data-value="trained" aria-pressed="${p.hasTrainedBefore}">Ya he entrenado<small>Aunque haya tenido pausas</small></button></div>${p.hasTrainedBefore ? field("Años entrenando (aprox.)", "trainingYears", "text", 'inputmode="decimal" placeholder="2,5"') : ""}${select("Familiaridad con RIR", "rirFamiliarity", [["new","Es nuevo para mí"],["basic","Lo entiendo un poco"],["confident","Lo uso con confianza"]])}${p.rirFamiliarity === "new" ? '<div class="notice"><strong>RIR = repeticiones en reserva.</strong> Si al terminar una serie podías hacer 2 repeticiones más con buena técnica, registra RIR 2.</div>' : ""}`,
    `<p class="muted">Ajusta el objetivo a tu disponibilidad real.</p>${select("Objetivo principal", "primaryGoal", [["strength","Ganar fuerza"],["hypertrophy","Ganar músculo"],["recomposition","Recomposición"],["general","Salud y constancia"]])}<div class="grid two">${field("Días por semana", "daysPerWeek", "number", 'min="1" max="7" inputmode="numeric"')}${field("Minutos por sesión", "sessionMinutes", "number", 'min="15" max="240" inputmode="numeric"')}</div>${select("Equipamiento", "equipment", [["commercial_gym","Gimnasio completo"],["home_gym","Gimnasio en casa"],["bodyweight","Peso corporal"]])}`,
    `<p class="muted">SETTA tiene en cuenta tu descanso y las indicaciones que compartas.</p>${field("Sueño promedio (horas)", "sleepHours", "text", 'inputmode="decimal" placeholder="7,5"')}<label class="field">Dolor o limitación que debamos respetar<textarea data-profile="limitationsNote" maxlength="300" placeholder="Déjalo vacío si entrenas con normalidad.">${escapeHtml(p.limitationsNote)}</textarea></label><div class="notice">Puedes actualizar estos datos cuando cambie tu situación.</div>`,
  ][step];
  const direction = step >= navigation.profileStep ? "forward" : "back";
  navigation.profileStep = step;
  return `<div class="modal-backdrop profile-backdrop" data-key="backdrop:profile" data-exit><section class="modal profile-modal" role="dialog" aria-modal="true" aria-label="Tu punto de partida"><span class="sheet-grabber" aria-hidden="true"></span><header class="modal-head" data-key="profile-head:edit"><button class="icon-button profile-close" data-action="${state.profile ? "profile-cancel" : "logout"}" aria-label="${state.profile ? "Cerrar edición" : "Salir"}">${icon("close")}</button><p class="section-label">SETTA COACH · ${step+1} DE 4</p><h2>Tu punto de partida</h2><div class="profile-steps" aria-hidden="true">${titles.map((title, index) => `<span class="${index <= step ? "active" : ""}"></span>`).join("")}</div></header><form id="profile-form" data-key="profile-form" novalidate><div class="modal-body profile-step" data-key="profile-step:${step}" data-dir="${direction}"><h3>${titles[step]}</h3>${content}</div><footer class="modal-foot profile-foot">${step || state.profile ? `<button type="button" class="btn ghost" data-action="profile-back">${step ? `${icon("arrow-left")}Atrás` : "Cancelar"}</button>` : ""}<button class="btn" type="submit">${step === 3 ? "Guardar perfil" : `Continuar${icon("arrow-right")}`}</button></footer></form></section></div>`;
}

function renderTutorial() {
  return `<div class="tour-layer" data-key="tour" role="dialog" aria-modal="true" aria-label="Tutorial de SETTA"><div class="tour-shade"></div><div class="tour-scrim tour-scrim-top"></div><div class="tour-scrim tour-scrim-bottom"></div><div class="tour-scrim tour-scrim-left"></div><div class="tour-scrim tour-scrim-right"></div><div class="tour-spotlight" aria-hidden="true"></div><section class="tour-card" aria-live="polite">${tutorialCardContent()}</section></div>`;
}

function tutorialCardContent() {
  const steps = tutorialSteps();
  const step = steps[state.tutorialStep];
  return `<div class="tour-top"><span class="section-label">GUÍA · ${state.tutorialStep+1}/${steps.length}</span><button data-action="skip-tutorial" aria-label="Saltar tutorial">Saltar${icon("close")}</button></div><h2>${step.title}</h2><p>${step.text}</p><div class="tour-progress" aria-hidden="true">${steps.map((_, index) => `<i class="${index <= state.tutorialStep ? "active" : ""}"></i>`).join("")}</div><div class="tour-actions"><button class="btn ghost" data-action="previous-tutorial" ${state.tutorialStep ? "" : "disabled"}>${icon("arrow-left")}Atrás</button><button class="btn" data-action="next-tutorial">${state.tutorialStep === steps.length-1 ? "Terminar" : `Siguiente${icon("arrow-right")}`}</button></div>`;
}

function tutorialSteps() {
  const steps = [
    { tab:"dashboard", target:".card.orange", title:"Tu semana", text:"Aquí ves cuántos días entrenaste y cuántos faltan para tu meta semanal." },
    { tab:"dashboard", target:".calendar-open", title:"Calendario de sesiones", text:"Abre el calendario, elige un día y desliza la agenda por horas. Toca una rutina para ir al progreso de esa sesión." },
    state.coachEnabled
      ? { tab:"dashboard", target:".bot-fab", title:"Tu Coach", text:"Pregúntale cuánto peso poner, cómo se hace un ejercicio o qué entrenar hoy. Lee tus sesiones y te responde con tus datos." }
      : { tab:"dashboard", target:".card.accent h2", title:"SETTA Coach", text:"Las recomendaciones parten de tus sesiones y tu punto de partida." },
    { tab:"train", stage:"choose", target:".choice", title:"Empieza a entrenar", text:"Crea una sesión nueva. Define nombre, fecha y ejercicios; podrás añadir otros mientras registras." },
  ];
  if (state.workouts.length) {
    steps.push({ tab:"train", stage:"choose", target:".routine-grid .routine-card", title:"Reutiliza una rutina", text:"Elige una rutina guardada para recuperar sus ejercicios. Después puedes agregar más sin quedar limitado por la sesión anterior." });
    steps.push({ tab:"train", stage:"readiness", target:".card.form-grid .field", title:"Cómo llegas hoy", text:"Al repetir, SETTA te pregunta por energía, recuperación y molestias antes de recomendar ajustes. Esta es una vista de ejemplo." });
  }
  steps.push(
    { tab:"train", stage:"exercises", target:".exercise-card .grid.two", title:"Registra cada ejercicio", text:"Avanza uno por uno: anota series, repeticiones y peso. Puedes escribir 12,5 o 12.5 kg. Esta vista es de ejemplo y no se guarda." },
    { tab:"train", stage:"exercises", target:".set-row label.field:last-of-type", title:"Qué es el RIR", text:"Son las repeticiones que aún podías hacer al terminar la serie. Si acabaste y te quedaban 2 más, escribe 2. Lo ideal: entre 1 y 3." },
    { tab:"train", stage:"exercises", target:".add-exercise", title:"Amplía tu rutina", text:"Al llegar al último ejercicio, usa este botón para añadir otro. Guardar entrenamiento aparece cuando completas todas las series." },
    ...(state.workouts.length ? [{ tab:"progress", target:".strength-card .progress-verdict", title:"¿Estás más fuerte?", text:"Elige un ejercicio y SETTA te dice en una frase si subes, te mantienes o bajas, con tu línea sesión a sesión." }] : []),
    { tab:"progress", target:state.workouts.length ? ".rir-progress-card .effort-scale" : ".rir-progress-card h2", title:"¿Entrenas con la intensidad correcta?", text:"Por rutina, te dice si entrenas al límite, justo bien o muy suave. Toca un punto para ver esa sesión." },
    { tab:"history", target:state.workouts.length ? ".list .list-item" : ".list .empty", title:"Historial editable", text:"Aquí puedes revisar, editar o eliminar una sesión guardada. Los cambios en una sesión se hacen desde su lápiz." },
    { tab:"history", target:".avatar", title:"Tu punto de partida", text:"Toca tu perfil para revisar tus datos, editarlos y volver a abrir este tutorial cuando quieras." },
  );
  return steps;
}

function startTutorial() {
  if (!state.tutorialSnapshot) state.tutorialSnapshot = { tab:state.tab, train:state.train };
  state.tutorialStep = 0;
  state.modal = "tutorial";
  showTutorialStep();
}

function showTutorialStep() {
  const step = tutorialSteps()[state.tutorialStep];
  const sameScene = document.querySelector(".tour-layer") && state.tab === step.tab &&
    (step.tab !== "train" || state.train.stage === step.stage);
  if (sameScene) {
    patch(document.querySelector(".tour-card"), tutorialCardContent());
    positionTutorial(true);
    return;
  }
  state.tab = step.tab;
  if (step.tab === "train") {
    state.train = emptyTrain();
    state.train.stage = step.stage;
    if (step.stage === "readiness") {
      state.train.routine = { name:"tu rutina" };
      state.train.readiness = { energyLevel:3, recoveryLevel:3, issueType:"none", issueArea:"", issueNote:"" };
    }
    if (step.stage === "exercises") {
      state.train.name = "Ejemplo de registro";
      state.train.exercises = [{ exercise:"Press banca", muscleGroup:"Pecho", sets:[{ weight:"12,5", reps:"8", rir:"2" }] }];
      state.train.exerciseCount = 1;
    }
  } else if (state.tutorialSnapshot) state.train = state.tutorialSnapshot.train;
  render();
}

function positionTutorial(reveal = false) {
  if (state.modal !== "tutorial") return;
  const step = tutorialSteps()[state.tutorialStep];
  const target = [...document.querySelectorAll(step.target)].find((element) => {
    const rect = element.getBoundingClientRect();
    return rect.width && rect.height && getComputedStyle(element).display !== "none";
  });
  const layer = document.querySelector(".tour-layer");
  const spotlight = layer?.querySelector(".tour-spotlight");
  const card = layer?.querySelector(".tour-card");
  if (!target || !spotlight || !card) return;
  const headerBottom = document.querySelector(".app-header")?.getBoundingClientRect().bottom || 0;
  const mobileNav = document.querySelector(".mobile-nav");
  const navTop = mobileNav && getComputedStyle(mobileNav).display !== "none" ? mobileNav.getBoundingClientRect().top : innerHeight;
  const cardHeight = card.offsetHeight;
  const usableBottom = Math.min(innerHeight, navTop) - 12;
  if (reveal) {
    const before = target.getBoundingClientRect();
    const idealTop = headerBottom + 18;
    if (before.top < idealTop || before.bottom + cardHeight + 18 > usableBottom) {
      window.scrollBy({ top:before.top - idealTop, behavior:"auto" });
    }
  }
  const r = target.getBoundingClientRect();
  const left = Math.max(8, Math.min(innerWidth - 9, r.left - 6));
  const top = Math.max(8, Math.min(innerHeight - 9, r.top - 6));
  const right = Math.max(left + 1, Math.min(innerWidth - 8, r.right + 6));
  const bottom = Math.max(top + 1, Math.min(innerHeight - 8, r.bottom + 6));
  Object.assign(spotlight.style, { left:`${left}px`, top:`${top}px`, width:`${right-left}px`, height:`${bottom-top}px` });
  const scrim = (name, x, y, width, height) => Object.assign(layer.querySelector(`.tour-scrim-${name}`).style, {
    left:`${x}px`, top:`${y}px`, width:`${Math.max(0,width)}px`, height:`${Math.max(0,height)}px`,
  });
  scrim("top", 0, 0, innerWidth, top);
  scrim("bottom", 0, bottom, innerWidth, innerHeight-bottom);
  scrim("left", 0, top, left, bottom-top);
  scrim("right", right, top, innerWidth-right, bottom-top);
  const below = r.bottom + 12;
  const above = r.top - cardHeight - 12;
  card.style.top = `${below + cardHeight <= usableBottom ? below : above >= headerBottom + 12 ? above : Math.max(headerBottom + 12, usableBottom - cardHeight)}px`;
  layer.classList.add("ready");
}

function muscleOptions(selected) {
  return ["Pecho","Espalda","Piernas","Hombros","Bíceps","Tríceps","Glúteos","Core","Cuerpo completo"].map((value) => `<option ${value === selected ? "selected" : ""}>${value}</option>`).join("");
}

function emptyState(text) {
  return `<div class="empty"><div><span class="metric-icon">${icon("dumbbell")}</span><p>${escapeHtml(text)}</p></div></div>`;
}

function currentWeek() {
  const now = new Date();
  const day = now.getDay() || 7;
  const monday = new Date(now);
  monday.setHours(12,0,0,0);
  monday.setDate(now.getDate() - day + 1);
  return ["L","M","X","J","V","S","D"].map((label,index) => {
    const date = new Date(monday);
    date.setDate(monday.getDate() + index);
    const local = new Date(date.getTime() - date.getTimezoneOffset()*60_000).toISOString().slice(0,10);
    return { label, date: local };
  });
}

function deriveRoutines() {
  const groups = new Map();
  for (const workout of [...state.workouts].reverse()) {
    const key = workout.name.trim().toLocaleLowerCase("es");
    groups.set(key, { key, name: workout.name, latest: workout });
  }
  return [...groups.values()].sort((a,b) => a.latest.workoutDate.localeCompare(b.latest.workoutDate));
}

function routineCard(routine, index) {
  const exercises = [...new Set((routine.latest.sets || []).map((set) => set.exercise))];
  return `<button class="routine-card" data-action="repeat-routine" data-routine="${escapeHtml(routine.key)}"><div class="routine-head"><div><strong class="truncate">${escapeHtml(routine.name)}</strong><small class="muted">Última vez: ${formatDate(routine.latest.workoutDate)} · ${exercises.length} ejercicios</small></div>${index === 0 ? '<span class="pill">Siguiente</span>' : ""}</div><div class="routine-tags">${exercises.slice(0,3).map((item) => `<span>${escapeHtml(item)}</span>`).join("")}${exercises.length > 3 ? `<span>+${exercises.length-3}</span>` : ""}</div></button>`;
}

function exerciseProgress() {
  const map = new Map();
  for (const workout of [...state.workouts].reverse()) {
    for (const set of workout.sets || []) {
      const oneRm = Number(set.weight) * (1 + Number(set.reps) / 30);
      const current = map.get(set.exercise);
      if (!current || oneRm >= current.oneRm || workout.workoutDate >= current.date) {
        map.set(set.exercise, { exercise: set.exercise, oneRm, date: workout.workoutDate });
      }
    }
  }
  return [...map.values()].sort((a,b) => b.oneRm - a.oneRm);
}

function latestEffortSignal() {
  const workout = state.workouts[0];
  const sets = workout?.sets || [];
  if (!sets.length) return null;
  const rirs = sets.map((set) => Number(set.rir)).filter(Number.isFinite);
  if (!rirs.length) return null;
  const average = rirs.reduce((sum, value) => sum + value, 0) / rirs.length;
  const inTarget = rirs.filter((value) => value >= 1 && value <= 3).length;
  return { workout, average, inTargetPercent: Math.round((inTarget / rirs.length) * 100) };
}

function rirRoutineGroups() {
  const groups = new Map();
  for (const workout of [...state.workouts].reverse()) {
    const key = workout.name.trim().toLocaleLowerCase("es");
    if (!groups.has(key)) groups.set(key, { key, name: workout.name, sessions: [] });
    const sets = (workout.sets || []).filter((set) => Number.isFinite(Number(set.rir)));
    if (!sets.length) continue;
    const averageRir = sets.reduce((sum, set) => sum + Number(set.rir), 0) / sets.length;
    const inTarget = sets.filter((set) => Number(set.rir) >= 1 && Number(set.rir) <= 3).length;
    const byExercise = new Map();
    for (const set of sets) {
      const item = byExercise.get(set.exercise) || { exercise: set.exercise, values: [] };
      item.values.push(Number(set.rir));
      byExercise.set(set.exercise, item);
    }
    groups.get(key).sessions.push({
      id: workout.id,
      date: workout.workoutDate,
      averageRir,
      inTargetPercent: Math.round((inTarget / sets.length) * 100),
      setCount: sets.length,
      exercises: [...byExercise.values()].map((item) => ({
        exercise: item.exercise,
        averageRir: item.values.reduce((sum, value) => sum + value, 0) / item.values.length,
      })),
    });
  }
  const preferredOrder = ["chest day", "back day", "leg day"];
  return [...groups.values()]
    .filter((group) => group.sessions.length)
    .sort((a, b) => {
      const ai = preferredOrder.indexOf(a.key);
      const bi = preferredOrder.indexOf(b.key);
      if (ai !== -1 || bi !== -1) return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
      return a.name.localeCompare(b.name, "es");
    });
}

function rirExerciseRow(item) {
  const zone = effortZone(item.averageRir);
  return `<div class="rir-exercise is-${zone.tone}"><i aria-hidden="true"></i><span class="truncate">${escapeHtml(item.exercise)}</span><strong>${zone.label}</strong></div>`;
}

function coachSummary() {
  if (!state.workouts.length) return { title: "Registra tu primera sesión", text: "Con una sesión real, SETTA empezará a preparar recomendaciones explicables." };
  const routine = deriveRoutines()[0];
  if (state.profile?.hasLimitations) return { title: `Prepara ${routine.name} con control`, text: "Mantendré las cargas y tendré presente la indicación guardada en tu perfil." };
  return { title: `${routine.name} está lista para repetir`, text: "SETTA copiará ejercicios y series; tú decides si aplicas cada progresión." };
}

function daysSince(date) {
  return Math.round((new Date(`${today()}T12:00:00Z`) - new Date(`${date}T12:00:00Z`)) / 86_400_000);
}

// Coach: the few things worth acting on this week, most useful first.
function coachInsights() {
  if (!state.workouts.length) return [];
  const insights = [];
  const week = currentWeek();
  const trained = new Set(state.workouts.map((workout) => workout.workoutDate).filter((date) => week.some((day) => day.date === date)));
  const goal = state.profile?.daysPerWeek || 3;
  const daysLeft = week.filter((day) => day.date >= today()).length;
  const missing = goal - trained.size;
  if (missing <= 0) insights.push({ icon: "check", text: `Meta semanal cumplida: ${trained.size} de ${goal} días.` });
  else if (missing <= daysLeft) insights.push({ icon: "flame", text: `Te ${missing === 1 ? "falta 1 día" : `faltan ${missing} días`} para tu meta y ${daysLeft === 1 ? "queda 1" : `quedan ${daysLeft}`} en la semana.` });
  else insights.push({ icon: "flame", text: `Esta semana ya no alcanzas los ${goal} días. Asegura ${daysLeft === 1 ? "el que queda" : `los ${daysLeft} que quedan`}.` });

  const records = [];
  const stalled = [];
  const lastTrained = new Map();
  for (const exercise of exerciseHistory().values()) {
    const sessions = exercise.sessions;
    const latest = sessions.at(-1);
    lastTrained.set(exercise.group, Math.min(lastTrained.get(exercise.group) ?? Infinity, daysSince(latest.date)));
    const older = state.olderBests[exercise.key]?.best1rm || 0;
    if ((sessions.length < 2 && !older) || latest.best1rm <= 0) continue;
    const earlierBest = Math.max(older, ...sessions.slice(0, -1).map((session) => session.best1rm));
    if (latest.best1rm > earlierBest && week.some((day) => day.date === latest.date)) records.push(exercise.name);
    const recent = sessions.slice(-3);
    if (sessions.length >= 4 && daysSince(latest.date) <= 21 && Math.max(...recent.map((session) => session.best1rm)) <= Math.max(...sessions.slice(0, -3).map((session) => session.best1rm))) stalled.push(exercise.name);
  }
  if (records.length) insights.push({ icon: "trend", text: records.length === 1 ? `Récord esta semana en ${records[0]}.` : `${records.length} récords esta semana: ${records.slice(0, 2).join(" y ")}${records.length > 2 ? " y más" : ""}.` });
  if (stalled.length) insights.push({ icon: "target", text: `${stalled[0]} lleva 3 sesiones sin mejorar. Prueba una repetición más con RIR 2 antes de subir el peso.` });
  const neglected = [...lastTrained].filter(([, days]) => days >= 10 && days <= 35).sort((a, b) => b[1] - a[1])[0];
  if (neglected) insights.push({ icon: "dumbbell", text: `Hace ${neglected[1]} días que no entrenas ${neglected[0].toLowerCase()}.` });
  return insights.slice(0, 3);
}

function renderInsights() {
  const insights = coachInsights();
  return insights.length ? `<ul class="insights">${insights.map((insight) => `<li>${icon(insight.icon)}<span>${escapeHtml(insight.text)}</span></li>`).join("")}</ul>` : "";
}

function exerciseComplete(exercise) {
  return Boolean(exercise.exercise.trim() && exercise.muscleGroup && exercise.sets.length && exercise.sets.every((set) => parseWeight(set.weight) !== null && Number.isInteger(Number(set.reps)) && Number(set.reps) >= 1 && set.reps !== "" && set.rir !== "" && Number.isFinite(Number(set.rir)) && Number(set.rir) >= 0 && Number(set.rir) <= 5));
}

function prepareRoutine(key) {
  const routine = deriveRoutines().find((item) => item.key === key);
  if (!routine) return;
  state.train = { ...emptyTrain(), stage: "readiness", name: routine.name, durationMinutes: String(routine.latest.durationMinutes), routine, readiness: { energyLevel:3, recoveryLevel:3, issueType:"none", issueArea:"", issueNote:"" } };
  state.tab = "train";
  render();
}

function applyRoutine() {
  const train = state.train;
  if (train.readiness.issueType === "discomfort" && !train.readiness.issueArea.trim()) {
    toast("Indica dónde sientes la molestia.", "error");
    return;
  }
  const hold = Boolean(state.profile?.hasLimitations) || train.readiness.energyLevel <= 2 || train.readiness.recoveryLevel <= 2 || train.readiness.issueType !== "none";
  if (train.routine.assigned) {
    train.exercises = train.routine.assigned.exercises.map((item) => assignedExercise(item, hold, train.unit));
  } else {
    const latest = train.routine.latest;
    const order = [];
    const grouped = new Map();
    for (const set of latest.sets || []) {
      const key = `${set.muscleGroup}|${set.exercise}`;
      if (!grouped.has(key)) { grouped.set(key, { exercise:set.exercise, slug:set.exerciseSlug || null, muscleGroup:set.muscleGroup, sets:[] }); order.push(key); }
      grouped.get(key).sets.push(set);
    }
    train.exercises = order.map((key) => {
      const exercise = grouped.get(key);
      const plan = coachPlan(exercise.sets, hold, null, train.unit);
      return { ...exercise, coach: plan.reason, sets: plan.sets.map((set) => ({ weight:String(set.weight), reps:String(set.reps), rir:String(set.rir) })) };
    });
  }
  train.exerciseCount = train.exercises.length;
  train.muscleGroup = train.exercises[0]?.muscleGroup || "Pecho";
  train.stage = "exercises";
  train.activeExercise = 0;
  saveDraft();
  render();
}

// One exercise of a coach's routine, prepared from the member's last time.
function assignedExercise(item, hold, unit) {
  const target = { sets: item.sets, reps: item.reps, rir: item.rir };
  const last = exerciseHistory().get(exerciseIdentity(item.exerciseSlug, item.exercise))?.sessions.at(-1);
  const base = { exercise: item.exercise, slug: item.exerciseSlug, muscleGroup: item.muscleGroup };
  if (!last) {
    return { ...base, coach: `Tu entrenador pide ${item.sets} × ${item.reps} a RIR ${formatNumber(item.rir)}. Elige un peso con el que te queden unas ${formatNumber(item.rir)} repeticiones en reserva.`, sets: Array.from({ length: item.sets }, () => ({ weight: "", reps: String(item.reps), rir: String(item.rir) })) };
  }
  const plan = coachPlan(last.sets, hold, target, unit);
  return { ...base, coach: `${plan.reason} Tu entrenador pide ${item.sets} × ${item.reps} a RIR ${formatNumber(item.rir)}.`, sets: plan.sets.map((set) => ({ weight: String(set.weight), reps: String(set.reps), rir: String(set.rir) })) };
}

function startAssignedRoutine(id) {
  const routine = state.assignedRoutines.find((item) => String(item.id) === String(id));
  if (!routine) return;
  state.train = { ...emptyTrain(), stage: "readiness", name: routine.name, durationMinutes: String(state.profile?.sessionMinutes || 60), routine: { name: routine.name, assigned: routine }, readiness: { energyLevel:3, recoveryLevel:3, issueType:"none", issueArea:"", issueNote:"" } };
  state.tab = "train";
  render();
}

function renderAssignedRoutines() {
  if (!state.assignedRoutines.length || state.modal === "tutorial") return "";
  const gyms = [...new Set(state.assignedRoutines.map((routine) => routine.gymName))];
  return `<section class="card accent assigned-routines"><p class="section-label">${escapeHtml(gyms.length === 1 ? `DE ${gyms[0].toUpperCase()}` : "DE TUS GIMNASIOS")}</p><h2>Rutinas de tu entrenador</h2><p class="muted">Tu entrenador marca ejercicios, series y RIR; el Coach ajusta el peso con tu última vez.</p>
    <div class="assigned-grid">${state.assignedRoutines.map((routine) => `<button class="routine-card" data-key="assigned:${routine.id}" data-action="start-assigned" data-routine-id="${routine.id}"><div class="routine-head"><div><strong class="truncate">${escapeHtml(routine.name)}</strong><small class="muted">${routine.exercises.length} ${routine.exercises.length === 1 ? "ejercicio" : "ejercicios"}${gyms.length > 1 ? ` · ${escapeHtml(routine.gymName)}` : ""}</small></div><span class="pill">Asignada</span></div><div class="routine-tags">${routine.exercises.slice(0, 3).map((item) => `<span>${escapeHtml(item.exercise)}</span>`).join("")}${routine.exercises.length > 3 ? `<span>+${routine.exercises.length - 3}</span>` : ""}</div></button>`).join("")}</div>
  </section>`;
}

function startNewWorkout() {
  state.train = { ...emptyTrain(), stage: "details" };
  state.tab = "train";
  render();
}

function editWorkout(id) {
  const workout = state.workouts.find((item) => String(item.id) === String(id));
  if (!workout) return;
  const grouped = [];
  const byKey = new Map();
  for (const set of workout.sets || []) {
    const key = `${set.muscleGroup}|${set.exercise}`;
    if (!byKey.has(key)) { const item = { exercise:set.exercise, slug:set.exerciseSlug || null, muscleGroup:set.muscleGroup, sets:[] }; byKey.set(key,item); grouped.push(item); }
    byKey.get(key).sets.push(setInput(set, weightUnit()));
  }
  state.train = { ...emptyTrain(), stage:"details", editingIds:[workout.id], name:workout.name, workoutDate:workout.workoutDate, durationMinutes:String(workout.durationMinutes), notes:workout.notes || "", exercises:grouped, exerciseCount:grouped.length, muscleGroup:grouped[0]?.muscleGroup || "Pecho", readiness:workout.readiness || null, saveToken:workout.saveToken || makeToken() };
  state.tab = "train";
  render();
}

async function saveWorkout() {
  const train = state.train;
  if (!train.exercises.length || !train.exercises.every(exerciseComplete)) return toast("Completa todos los ejercicios y revisa los pesos decimales.", "error");
  const sets = train.exercises.flatMap((exercise) => exercise.sets.map((set) => ({ exercise:exercise.exercise.trim(), exerciseSlug:exercise.slug || null, muscleGroup:exercise.muscleGroup, weight:toKg(parseWeight(set.weight), train.unit || "kg"), reps:Number(set.reps), rir:Number(set.rir) })));
  const payload = { saveToken:train.saveToken, name:train.name.trim(), workoutDate:train.workoutDate, durationMinutes:Number(train.durationMinutes), notes:train.notes.trim(), readiness:train.readiness, sets };
  const previousBest = new Map([...new Set([...exerciseHistory().keys(), ...Object.keys(state.olderBests)])].map((key) => [key, bestBefore(key, train.editingIds)]));
  try {
    const data = await api("/api/workouts", { method:train.editingIds.length ? "PUT" : "POST", body:JSON.stringify(train.editingIds.length ? { ...payload, ids:train.editingIds } : payload) });
    localStorage.removeItem(draftKey());
    const result = data.workout;
    await loadData();
    state.train = emptyTrain();
    state.calendarMonth = result.workoutDate.slice(0, 7);
    state.calendarSelectedDate = result.workoutDate;
    state.tab = train.editingIds.length ? "history" : "dashboard";
    // A record needs earlier history to beat; a first session sets the baseline.
    const records = [...exerciseHistory().values()].filter((exercise) => {
      const saved = exercise.sessions.find((session) => session.id === result.id);
      return saved && previousBest.get(exercise.key) > 0 && saved.best1rm > previousBest.get(exercise.key);
    });
    const recordNote = records.length === 1 ? ` Nuevo récord en ${records[0].name}.` : records.length ? ` ${records.length} récords nuevos.` : "";
    toast(`${result.name} confirmado: ${result.sets.length} series guardadas.${recordNote}`);
    render();
  } catch (error) {
    toast(error.message, "error");
  }
}

async function deleteWorkout(id) {
  state.modal = null;
  state.pendingDeleteId = null;
  render();
  try {
    await api(`/api/workouts?id=${encodeURIComponent(id)}`, { method:"DELETE" });
    state.workouts = state.workouts.filter((item) => String(item.id) !== String(id));
    toast("Sesión eliminada.");
    render();
  } catch (error) { toast(error.message,"error"); }
}

function draftKey() { return `setta-workout-draft:${state.user?.id || "guest"}`; }
function saveDraft() {
  if (state.train.stage === "choose") return;
  try { localStorage.setItem(draftKey(), JSON.stringify({ version:1, savedAt:Date.now(), train:state.train })); } catch {}
}
function restoreDraft() {
  try {
    const saved = JSON.parse(localStorage.getItem(draftKey()) || "null");
    if (saved?.version === 1 && Date.now()-saved.savedAt < 48*60*60*1000 && saved.train?.stage && saved.train.stage !== "choose") {
      state.train = saved.train;
      state.tab = "train";
      toast("Recuperamos la sesión que estabas registrando.");
    }
  } catch { localStorage.removeItem(draftKey()); }
}

// The DOM is patched rather than rebuilt, so every listener is delegated once
// from the app root instead of being bound to nodes on each render.
function installEvents() {
  app.addEventListener("click", (event) => {
    const authMode = event.target.closest("[data-auth-mode]");
    if (authMode) {
      const next = authMode.dataset.authMode;
      // Backing out of a recovery link returns to whatever session this
      // browser already had; the token is gone from the address by now.
      if (state.authMode === "reset" && next === "login") { location.reload(); return; }
      state.authMode = next;
      state.resetToken = null;
      state.forgotSentTo = null;
      renderAuth();
      return;
    }
    const rating = event.target.closest("[data-rating]");
    if (rating) {
      state.train.readiness[rating.dataset.rating] = Number(rating.dataset.value);
      render();
      return;
    }
    const actionable = event.target.closest("[data-action]");
    if (actionable) {
      if (!actionable.disabled) handleAction(actionable);
      return;
    }
    if (event.target.hasAttribute("data-dismiss")) { state.modal = null; render(); }
  });
  app.addEventListener("input", (event) => {
    const element = event.target;
    const data = element.dataset;
    if (data.botDraft !== undefined) {
      botChat(data.botDraft).draft = element.value;
      element.rows = botRows(element.value);
      const send = element.form?.querySelector('button[type="submit"]');
      if (send) send.disabled = !element.value.trim() || botChat(data.botDraft).sending;
    } else if (data.gymField) {
      state.gymForm[data.gymField] = element.value;
    } else if (data.brandField) {
      state.brandDraft[data.brandField] = data.brandField === "color" ? element.value.toLowerCase() : element.value;
      render();
    } else if (data.routineField) {
      state.routineDraft[data.routineField] = element.value;
    } else if (data.template) {
      const exercise = state.routineDraft.exercises[Number(data.index)];
      exercise[data.template] = element.value;
      if (data.template === "query") {
        // A name the catalog knows is linked as it is typed.
        exercise.slug = catalog.slugByKey.get(exerciseKey(element.value)) || null;
        state.routineSuggest = Number(data.index);
        render();
      }
    } else if (data.assign) {
      searchAssignMembers(element.value);
    } else if (data.contract) {
      state.admin.contract[data.contract] = element.value;
      if (data.contract === "declaredUsers" || data.contract === "status") render();
    } else if (data.adminMonth !== undefined) {
      if (/^\d{4}-\d{2}$/.test(element.value)) { state.admin.chargeMonth = element.value; render(); }
    } else if (data.market) {
      const [scenario, field] = data.market.split(":");
      state.admin.market[scenario][field] = element.value;
    } else if (data.adminCost) {
      if (data.adminCost === "month") { if (/^\d{4}-\d{2}$/.test(element.value)) { fillAdminCosts(element.value); render(); } }
      else state.admin.costs.values[data.adminCost] = element.value;
    } else if (data.pay) {
      if (data.pay === "query") searchPayMember(element.value);
      else { state.payDraft[data.pay] = element.value; render(); }
    } else if (data.expense) {
      if (data.expense === "month") { if (/^\d{4}-\d{2}$/.test(element.value)) { fillExpenseDraft(element.value); render(); } }
      else state.expenseDraft.values[data.expense] = element.value;
    } else if (data.profile) {
      state.profileDraft[data.profile] = element.value;
      if (data.profile === "rirFamiliarity") render();
    } else if (data.train) {
      if (data.train === "exerciseCount") resizeExercises(Number(element.value));
      else if (data.train === "muscleGroup") { state.train.muscleGroup = element.value; state.train.exercises.forEach((exercise) => { if (!exercise.exercise) exercise.muscleGroup = element.value; }); }
      else state.train[data.train] = element.value;
      saveDraft();
    } else if (data.exercise === "exercise") {
      // A name the catalog knows links the exercise and sets its muscle group.
      const exercise = state.train.exercises[state.train.activeExercise];
      const slug = catalog.slugByKey.get(exerciseKey(element.value)) || null;
      Object.assign(exercise, { exercise: element.value, slug, coach: undefined });
      if (slug) exercise.muscleGroup = catalog.bySlug.get(slug).group;
      state.suggestOpen = true;
      saveDraft();
      render();
    } else if (data.exercise || data.set) {
      const before = trainProgress();
      const exercise = state.train.exercises[state.train.activeExercise];
      if (data.exercise) exercise[data.exercise] = element.value;
      else exercise.sets[Number(data.setIndex)][data.set] = element.value;
      saveDraft();
      // Typing the last value of a session reveals Guardar entrenamiento at once.
      if (trainProgress() !== before) render();
    } else if (data.readiness) {
      state.train.readiness[data.readiness] = element.value;
      if (data.readiness === "issueType") render();
    }
  });
  app.addEventListener("change", (event) => {
    if (!event.target.hasAttribute("data-pay-file")) return;
    importPayments(event.target.files?.[0]);
    event.target.value = "";
  });
  // Enter sends on a keyboard; Shift+Enter is a new line. On a phone the send button does it.
  app.addEventListener("keydown", (event) => {
    const kind = event.target.dataset?.botDraft;
    if (!kind || event.key !== "Enter" || event.shiftKey || event.isComposing || !matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    event.preventDefault();
    sendBot(kind);
  });
  app.addEventListener("submit", (event) => {
    if (event.target.id === "auth-form") handleAuth(event);
    if (event.target.id === "profile-form") saveProfile(event);
    if (event.target.id === "gym-join-form") { event.preventDefault(); joinGym(); }
    if (event.target.id === "bot-form") { event.preventDefault(); sendBot(event.target.dataset.kind); }
    if (event.target.id === "gym-create-form") { event.preventDefault(); createGym(); }
  });
  // Exercise suggestions close when the focus moves to any other field.
  app.addEventListener("focusin", (event) => {
    if (event.target.closest(".exercise-suggestions")) return;
    const template = event.target.dataset.template === "query" ? Number(event.target.dataset.index) : null;
    const closeRoutine = state.routineSuggest !== null && template !== state.routineSuggest;
    const closeExercise = state.suggestOpen && event.target.dataset.exercise !== "exercise";
    if (!closeRoutine && !closeExercise) return;
    if (closeRoutine) state.routineSuggest = null;
    if (closeExercise) state.suggestOpen = false;
    render();
  });
}

function trainProgress() {
  return state.train.exercises.filter(exerciseComplete).length;
}

// Moving between exercises keeps the card in place, so bring its top back
// into view when the step was taken from further down the page.
function revealExercise() {
  const card = document.querySelector(".exercise-card");
  if (card && card.getBoundingClientRect().top < 0) card.scrollIntoView({ block: "start", behavior: reduceMotion.matches ? "auto" : "smooth" });
}

function handleAction(element) {
  const { action } = element.dataset;
  state.suggestOpen = false;
  state.routineSuggest = null;
  if (action === "pick-exercise") {
    const item = catalog.bySlug.get(element.dataset.slug);
    Object.assign(state.train.exercises[state.train.activeExercise], { exercise: item.name, slug: item.slug, muscleGroup: item.group, coach: undefined });
    saveDraft();
    render();
    document.querySelector("[data-set=weight]")?.focus();
  }
  if (action === "apply-coach") {
    const exercise = state.train.exercises[state.train.activeExercise];
    const session = exerciseHistory().get(exerciseIdentity(exercise.slug, exercise.exercise))?.sessions.filter((item) => !state.train.editingIds.includes(item.id)).at(-1);
    if (session) {
      const plan = coachPlan(session.sets, Boolean(state.profile?.hasLimitations), null, state.train.unit || "kg");
      Object.assign(exercise, { coach: plan.reason, sets: plan.sets.map((set) => ({ weight:String(set.weight), reps:String(set.reps), rir:String(set.rir) })) });
      saveDraft();
      render();
    }
  }
  if (action === "bot-open" || action === "coach-open") openBot(element.dataset.kind || "coach");
  if (action === "bot-ask") { openBot(element.dataset.kind); sendBot(element.dataset.kind, element.dataset.text, element.dataset.view || null); }
  if (action === "bot-suggest") sendBot(element.dataset.kind, element.dataset.text, element.dataset.view || null);
  if (action === "bot-stop") botChat(element.dataset.kind).abort?.abort();
  if (action === "bot-reset") resetBot(element.dataset.kind);
  if (action === "bot-copy") copyBot(element.dataset.kind, Number(element.dataset.index));
  if (action === "coach-consent") { try { localStorage.setItem(COACH_CONSENT_KEY, "1"); } catch {} render(); }
  if (action === "gym-join-open") { state.gymForm.code = ""; state.gymInvite.error = null; state.modal = "gym-join"; render(); }
  if (action === "gym-join-dismiss") dismissGymJoin();
  if (action === "gym-create-open") { state.gymForm.name = ""; state.modal = "gym-create"; render(); }
  if (action === "gym-leave") { state.gymLeaveId = Number(element.dataset.gymId); state.modal = "gym-leave"; render(); }
  if (action === "gym-leave-confirm") leaveGym();
  if (action === "gym-rotate-code") { state.modal = "gym-rotate"; render(); }
  if (action === "gym-rotate-confirm") rotateInviteCode();
  if (action === "gym-copy-link") copyInviteLink();
  if (action === "gym-share-link") shareInviteLink();
  if (action === "gym-select") { selectGym(Number(element.dataset.gymId)); render(); }
  if (action === "gym-filter") { state.gymFilter = element.dataset.filter; state.gymMembers = emptyMembers(); render(); }
  if (action === "admin-retry") { for (const part of ["overview", "forecast", "gyms", "charges", "gym"]) if (state.admin[part].error) state.admin[part] = emptyPanel(); render(); }
  if (action === "admin-gym-open") { state.admin.gymId = Number(element.dataset.gymId); state.admin.gym = emptyPanel(); render(); window.scrollTo(0, 0); }
  if (action === "admin-gym-close") { state.admin.gymId = null; render(); }
  if (action === "admin-contract-save") saveContract();
  if (action === "admin-charge-paid") markCharge(Number(element.dataset.chargeId), true);
  if (action === "admin-charge-unpaid") markCharge(Number(element.dataset.chargeId), false);
  if (action === "admin-charges-generate") generateFees();
  if (action === "admin-costs-save") saveAdminCosts();
  if (action === "admin-market-save") saveMarket();
  if (action === "admin-churn-view") { state.admin.churnView = element.dataset.view; render(); }

  if (action === "admin-plan-scenario") { state.admin.planScenario = element.dataset.view; render(); }
  if (action === "admin-forecast-tech") { state.admin.forecastTech = !state.admin.forecastTech; render(); }
  if (action === "gym-view") { state.gymView = element.dataset.view; if (state.gymView === "finance" && Date.now() - state.finance.loadedAt > 60_000) state.finance = emptyPanel(); render(); }
  if (action === "finance-retry") reloadFinance();
  if (action === "finance-risk") { state.gymView = "panel"; state.gymFilter = "risk"; state.gymMembers = emptyMembers(); render(); }
  if (action === "pay-pick") { Object.assign(state.payDraft, { member: { userId: Number(element.dataset.userId), displayName: element.dataset.name }, results: [] }); render(); }
  if (action === "pay-unpick") { Object.assign(state.payDraft, { member: null, query: "", results: [] }); render(); }
  if (action === "pay-save") savePayment();
  if (action === "expense-save") saveExpensesForm();
  if (action === "payment-delete") {
    const id = Number(element.dataset.paymentId);
    // The first tap arms the button; the second one deletes.
    if (state.paymentDeleteId === id) { state.paymentDeleteId = null; deletePaymentRow(id); }
    else { state.paymentDeleteId = id; toast("Toca otra vez la papelera para borrar el pago."); }
  }
  if (action === "gym-members-more") loadGymMembers(true);
  if (action === "gym-members-retry") { state.gymMembers = emptyMembers(); render(); }
  if (action === "gym-panel-retry") { state.gymPanel = emptyPanel(); render(); }
  if (action === "gym-member-role") {
    const member = state.gymMembers.items.find((item) => item.userId === Number(element.dataset.userId));
    if (member) { state.gymMemberId = member.userId; state.gymRoleDraft = member.role; state.modal = "gym-member"; render(); }
  }
  if (action === "gym-role-pick") { state.gymRoleDraft = element.dataset.role; render(); }
  if (action === "gym-role-save") saveGymRole();
  if (action === "brand-pick") { state.brandDraft.color = element.dataset.color; render(); }
  if (action === "brand-save") saveBrand();
  if (action === "start-assigned") startAssignedRoutine(element.dataset.routineId);
  if (action === "routine-new") openRoutineEditor();
  if (action === "routine-edit") openRoutineEditor(Number(element.dataset.routineId));
  if (action === "routine-cancel") { state.routineDraft = null; render(); }
  if (action === "routine-save") saveRoutine();
  if (action === "routine-retry") { state.gymRoutines = emptyRoutines(); render(); }
  if (action === "routine-add-exercise" && state.routineDraft.exercises.length < 20) { state.routineDraft.exercises.push(templateExercise()); render(); document.querySelector(`[data-template=query][data-index="${state.routineDraft.exercises.length - 1}"]`)?.focus(); }
  if (action === "routine-remove-exercise" && state.routineDraft.exercises.length > 1) { state.routineDraft.exercises.splice(Number(element.dataset.index), 1); render(); }
  if (action === "routine-pick") {
    const item = catalog.bySlug.get(element.dataset.slug);
    Object.assign(state.routineDraft.exercises[Number(element.dataset.index)], { slug: item.slug, query: item.name });
    render();
    document.querySelector(`[data-template=sets][data-index="${element.dataset.index}"]`)?.focus();
  }
  if (action === "routine-delete") { state.routineDeleteId = state.routineDraft.id; state.modal = "routine-delete"; render(); }
  if (action === "routine-delete-confirm") deleteRoutine();
  if (action === "routine-assign") { const routine = state.gymRoutines.items.find((item) => item.id === Number(element.dataset.routineId)); if (routine) openAssign(routine); }
  if (action === "assign-toggle") {
    const id = Number(element.dataset.userId);
    if (state.gymAssign.selected.has(id)) state.gymAssign.selected.delete(id);
    else state.gymAssign.selected.add(id);
    render();
  }
  if (action === "assign-more") loadAssignMembers(true);
  if (action === "assign-save") saveAssignments();
  if (action === "select-exercise") { state.progressExercise = element.dataset.exerciseKey; render(); }
  if (action === "history-more") loadMoreWorkouts();
  if (action === "open-calendar") { state.calendarDirection = "none"; state.modal = "calendar"; render(); ensureWorkoutsFrom(`${state.calendarMonth}-01`); }
  if (action === "calendar-prev") moveCalendarMonth(-1);
  if (action === "calendar-next") moveCalendarMonth(1);
  if (action === "calendar-day") { state.calendarSelectedDate = element.dataset.date; state.modal = "calendar-day"; render(); }
  if (action === "calendar-back") { state.calendarDirection = "none"; state.modal = "calendar"; render(); }
  if (action === "agenda-select-day") { state.calendarSelectedDate = element.dataset.date; render(); }
  if (action === "calendar-routine") { state.progressRoutine = element.dataset.routine; state.progressSessionId = element.dataset.id; state.modal = null; state.tab = "progress"; render(); window.scrollTo({ top:0, behavior:"smooth" }); }
  if (action === "tab") { state.tab = element.dataset.tab; if (state.tab.startsWith("admin-")) state.admin.gymId = null; if (state.tab === "progress") state.progressSessionId = null; if (state.tab === "gym") refreshGymIfStale(); render(); }
  if (action === "select-rir-routine") { state.progressRoutine = element.dataset.routine; state.progressSessionId = null; render(); }
  if (action === "progress-latest") { state.progressSessionId = null; render(); }
  if (action === "progress-session") { state.progressSessionId = element.dataset.id; render(); }
  if (action === "new-workout") startNewWorkout();
  if (action === "repeat-routine") prepareRoutine(element.dataset.routine);
  if (action === "apply-routine") applyRoutine();
  if (action === "cancel-train") { state.train = emptyTrain(); localStorage.removeItem(draftKey()); state.tab = "train"; render(); }
  if (action === "continue-exercises") { if (!state.train.name.trim() || !state.train.workoutDate || Number(state.train.durationMinutes) < 1) return toast("Completa los datos de la sesión.","error"); state.train.stage = "exercises"; saveDraft(); render(); }
  if (action === "previous-exercise") { if (state.train.activeExercise > 0) state.train.activeExercise -= 1; else state.train.stage = "details"; render(); revealExercise(); }
  if (action === "next-exercise") { if (!exerciseComplete(state.train.exercises[state.train.activeExercise])) return toast("Completa este ejercicio antes de avanzar.","error"); state.train.activeExercise += 1; saveDraft(); render(); revealExercise(); }
  if (action === "add-exercise") { if (!exerciseComplete(state.train.exercises[state.train.activeExercise])) return toast("Completa este ejercicio antes de añadir otro.", "error"); if (state.train.exercises.length >= 30) return toast("El máximo es 30 ejercicios por sesión.", "error"); state.train.exercises.push(blankExercise(state.train.muscleGroup)); state.train.exerciseCount = state.train.exercises.length; state.train.activeExercise = state.train.exercises.length - 1; saveDraft(); render(); revealExercise(); }
  if (action === "rest-start") startRest(Number(element.dataset.seconds));
  if (action === "rest-extend") extendRest(15);
  if (action === "rest-stop") { stopRest(); render(); }
  if (action === "add-set") { const sets = state.train.exercises[state.train.activeExercise].sets; sets.push({ ...(sets.at(-1) || {weight:"",reps:"",rir:"2"}) }); saveDraft(); render(); }
  if (action === "remove-set") { const sets = state.train.exercises[state.train.activeExercise].sets; if (sets.length > 1) sets.splice(Number(element.dataset.setIndex),1); saveDraft(); render(); }
  if (action === "save-workout") saveWorkout();
  if (action === "edit-workout") editWorkout(element.dataset.id);
  if (action === "delete-workout") { state.pendingDeleteId = element.dataset.id; state.modal = "confirm-delete"; render(); }
  if (action === "confirm-delete") deleteWorkout(state.pendingDeleteId);
  if (action === "profile") { openProfile(); render(); }
  if (action === "edit-profile") { state.profileEditing = true; state.profileStep = 0; render(); }
  if (action === "profile-cancel") { state.profileEditing = false; state.profileDraft = profileDraft(); render(); }
  if (action === "profile-back") { if (state.profileStep) state.profileStep -= 1; else if (state.profile) state.profileEditing = false; render(); }
  if (action === "profile-unit") {
    const draft = state.profileDraft;
    const unit = element.dataset.unit;
    const weight = profileNumber(draft.weight);
    // The weight already typed keeps its meaning in the other unit.
    if (Number.isFinite(weight) && unit !== draft.weightUnit) draft.weight = String(Math.round(fromKg(toKg(weight, draft.weightUnit), unit) * 10) / 10);
    draft.weightUnit = unit;
    render();
  }
  if (action === "profile-experience") { state.profileDraft.hasTrainedBefore = element.dataset.value === "trained"; render(); }
  if (action === "show-tutorial") startTutorial();
  if (action === "logout") logout();
  if (action === "close-modal") { state.modal = null; render(); }
  if (action === "skip-tutorial") finishTutorial();
  if (action === "previous-tutorial" && state.tutorialStep) { state.tutorialStep -= 1; showTutorialStep(); }
  if (action === "next-tutorial") { if (state.tutorialStep < tutorialSteps().length - 1) { state.tutorialStep += 1; showTutorialStep(); } else finishTutorial(); }
}

function resizeExercises(count) {
  while (state.train.exercises.length < count) state.train.exercises.push(blankExercise(state.train.muscleGroup));
  state.train.exercises = state.train.exercises.slice(0,count);
  state.train.exerciseCount = count;
}

function profileDraft() {
  const p = state.profile;
  const unit = weightUnit();
  return { age:p ? String(p.age) : "", weightUnit:unit, weight:p ? String(fromKg(p.weightKg, unit)) : "", heightCm:p ? String(p.heightCm) : "",
    hasTrainedBefore:p?.hasTrainedBefore || false, trainingYears:p ? String(Number((p.trainingMonths / 12).toFixed(2))) : "1",
    rirFamiliarity:p?.rirFamiliarity || "new", primaryGoal:p?.primaryGoal || "hypertrophy", daysPerWeek:p ? String(p.daysPerWeek) : "3",
    sessionMinutes:p ? String(p.sessionMinutes) : "60", equipment:p?.equipment || "commercial_gym", sleepHours:p ? String(p.sleepHours) : "7",
    limitationsNote:p?.limitationsNote || "" };
}

// A session being registered keeps its weights when the unit changes.
function convertTrainUnit(unit) {
  const train = state.train;
  const from = train.unit || "kg";
  if (from === unit) return;
  for (const exercise of train.exercises) {
    for (const set of exercise.sets) {
      const weight = parseWeight(set.weight);
      if (weight !== null) set.weight = String(fromKg(toKg(weight, from), unit));
    }
  }
  train.unit = unit;
  saveDraft();
}

function openProfile() {
  state.profileDraft = profileDraft();
  state.profileStep = 0;
  state.profileEditing = !state.profile;
  state.modal = "profile";
}

function profileNumber(value) {
  const raw = String(value).trim().replace(",", ".");
  return raw && /^\d+(?:\.\d+)?$/.test(raw) ? Number(raw) : NaN;
}

function validateProfileStep() {
  const p = state.profileDraft;
  if (state.profileStep === 0 && (!Number.isInteger(profileNumber(p.age)) || profileNumber(p.age) < 13 || profileNumber(p.age) > 90 || !Number.isFinite(profileNumber(p.weight)) || toKg(profileNumber(p.weight), p.weightUnit) < 25 || toKg(profileNumber(p.weight), p.weightUnit) > 350 || !Number.isInteger(profileNumber(p.heightCm)) || profileNumber(p.heightCm) < 100 || profileNumber(p.heightCm) > 250)) return "Revisa tu edad, peso y altura para continuar.";
  if (state.profileStep === 1 && p.hasTrainedBefore && (!Number.isFinite(profileNumber(p.trainingYears)) || profileNumber(p.trainingYears) < .25 || profileNumber(p.trainingYears) > 60)) return "Indica aproximadamente cuántos años has entrenado.";
  if (state.profileStep === 2 && (!Number.isInteger(profileNumber(p.daysPerWeek)) || profileNumber(p.daysPerWeek) < 1 || profileNumber(p.daysPerWeek) > 7 || !Number.isInteger(profileNumber(p.sessionMinutes)) || profileNumber(p.sessionMinutes) < 15 || profileNumber(p.sessionMinutes) > 240)) return "Revisa los días disponibles y la duración de la sesión.";
  if (state.profileStep === 3 && (!Number.isFinite(profileNumber(p.sleepHours)) || profileNumber(p.sleepHours) < 3 || profileNumber(p.sleepHours) > 14)) return "Indica entre 3 y 14 horas de sueño.";
  return null;
}

async function saveProfile(event) {
  event.preventDefault();
  const error = validateProfileStep();
  if (error) return toast(error, "error");
  if (state.profileStep < 3) { state.profileStep += 1; render(); return; }
  const values = state.profileDraft;
  const payload = {
    age:profileNumber(values.age), weightKg:toKg(profileNumber(values.weight), values.weightUnit), weightUnit:values.weightUnit, heightCm:profileNumber(values.heightCm),
    hasTrainedBefore:values.hasTrainedBefore, trainingMonths:values.hasTrainedBefore ? Math.round(profileNumber(values.trainingYears)*12) : 0,
    rirFamiliarity:values.rirFamiliarity, primaryGoal:values.primaryGoal, daysPerWeek:profileNumber(values.daysPerWeek),
    sessionMinutes:profileNumber(values.sessionMinutes), equipment:values.equipment, sleepHours:profileNumber(values.sleepHours),
    hasLimitations:Boolean(values.limitationsNote.trim()), limitationsNote:values.limitationsNote.trim(),
  };
  try {
    const firstProfile = !state.profile;
    const { profile } = await api("/api/training-profile", { method:"PUT", body:JSON.stringify(payload) });
    state.profile = profile;
    convertTrainUnit(weightUnit());
    toast("Tu punto de partida quedó guardado.");
    if (firstProfile) startTutorial();
    else { state.profileEditing = false; state.profileDraft = profileDraft(); render(); }
  } catch (error) { toast(error.message,"error"); }
}

async function finishTutorial() {
  if (state.tutorialSnapshot) {
    state.tab = state.tutorialSnapshot.tab;
    state.train = state.tutorialSnapshot.train;
    state.tutorialSnapshot = null;
  }
  state.modal = null;
  state.tutorialStep = 0;
  render();
  try {
    const { profile } = await api("/api/training-profile", { method:"PATCH", body:JSON.stringify({ action:"complete_navigation_tutorial" }) });
    state.profile = profile;
  } catch { toast("No pudimos guardar que completaste la guía. Puedes retomarla desde tu perfil.", "error"); }
}

async function logout() {
  try { await api("/api/auth/logout", { method:"POST" }); } catch {}
  stopRest();
  state.user = null;
  state.profile = null;
  state.workouts = [];
  state.workoutsCursor = null;
  state.olderBests = {};
  state.gyms = [];
  state.gymId = null;
  state.gymMembers = emptyMembers();
  state.gymPanel = emptyPanel();
  state.gymRoutines = emptyRoutines();
  state.routineDraft = null;
  state.brandDraft = null;
  state.gymAssign = null;
  state.assignedRoutines = [];
  state.finance = emptyPanel();
  state.admin = emptyAdmin();
  state.tab = "dashboard";
  state.modal = null;
  state.authMode = "login";
  state.forgotSentTo = null;
  state.train = emptyTrain();
  render();
}

function showFatalRecovery(error) {
  console.error(error);
  document.documentElement.classList.remove("has-sheet");
  app.innerHTML = `<main class="auth-shell"><section class="auth-card">${brandLockup()}<p class="eyebrow">SETTA</p><h1>Necesitamos recargar la app.</h1><p class="muted">Tu entrenamiento en curso permanece guardado como borrador. Actualizaremos la interfaz sin borrar tus datos.</p><button id="recover-app" class="btn full">Actualizar SETTA</button></section></main>`;
  document.querySelector("#recover-app")?.addEventListener("click", async () => {
    try {
      const keys = await caches.keys();
      await Promise.all(keys.filter((key) => key.startsWith("setta-shell-")).map((key) => caches.delete(key)));
      const registration = await navigator.serviceWorker?.getRegistration();
      await registration?.update();
    } finally { location.reload(); }
  });
}

window.addEventListener("error", (event) => showFatalRecovery(event.error || event.message));
window.addEventListener("unhandledrejection", (event) => showFatalRecovery(event.reason));
window.addEventListener("keydown", (event) => {
  const dismissable = ["calendar", "calendar-day", "confirm-delete", "gym-create", "gym-member", "gym-leave", "gym-rotate", "gym-assign", "routine-delete"].includes(state.modal) || (state.modal === "profile" && state.profile && !state.profileEditing);
  if (event.key === "Escape" && state.modal === "gym-join") dismissGymJoin();
  if (event.key === "Escape" && dismissable) { state.modal = null; render(); }
  if (event.key === "Escape" && state.modal === "tutorial") finishTutorial();
});
let tutorialPositionFrame = 0;
function scheduleTutorialPosition() {
  if (state.modal !== "tutorial" || tutorialPositionFrame) return;
  tutorialPositionFrame = requestAnimationFrame(() => {
    tutorialPositionFrame = 0;
    positionTutorial();
  });
}
window.addEventListener("resize", scheduleTutorialPosition);
// Timers are throttled while the app is in the background; catch up on return.
document.addEventListener("visibilitychange", () => { if (!document.hidden) tickRest(); });
window.addEventListener("scroll", scheduleTutorialPosition, true);

window.addEventListener("focus", async () => {
  const registration = await navigator.serviceWorker?.getRegistration();
  registration?.update().catch(() => {});
});

function installAppGestureGuards() {
  const preventGesture = (event) => event.preventDefault();
  ["gesturestart", "gesturechange", "gestureend"].forEach((eventName) => {
    document.addEventListener(eventName, preventGesture, { passive: false });
  });
  document.addEventListener("touchmove", (event) => {
    if (event.touches.length > 1) event.preventDefault();
  }, { passive: false });
  window.addEventListener("wheel", (event) => {
    if (event.ctrlKey) event.preventDefault();
  }, { passive: false });
}

installAppGestureGuards();
boot();
