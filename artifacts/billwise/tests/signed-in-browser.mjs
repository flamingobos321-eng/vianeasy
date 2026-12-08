// Automated signed-in browser verification at desktop (1440px) and mobile (390px) viewports.
// Uses a temporary isolated Clerk user + sign-in ticket (never bypasses Clerk auth or touches real data).
// Cleans up both PostgreSQL test records and the temporary Clerk user in finally.
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const origin = process.argv[2] || "http://127.0.0.1:3000";
const base = origin.replace(/\/$/, "");
const clerkSecret = process.env.CLERK_SECRET_KEY;
const databaseUrl = process.env.DATABASE_URL;
if (!clerkSecret) throw new Error("CLERK_SECRET_KEY is required.");
if (!databaseUrl) throw new Error("DATABASE_URL is required for test fixture cleanup.");

async function clerkApi(path, init = {}) {
  const res = await fetch(`https://api.clerk.com/v1${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${clerkSecret}`,
      "Content-Type": "application/json",
      ...(init.headers || {}),
    },
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Clerk API ${path} failed (${res.status}): ${text}`);
  return text ? JSON.parse(text) : null;
}

const runId = randomUUID().slice(0, 8);
const testEmail = `vianeasy-e2e-${runId}+clerk_test@example.com`;
const testPassword = `VianE2e!${runId}9xQ`;
let clerkUserId = null;

const profile = await mkdtemp(join(tmpdir(), "vianeasy-e2e-"));
const port = await new Promise((resolve) => {
  const server = createServer();
  server.listen(0, "127.0.0.1", () => {
    const address = server.address();
    server.close(() => resolve(address.port));
  });
});

let browser;
let socket;

try {
  // 1. Provision isolated temporary Clerk user + one-time sign-in ticket
  const user = await clerkApi("/users", {
    method: "POST",
    body: JSON.stringify({
      email_address: [testEmail],
      password: testPassword,
      first_name: "E2E",
      last_name: "Tester",
      skip_password_checks: true,
    }),
  });
  clerkUserId = user.id;
  const signInToken = await clerkApi("/sign_in_tokens", {
    method: "POST",
    body: JSON.stringify({ user_id: clerkUserId, expires_in_seconds: 300 }),
  });
  assert.ok(signInToken.token, "Clerk sign-in token was not returned");
  console.log(`Provisioned isolated Clerk test user ${clerkUserId}`);

  // 2. Launch headless Chromium via CDP
  browser = spawn("chromium", [
    "--headless", "--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage",
    `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "about:blank",
  ], { stdio: "ignore" });

  let target;
  for (let i = 0; i < 60; i++) {
    try {
      const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      target = targets.find((entry) => entry.type === "page");
      if (target) break;
    } catch { /* Browser is still starting */ }
    await delay(100);
  }
  assert.ok(target, "Chromium did not start");

  socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.addEventListener("open", resolve, { once: true });
    socket.addEventListener("error", reject, { once: true });
  });

  let seq = 0;
  const pending = new Map();
  const pageErrors = [];
  const failedApiResponses = [];
  socket.addEventListener("message", ({ data }) => {
    const message = JSON.parse(data);
    if (message.method === "Runtime.exceptionThrown") {
      pageErrors.push(message.params?.exceptionDetails?.text || "Runtime exception");
    }
    if (message.method === "Network.responseReceived") {
      const { url, status } = message.params.response;
      if (url.startsWith(`${base}/api/`) && status >= 400) {
        failedApiResponses.push(`${status} ${url}`);
      }
    }
    if (message.id) pending.get(message.id)?.(message);
  });

  const call = (method, params = {}) => new Promise((resolve, reject) => {
    const next = ++seq;
    const timeout = setTimeout(() => { pending.delete(next); reject(new Error(`${method} timed out`)); }, 20000);
    pending.set(next, (result) => {
      clearTimeout(timeout);
      pending.delete(next);
      result.error ? reject(new Error(JSON.stringify(result.error))) : resolve(result.result);
    });
    socket.send(JSON.stringify({ id: next, method, params }));
  });

  const evaluate = async (expression) => {
    const result = await call("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    assert.ok(!result.exceptionDetails, `JS eval failed: ${JSON.stringify(result.exceptionDetails)}`);
    return result.result.value;
  };

  const waitFor = async (expression, label = expression, maxMs = 20000) => {
    const start = Date.now();
    while (Date.now() - start < maxMs) {
      if (await evaluate(expression)) return;
      await delay(120);
    }
    const diag = await evaluate(`({ href: location.href, title: document.title, snippet: document.body?.innerText?.slice(0, 300) })`);
    throw new Error(`Timed out waiting for ${label}. State: ${JSON.stringify(diag)}`);
  };

  let expectedViewportWidth = 1440;
  const setViewport = async (width, height, mobile = false) => {
    expectedViewportWidth = width;
    await call("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile });
    await delay(150);
  };

  const setInput = async (selector, value) => {
    await waitFor(`!!document.querySelector(${JSON.stringify(selector)})`, `selector ${selector}`);
    await evaluate(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      el.focus();
      const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, ${JSON.stringify(String(value))});
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    })()`);
  };

  const click = async (selector) => {
    await waitFor(`!!document.querySelector(${JSON.stringify(selector)})`, `click ${selector}`);
    await evaluate(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      el.scrollIntoView({ block: 'center', inline: 'nearest' });
      el.click();
    })()`);
  };

  const selectOption = async (triggerSelector, optionTextSubstring) => {
    await click(triggerSelector);
    await waitFor(`document.querySelectorAll('[role="option"]').length > 0`, `options for ${triggerSelector}`);
    const picked = await evaluate(`(() => {
      const opts = [...document.querySelectorAll('[role="option"]')];
      const match = opts.find((o) => o.textContent.includes(${JSON.stringify(optionTextSubstring)}));
      if (!match) return null;
      match.click();
      return match.textContent.trim();
    })()`);
    assert.ok(picked, `Could not find option containing "${optionTextSubstring}" in ${triggerSelector}`);
    await delay(100);
  };

  const assertNoOverflow = async (label) => {
    await delay(150);
    const metrics = await evaluate(`({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      href: location.pathname
    })`);
    assert.equal(
      metrics.innerWidth,
      expectedViewportWidth,
      `Viewport zoomed out on ${label} (${metrics.href}): innerWidth=${metrics.innerWidth}, expected=${expectedViewportWidth}`,
    );
    assert.ok(
      metrics.scrollWidth <= expectedViewportWidth + 1,
      `Horizontal overflow on ${label} (${metrics.href}): scrollWidth=${metrics.scrollWidth} > expectedWidth=${expectedViewportWidth}`,
    );
    console.log(`PASS layout (${metrics.innerWidth}px): ${label} [${metrics.href}]`);
  };

  await call("Network.enable");
  await call("Runtime.enable");
  await call("Page.enable");
  await setViewport(1440, 900, false);

  // 3. Real Clerk sign-in via ticket on /sign-in
  await call("Page.navigate", { url: `${base}/sign-in?__clerk_ticket=${encodeURIComponent(signInToken.token)}` });
  await waitFor(`location.pathname.endsWith('/onboarding') && !!document.querySelector('[data-testid="input-business-name"]')`, "onboarding page after Clerk sign-in", 30000);
  console.log("PASS real Clerk sign-in -> /onboarding");

  // 4. Complete onboarding
  await setInput('[data-testid="input-business-name"]', "ABC E2E Traders");
  await selectOption('[data-testid="select-business-state"]', "27 · Maharashtra");
  await setInput('[data-testid="input-business-gstin"]', "27AABCU9603R1ZM");
  await setInput('[data-testid="input-business-address"]', "101 Market Road, Pune 411001");
  await click('[data-testid="button-save-business"]');
  await waitFor(`location.pathname.endsWith('/dashboard') && !!document.querySelector('[data-testid="text-business-name"]')`, "dashboard after onboarding");
  await assertNoOverflow("Desktop Dashboard");

  // 5. Desktop (1440px): Customers create & edit
  await click('[data-testid="link-nav-customers"]');
  await waitFor(`location.pathname.endsWith('/customers') && !!document.querySelector('[data-testid="button-new-customer"]')`, "customers page");
  await click('[data-testid="button-new-customer"]');
  await setInput('[data-testid="input-customer-name"]', "ABC Buyer Pvt Ltd");
  await setInput('[data-testid="input-customer-phone"]', "9876543210");
  await setInput('[data-testid="input-customer-gstin"]', "27AADCB2230M1Z2");
  await selectOption('[data-testid="select-customer-state"]', "27 · Maharashtra");
  await setInput('[data-testid="input-customer-address"]', "202 Industrial Park, Mumbai 400001");
  await click('[data-testid="button-save-customer"]');
  await waitFor(`document.body.innerText.includes('ABC Buyer Pvt Ltd')`, "created customer row");
  await assertNoOverflow("Desktop Customers");

  // Edit customer
  await click('[data-testid^="button-edit-customer-"]');
  await setInput('[data-testid="input-customer-phone"]', "9876501234");
  await click('[data-testid="button-save-customer"]');
  await waitFor(`document.body.innerText.includes('9876501234')`, "updated customer phone");
  console.log("PASS Desktop create + edit customer");

  // 6. Desktop (1440px): Create invoice
  await click('[data-testid="link-new-invoice"]');
  await waitFor(`location.pathname.includes('/documents/new') && !!document.querySelector('[data-testid="select-customer"]')`, "new invoice form");
  await selectOption('[data-testid="select-customer"]', "ABC Buyer Pvt Ltd");
  await setInput('[data-testid="input-item-name-0"]', "Consulting Kit");
  await setInput('[data-testid="input-item-hsn-0"]', "9983");
  await setInput('[data-testid="input-item-unit-0"]', "NOS");
  await setInput('[data-testid="input-item-qty-0"]', "2");
  await setInput('[data-testid="input-item-rate-0"]', "500");
  await assertNoOverflow("Desktop New Invoice Editor");
  await click('[data-testid="button-save-document"]');
  await waitFor(`/\\/documents\\/[^/]+$/.test(location.pathname) && !!document.querySelector('[data-testid="doc-paper"]')`, "invoice detail page");
  const invoicePath = await evaluate("location.pathname");
  const invTotals = await evaluate(`({
    number: document.querySelector('[data-testid="text-doc-number"]')?.textContent,
    total: document.querySelector('[data-testid="text-doc-total"]')?.textContent,
    balance: document.querySelector('[data-testid="text-doc-balance"]')?.textContent,
  })`);
  assert.equal(invTotals.number, "INV-0001");
  assert.ok(invTotals.total.includes("1,180.00"), `Unexpected invoice total: ${invTotals.total}`);
  await assertNoOverflow("Desktop Invoice Detail");

  // 7. Desktop (1440px): Record partial payment
  await click('[data-testid="button-record-payment"]');
  await setInput('[data-testid="input-payment-amount"]', "500");
  await click('[data-testid="button-save-payment"]');
  await waitFor(`document.querySelector('[data-testid="text-doc-balance"]')?.textContent?.includes('680.00')`, "updated invoice balance after payment");
  console.log("PASS Desktop record payment (balance ₹680.00)");

  // 8. Desktop (1440px): Print preview check
  await call("Emulation.setEmulatedMedia", { media: "print" });
  await delay(150);
  const desktopPrint = await evaluate(`({
    paperVisible: getComputedStyle(document.querySelector('[data-testid="doc-paper"]')).display !== 'none',
    noPrintHidden: [...document.querySelectorAll('.no-print')].every((el) => getComputedStyle(el).display === 'none'),
    overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
  })`);
  assert.ok(desktopPrint.paperVisible, "DocumentPaper must be visible in print preview");
  assert.ok(desktopPrint.noPrintHidden, "All .no-print chrome must be hidden in print preview");
  assert.ok(!desktopPrint.overflow, "Print preview must not overflow horizontally");
  await call("Emulation.setEmulatedMedia", { media: "screen" });
  console.log("PASS Desktop print preview");

  // 9. Desktop (1440px): Create quotation
  await call("Page.navigate", { url: `${base}/documents/new?kind=quotation` });
  await waitFor(`location.pathname.includes('/documents/new') && !!document.querySelector('[data-testid="select-customer"]')`, "new quotation form");
  await selectOption('[data-testid="select-customer"]', "ABC Buyer Pvt Ltd");
  await setInput('[data-testid="input-item-name-0"]', "Design Retainer");
  await setInput('[data-testid="input-item-qty-0"]', "1");
  await setInput('[data-testid="input-item-rate-0"]', "1000");
  await click('[data-testid="button-save-document"]');
  await waitFor(`/\\/documents\\/[^/]+$/.test(location.pathname) && document.querySelector('[data-testid="text-doc-number"]')?.textContent === 'QT-0001'`, "quotation detail page");
  console.log("PASS Desktop create quotation (QT-0001)");

  // 10. Desktop (1440px): Collections & Reports
  await click('[data-testid="link-nav-collections"]');
  await waitFor(`location.pathname.endsWith('/collections') && document.body.innerText.includes('INV-0001')`, "collections page");
  await assertNoOverflow("Desktop Collections");

  await click('[data-testid="link-nav-reports"]');
  await waitFor(`location.pathname.endsWith('/reports') && document.body.innerText.includes('INV-0001')`, "reports page");
  await assertNoOverflow("Desktop Reports");

  // 11. Mobile (390px): Verify every signed-in billing screen + dialogs + print preview
  await setViewport(390, 844, true);

  for (const [path, check, label] of [
    ["/dashboard", "document.body.innerText.includes('ABC E2E Traders') || document.body.innerText.includes('Dashboard')", "Mobile Dashboard"],
    ["/customers", "document.body.innerText.includes('ABC Buyer Pvt Ltd')", "Mobile Customers"],
    ["/documents/new?kind=invoice", "!!document.querySelector('[data-testid=\"select-customer\"]')", "Mobile New Invoice Editor"],
    [invoicePath, "!!document.querySelector('[data-testid=\"doc-paper\"]')", "Mobile Invoice Detail"],
    ["/collections", "document.body.innerText.includes('INV-0001')", "Mobile Collections"],
    ["/reports", "document.body.innerText.includes('INV-0001')", "Mobile Reports"],
  ]) {
    await call("Page.navigate", { url: `${base}${path}` });
    await waitFor(check, label);
    await assertNoOverflow(label);
  }

  // Mobile dialog + print preview checks on invoice detail
  await call("Page.navigate", { url: `${base}${invoicePath}` });
  await waitFor(`!!document.querySelector('[data-testid="button-record-payment"]')`, "mobile invoice record payment button");
  await click('[data-testid="button-record-payment"]');
  await waitFor(`!!document.querySelector('[data-testid="input-payment-amount"]')`, "mobile payment dialog");
  await delay(300);
  const dialogFits = await evaluate(`(() => {
    const dlg = document.querySelector('[role="dialog"]');
    const rect = dlg.getBoundingClientRect();
    return { width: rect.width, left: rect.left, right: rect.right, innerWidth: window.innerWidth };
  })()`);
  assert.ok(dialogFits.right <= dialogFits.innerWidth + 1 && dialogFits.left >= -1, `Mobile payment dialog overflows: ${JSON.stringify(dialogFits)}`);
  await call("Emulation.setEmulatedMedia", { media: "print" });
  await delay(150);
  const mobilePrint = await evaluate(`({
    paperVisible: getComputedStyle(document.querySelector('[data-testid="doc-paper"]')).display !== 'none',
    noPrintHidden: [...document.querySelectorAll('.no-print')].every((el) => getComputedStyle(el).display === 'none'),
  })`);
  assert.ok(mobilePrint.paperVisible && mobilePrint.noPrintHidden, "Mobile print preview failed");
  await call("Emulation.setEmulatedMedia", { media: "screen" });
  console.log("PASS Mobile dialog fit + print preview");

  assert.deepEqual(pageErrors, [], `Uncaught page errors: ${pageErrors.join("; ")}`);
  assert.deepEqual(failedApiResponses, [], `Failed API responses: ${failedApiResponses.join("; ")}`);
  console.log("ALL SIGNED-IN DESKTOP (1440px) AND MOBILE (390px) CHECKS PASSED!");
} finally {
  socket?.close();
  if (browser) {
    browser.kill("SIGTERM");
    await new Promise((resolve) => browser.once("exit", resolve));
  }
  await rm(profile, { recursive: true, force: true });

  if (clerkUserId) {
    try {
      const cleanupSql = `
        WITH b AS (SELECT id FROM bw_businesses WHERE owner_id = '${clerkUserId.replace(/'/g, "''")}')
        DELETE FROM bw_activity WHERE business_id IN (SELECT id FROM b);
        WITH b AS (SELECT id FROM bw_businesses WHERE owner_id = '${clerkUserId.replace(/'/g, "''")}')
        DELETE FROM bw_payments WHERE business_id IN (SELECT id FROM b);
        WITH b AS (SELECT id FROM bw_businesses WHERE owner_id = '${clerkUserId.replace(/'/g, "''")}')
        DELETE FROM bw_documents WHERE business_id IN (SELECT id FROM b);
        WITH b AS (SELECT id FROM bw_businesses WHERE owner_id = '${clerkUserId.replace(/'/g, "''")}')
        DELETE FROM bw_customers WHERE business_id IN (SELECT id FROM b);
        WITH b AS (SELECT id FROM bw_businesses WHERE owner_id = '${clerkUserId.replace(/'/g, "''")}')
        DELETE FROM bw_products WHERE business_id IN (SELECT id FROM b);
        DELETE FROM bw_businesses WHERE owner_id = '${clerkUserId.replace(/'/g, "''")}';
      `;
      execFileSync("psql", [databaseUrl, "-v", "ON_ERROR_STOP=1", "-c", cleanupSql], { stdio: "pipe" });
      console.log(`Cleaned up DB fixtures for ${clerkUserId}`);
    } catch (e) {
      console.error("DB cleanup warning:", e.message);
    }
    try {
      await clerkApi(`/users/${clerkUserId}`, { method: "DELETE" });
      console.log(`Deleted temporary Clerk user ${clerkUserId}`);
    } catch (e) {
      console.error("Clerk user cleanup warning:", e.message);
    }
  }
}
