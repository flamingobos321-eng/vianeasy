import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import test from "node:test";

const root = new URL("../", import.meta.url);
const requireFrom = (manifest) => createRequire(new URL(manifest, root));
const apiRequire = requireFrom("artifacts/api-server/package.json");
const specRequire = requireFrom("lib/api-spec/package.json");
const webRequire = requireFrom("artifacts/billwise/package.json");

test("the lockfile excludes all reported vulnerable versions", async () => {
  const lock = await readFile(new URL("pnpm-lock.yaml", root), "utf8");
  for (const dependency of [
    "cross-spawn@7.0.6",
    "uuid@9.0.1",
    "postcss-selector-parser@6.0.10",
  ]) {
    assert.ok(!lock.includes(dependency), `${dependency} must not be installed`);
  }
});

test("Google request libraries can require patched UUID and generate valid IDs", () => {
  const storageRequire = createRequire(apiRequire.resolve("@google-cloud/storage"));
  for (const name of ["gaxios", "teeny-request"]) {
    const requestRequire = createRequire(storageRequire.resolve(name));
    const uuid = requestRequire("uuid");
    assert.ok(uuid.validate(uuid.v4()));
    for (const fn of [uuid.v3, uuid.v5]) {
      assert.throws(
        () => fn("test", uuid.v5.DNS, new Uint8Array(8), 4),
        RangeError,
      );
    }
  }
});

test("the code generator's process runner preserves argument boundaries", () => {
  const orvalRequire = createRequire(specRequire.resolve("orval"));
  const execaRequire = createRequire(orvalRequire.resolve("execa"));
  const spawn = execaRequire("cross-spawn");
  const args = ["space separated", 'quotes"and\\slashes', "&literal"];
  const result = spawn.sync(process.execPath, [
    "-e", "process.stdout.write(JSON.stringify(process.argv.slice(1)))", "--", ...args,
  ], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), args);
});

test("typography can parse selectors with the patched parser", () => {
  const typographyRequire = createRequire(webRequire.resolve("@tailwindcss/typography"));
  const parser = typographyRequire("postcss-selector-parser");
  const selector = ".prose :where(p):not(:where([class~=\"not-prose\"] *))";
  assert.equal(parser().processSync(selector), selector);
  const flat = ".a".repeat(20_000);
  assert.equal(parser().processSync(flat), flat);
});

test("the standalone npm override matches the workspace UUID fix", async () => {
  const manifest = JSON.parse(await readFile(new URL("package.json", root), "utf8"));
  const workspace = await readFile(new URL("pnpm-workspace.yaml", root), "utf8");
  assert.equal(manifest.overrides["uuid@^9"], "^11.1.1");
  assert.ok(workspace.includes(`uuid@^9: ${manifest.overrides["uuid@^9"]}`));
});
