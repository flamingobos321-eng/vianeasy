import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_SERVER_PORT, resolveServerPort } from "./server-port";

test("server starts on the default port when the host omits PORT", () => {
  assert.equal(resolveServerPort(undefined), 3000);
  assert.equal(DEFAULT_SERVER_PORT, 3000);
});

test("a host-provided port takes precedence over the default", () => {
  for (const port of [1, 3000, 8080, 18375, 65535]) {
    assert.equal(resolveServerPort(String(port)), port);
  }
});

test("an explicitly invalid PORT fails instead of silently using the default", () => {
  for (const port of ["", " ", "0", "-1", "65536", "3000.5", "NaN", "Infinity", "abc"]) {
    assert.throws(() => resolveServerPort(port), /PORT must be an integer/);
  }
});
