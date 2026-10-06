// Check of public/exercises.json: valid groups, unique slugs and no label
// that normalizes to the same key for two different exercises.
import { readFileSync } from "node:fs";

const catalog = JSON.parse(readFileSync(new URL("../../public/exercises.json", import.meta.url), "utf8"));
const groups = ["Pecho", "Espalda", "Piernas", "Hombros", "Bíceps", "Tríceps", "Glúteos", "Core", "Cuerpo completo"];

function exerciseKey(value) {
  return String(value || "")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .filter((word) => word && !["de", "del", "con", "en", "la", "el", "los", "las", "a", "al", "para", "por", "y"].includes(word))
    .map((word) => (word.length <= 3 ? word : /[nlrd]es$/.test(word) ? word.slice(0, -2) : word.endsWith("s") ? word.slice(0, -1) : word))
    .join(" ");
}

const problems = [];
const slugs = new Set();
const keys = new Map();
for (const item of catalog) {
  if (slugs.has(item.slug)) problems.push(`slug repetido: ${item.slug}`);
  slugs.add(item.slug);
  if (!/^[a-z0-9-]+$/.test(item.slug)) problems.push(`slug invalido: ${item.slug}`);
  if (!groups.includes(item.group)) problems.push(`grupo invalido en ${item.slug}: ${item.group}`);
  for (const label of [item.name, ...item.aliases]) {
    const key = exerciseKey(label);
    if (!key) problems.push(`etiqueta vacia en ${item.slug}: "${label}"`);
    else if (keys.has(key) && keys.get(key) !== item.slug) problems.push(`"${label}" (${key}) choca: ${keys.get(key)} y ${item.slug}`);
    else keys.set(key, item.slug);
  }
}

const byGroup = {};
for (const item of catalog) byGroup[item.group] = (byGroup[item.group] || 0) + 1;
console.log(`${catalog.length} ejercicios, ${keys.size} etiquetas`, byGroup);
const probes = ["Press banca", "press de banca", "PRESS BANCA", "Elevaciones laterales", "elevación lateral", "Sentadillas", "curl con mancuerna", "Jalones al pecho", "Fondos", "Press de hombro", "Tríceps en polea", "Leg press", "peso muerto rumano", "Remo raro inventado"];
for (const probe of probes) console.log(`  ${probe.padEnd(26)} -> ${keys.get(exerciseKey(probe)) || "(sin coincidencia)"}`);
console.log(problems.length ? problems.join("\n") : "sin problemas");
process.exit(problems.length ? 1 : 0);
