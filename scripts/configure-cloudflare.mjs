import { readFile, writeFile } from "node:fs/promises";

const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
const apiToken = process.env.CLOUDFLARE_API_TOKEN;
const databaseName = "setta-antigravity";
const workersSubdomain = "setta-bernymoncayo";
const configPath = new URL("../wrangler.jsonc", import.meta.url);

if (!accountId || !apiToken) {
  throw new Error(
    "CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN are required."
  );
}

const apiBase = "https://api.cloudflare.com/client/v4";
const headers = {
  Authorization: `Bearer ${apiToken}`,
  "Content-Type": "application/json",
};

async function cloudflare(path = "", options = {}) {
  const response = await fetch(`${apiBase}${path}`, {
    ...options,
    headers: { ...headers, ...options.headers },
  });
  const body = await response.json();

  if (!response.ok || body.success === false) {
    const details = JSON.stringify(body.errors ?? body);
    throw new Error(`Cloudflare API request failed: ${details}`);
  }

  return body.result;
}

try {
  await cloudflare(`/accounts/${accountId}/workers/subdomain`, {
    method: "PUT",
    body: JSON.stringify({ subdomain: workersSubdomain }),
  });
  console.log(`Configured workers.dev subdomain ${workersSubdomain}.`);
} catch (error) {
  if (!String(error).includes('"code":10036')) throw error;
  console.log("Using the existing workers.dev subdomain.");
}

const d1Path = `/accounts/${accountId}/d1/database`;
const databases = await cloudflare(
  `${d1Path}?name=${encodeURIComponent(databaseName)}`
);
let database = databases.find((item) => item.name === databaseName);

if (!database) {
  database = await cloudflare(d1Path, {
    method: "POST",
    body: JSON.stringify({ name: databaseName }),
  });
  console.log(`Created D1 database ${databaseName}.`);
} else {
  console.log(`Using existing D1 database ${databaseName}.`);
}

const databaseId = database.uuid ?? database.id;
if (!databaseId) {
  throw new Error("Cloudflare did not return a D1 database ID.");
}

const config = JSON.parse(await readFile(configPath, "utf8"));
const binding = config.d1_databases?.find(
  (item) => item.binding === "SETTA_DB"
);

if (!binding) {
  throw new Error("SETTA_DB binding is missing from wrangler.jsonc.");
}

binding.database_name = databaseName;
binding.database_id = databaseId;

await writeFile(configPath, `${JSON.stringify(config, null, 2)}\n`);
console.log("Configured SETTA_DB for deployment.");
