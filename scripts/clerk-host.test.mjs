import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";
import { canonicalClerkHost as browserHost } from "../artifacts/billwise/src/lib/clerk-host.ts";
import { canonicalClerkHost as serverHost } from "../artifacts/api-server/src/lib/clerk-host.ts";

const apiRequire = createRequire(new URL("../artifacts/api-server/package.json", import.meta.url));
const { buildPublishableKey, parsePublishableKey, publishableKeyFromHost } = apiRequire("@clerk/shared/keys");
const browserRequire = createRequire(new URL("../artifacts/billwise/package.json", import.meta.url));
const { publishableKeyFromHost: browserKeyFromHost } = browserRequire("@clerk/react/internal");
const liveKey = buildPublishableKey("clerk.vianeasy.com");
const devKey = buildPublishableKey("example-test-12.clerk.accounts.dev");

for (const [name, canonicalHost, keyFromHost] of [
  ["browser", browserHost, browserKeyFromHost],
  ["server", serverHost, publishableKeyFromHost],
]) {
  test(`${name}: apex and www use the configured Clerk frontend API`, () => {
    for (const host of ["vianeasy.com", "www.vianeasy.com", "WWW.VIANEASY.COM", "www.vianeasy.com:443"]) {
      const key = keyFromHost(canonicalHost(host), liveKey);
      assert.equal(parsePublishableKey(key).frontendApi, "clerk.vianeasy.com");
    }
  });

  test(`${name}: development keys and other managed domains are unchanged`, () => {
    for (const host of ["localhost", "localhost:3000", "preview.replit.dev", "app.replit.app", "www.example.com"]) {
      assert.equal(canonicalHost(host), host);
      assert.equal(keyFromHost(canonicalHost(host), devKey), devKey);
      assert.equal(
        keyFromHost(canonicalHost(host), liveKey),
        keyFromHost(host, liveKey),
      );
    }
  });

  test(`${name}: lookalike hosts are not treated as the VianEasy alias`, () => {
    for (const host of ["www.vianeasy.com.example.org", "www.vianeasy.com.evil:443", "www.vianeasy.com@evil.example"]) {
      assert.equal(canonicalHost(host), host);
    }
  });
}
