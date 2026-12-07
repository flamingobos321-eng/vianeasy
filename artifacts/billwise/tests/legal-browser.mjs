// Optional rendered regression check against a running local app.
// Requires Chromium on PATH; creates no account and changes no business data.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { createServer } from "node:net";

const origin = process.argv[2];
if (!origin) throw new Error("Pass the running app URL, including its base path.");
const base = origin.replace(/\/$/, "");
const profile = await mkdtemp(join(tmpdir(), "vianeasy-legal-"));
const port = await new Promise((resolve) => {
  const server = createServer();
  server.listen(0, "127.0.0.1", () => {
    const address = server.address();
    server.close(() => resolve(address.port));
  });
});
const browser = spawn("chromium", [
  "--headless", "--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage",
  `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "about:blank",
], { stdio: "ignore" });
let socket;
try {
  let target;
  for (let i = 0; i < 60; i++) {
    try {
      const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      target = targets.find((entry) => entry.type === "page");
      if (target) break;
    } catch { /* Browser is still starting. */ }
    await delay(100);
  }
  assert.ok(target, "Chromium did not start");
  socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.addEventListener("open", resolve, { once: true });
    socket.addEventListener("error", reject, { once: true });
  });
  let id = 0;
  const pending = new Map();
  const workspaceRequests = [];
  socket.addEventListener("message", ({ data }) => {
    const message = JSON.parse(data);
    if (message.method === "Network.requestWillBeSent" && /\/api\/workspace(?:\?|$)/.test(message.params.request.url)) {
      workspaceRequests.push(message.params.request.url);
    }
    if (message.id) pending.get(message.id)?.(message);
  });
  const call = (method, params = {}) => new Promise((resolve, reject) => {
    const next = ++id;
    const timeout = setTimeout(() => { pending.delete(next); reject(new Error(`${method} timed out`)); }, 15000);
    pending.set(next, (result) => {
      clearTimeout(timeout);
      pending.delete(next);
      result.error ? reject(new Error(JSON.stringify(result.error))) : resolve(result.result);
    });
    socket.send(JSON.stringify({ id: next, method, params }));
  });
  const evaluate = async (expression) => {
    const result = await call("Runtime.evaluate", { expression, returnByValue: true });
    assert.ok(!result.exceptionDetails, JSON.stringify(result.exceptionDetails));
    return result.result.value;
  };
  const waitFor = async (expression) => {
    for (let i = 0; i < 100; i++) {
      if (await evaluate(expression)) return;
      await delay(100);
    }
    throw new Error(`Page did not settle: ${expression}`);
  };
  await call("Network.enable");
  const pages = [
    ["/privacy-policy", "Privacy Policy"],
    ["/terms-of-service", "Terms of Service"],
    ["/cancellation-refund-policy", "Cancellation & Refund Policy"],
    ["/contact", "Contact"],
  ];
  for (const width of [390, 1440]) {
    await call("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: false });
    for (const [path, title] of pages) {
      await call("Page.navigate", { url: `${base}${path}` });
      await waitFor(`document.title === ${JSON.stringify(`${title} — VianEasy`)} && !!document.querySelector('address')`);
      const state = await evaluate(`({
        text: document.body.innerText,
        mail: document.querySelector('address a').getAttribute('href'),
        links: [...document.querySelectorAll('nav a')].map(a => a.getAttribute('href')),
        overflow: document.documentElement.scrollWidth > window.innerWidth,
        title: document.querySelector('h1').textContent
      })`);
      assert.equal(state.title, title);
      assert.equal(state.mail, "mailto:hello@viantechnovations.com");
      assert.ok(state.text.includes("VIAN TECHNOVATIONS LLP"));
      assert.ok(state.text.includes("A-1103, Aksha Ambar, Moshi-Alandi Road, Dudulgaon, Pimpri-Chinchwad, Pune 413105"));
      assert.ok(!state.overflow, `${path} overflowed at ${width}px`);
      assert.doesNotMatch(state.text, /\bphone\b|\btelephone\b|\bdraft\b|placeholder|lorem ipsum/i);
      for (const [legalPath] of pages) assert.ok(state.links.some((link) => link.endsWith(legalPath)));
      await call("Page.reload");
      await waitFor(`document.title === ${JSON.stringify(`${title} — VianEasy`)} && !!document.querySelector('address')`);
      console.log(`PASS direct load + refresh + details + navigation: ${path} at ${width}px`);
    }
  }
  // The public routes must never initiate an authenticated workspace request.
  assert.deepEqual(workspaceRequests, []);
  await evaluate("document.querySelector('[data-testid=\"link-privacy-policy\"]').click()");
  await waitFor("document.title === 'Privacy Policy — VianEasy'");
  await evaluate("document.querySelector('[data-testid=\"link-return-home\"]').click()");
  await waitFor("!!document.querySelector('[data-testid=\"link-sign-in\"]')");
  assert.equal(await evaluate("document.querySelectorAll('nav[aria-label=\"Legal and support pages\"] a').length"), 4);
  for (const path of ["/sign-in", "/sign-up"]) {
    await call("Page.navigate", { url: `${base}${path}` });
    await waitFor("document.querySelectorAll('nav[aria-label=\"Legal and support pages\"] a').length === 4");
    console.log(`PASS authentication legal links: ${path}`);
  }
  console.log("PASS public routes made no workspace requests; cross-links and home return worked.");
  console.log("Signed-in session access is not exercised by this signed-out check.");
} finally {
  socket?.close();
  browser.kill("SIGTERM");
  await new Promise((resolve) => browser.once("exit", resolve));
  await rm(profile, { recursive: true, force: true });
}
