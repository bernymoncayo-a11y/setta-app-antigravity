// Check: does the service worker still register, cache the shell and
// serve it offline when every asset carries the security headers?
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const APP = process.env.SETTA_URL || "http://127.0.0.1:8787/";
const PORT = 9347;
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

const profile = mkdtempSync(join(tmpdir(), "setta-sw-check-"));
const browser = spawn(browserPath, [
  "--headless=new", ...(process.platform === "linux" ? ["--no-sandbox"] : []), `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`,
  "--no-first-run", "--no-default-browser-check", "--disable-extensions", "about:blank",
], { stdio: "ignore" });

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let target;
for (let attempt = 0; attempt < 40 && !target; attempt += 1) {
  await sleep(250);
  try {
    const targets = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
    target = targets.find((item) => item.type === "page");
  } catch { /* browser still starting */ }
}
if (!target) throw new Error("could not reach the DevTools endpoint");

const socket = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
let nextId = 0;
const pending = new Map();
const messages = [];
socket.onmessage = (event) => {
  const data = JSON.parse(event.data);
  if (data.id && pending.has(data.id)) { pending.get(data.id)(data); pending.delete(data.id); }
  if (data.method === "Log.entryAdded") messages.push(`${data.params.entry.source}/${data.params.entry.level}: ${data.params.entry.text}`);
  if (data.method === "Runtime.consoleAPICalled") messages.push(`console.${data.params.type}: ${data.params.args.map((arg) => arg.value ?? arg.description).join(" ")}`);
};
const send = (method, params = {}) => new Promise((resolve) => {
  const id = (nextId += 1);
  pending.set(id, resolve);
  socket.send(JSON.stringify({ id, method, params }));
});
const evaluate = async (expression) => {
  const reply = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  if (reply.result?.exceptionDetails) throw new Error(JSON.stringify(reply.result.exceptionDetails.exception?.description ?? reply.result.exceptionDetails));
  return reply.result?.result?.value;
};

let failures = 0;
const expect = (label, ok, detail = "") => { if (!ok) failures += 1; console.log(`${ok ? "OK   " : "FALLA"} ${label}${detail ? ` -> ${detail}` : ""}`); };

try {
  await send("Runtime.enable");
  await send("Log.enable");
  await send("Page.enable");
  await send("Network.enable");

  await send("Page.navigate", { url: APP });
  await sleep(2500);
  const online = JSON.parse(await evaluate(`(async () => {
    const registration = await navigator.serviceWorker.ready;
    for (let i = 0; i < 40 && !navigator.serviceWorker.controller; i += 1) await new Promise((r) => setTimeout(r, 100));
    const keys = await caches.keys();
    const cached = keys.length ? (await (await caches.open(keys[0])).keys()).map((request) => new URL(request.url).pathname) : [];
    const sheet = [...document.styleSheets].some((item) => item.href && item.href.endsWith('/styles.css') && item.cssRules.length > 0);
    const tabs = document.querySelector('[style]');
    return JSON.stringify({ state: registration.active && registration.active.state, controlled: Boolean(navigator.serviceWorker.controller), keys, cached, sheet, inlineApplied: tabs ? tabs.style.length > 0 : null, rendered: document.querySelector('#app').children.length > 0 });
  })()`));
  expect("service worker activo", online.state === "activated", online.state);
  expect("la pagina queda controlada por el service worker", online.controlled);
  expect("cache del shell creada", online.keys.length === 1 && online.cached.includes("/app.js") && online.cached.includes("/styles.css"), `${online.keys.join(",")} [${online.cached.join(" ")}]`);
  expect("styles.css cargado bajo style-src-elem 'self'", online.sheet);
  expect("atributos style aplicados", online.inlineApplied === true);
  expect("app renderizada", online.rendered);

  // Second load goes through the service worker (network first for document, JS and CSS).
  await send("Page.reload");
  await sleep(2500);
  const viaWorker = JSON.parse(await evaluate(`(async () => {
    const doc = await fetch('/', { cache: 'no-store' });
    const tabs = document.querySelector('[style]');
    return JSON.stringify({ controlled: Boolean(navigator.serviceWorker.controller), csp: doc.headers.get('content-security-policy'), frame: doc.headers.get('x-frame-options'), inlineApplied: tabs ? tabs.style.length > 0 : null, rendered: document.querySelector('#app').children.length > 0 });
  })()`));
  expect("recarga a traves del service worker", viaWorker.controlled && viaWorker.rendered && viaWorker.inlineApplied === true);
  expect("el documento servido por el service worker conserva CSP y X-Frame-Options", Boolean(viaWorker.csp) && viaWorker.frame === "DENY", viaWorker.frame);

  await send("Network.emulateNetworkConditions", { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  await send("Page.reload");
  await sleep(2500);
  const offline = JSON.parse(await evaluate(`(async () => {
    const tabs = document.querySelector('[style]');
    const sheet = [...document.styleSheets].some((item) => item.href && item.href.endsWith('/styles.css') && item.cssRules.length > 0);
    return JSON.stringify({ title: document.title, rendered: document.querySelector('#app').children.length > 0, sheet, inlineApplied: tabs ? tabs.style.length > 0 : null });
  })()`));
  expect("sin red: el shell carga desde cache", offline.rendered && offline.sheet && offline.inlineApplied === true, offline.title);

  const violations = messages.filter((text) => /Content Security Policy|Refused to/i.test(text));
  expect("sin violaciones de CSP en consola", violations.length === 0, violations.join(" || "));
  const swErrors = messages.filter((text) => /ServiceWorker|service worker/i.test(text));
  expect("sin errores de service worker", swErrors.length === 0, swErrors.join(" || "));
} finally {
  socket.close();
  browser.kill();
}
console.log(failures ? `RESULTADO: ${failures} comprobacion(es) fallan` : "RESULTADO: todas las comprobaciones pasan");
process.exit(failures ? 1 : 0);
