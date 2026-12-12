import { execFileSync } from "node:child_process";
import { cp, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.join(root, "generated-artifacts/hostinger-app");
const run = (args, env = {}) => execFileSync("pnpm", args, {
  cwd: root, stdio: "inherit", env: { ...process.env, ...env },
});
run(["run", "typecheck"]);
run(["--filter", "@workspace/billwise", "run", "build"], { PORT: "3000", BASE_PATH: "/" });
run(["--filter", "@workspace/api-server", "run", "build"]);
await mkdir(out, { recursive: true });
await cp(path.join(root, "artifacts/billwise/dist/public"), path.join(out, "public"), { recursive: true });
await cp(path.join(root, "artifacts/api-server/dist"), path.join(out, "dist"), { recursive: true });
await mkdir(path.join(out, "ops"), { recursive: true });
for (const name of ["backup.mjs", "restore.mjs", "backup-common.mjs", "cleanup-logos.mjs"]) {
  await cp(path.join(root, "hostinger", name), path.join(out, "ops", name));
}
await cp(path.join(root, "hostinger/schema.sql"), path.join(out, "schema.sql"));
await cp(path.join(root, "hostinger/product-catalog.sql"), path.join(out, "product-catalog.sql"));
await cp(path.join(root, "hostinger/pro-billing.sql"), path.join(out, "pro-billing.sql"));
await cp(path.join(root, "hostinger/cashfree-upgrade.sql"), path.join(out, "cashfree-upgrade.sql"));
await cp(path.join(root, "hostinger/subscription-billing.sql"), path.join(out, "subscription-billing.sql"));
await cp(path.join(root, "hostinger/admin-config.sql"), path.join(out, "admin-config.sql"));
await cp(path.join(root, "hostinger/referrals.sql"), path.join(out, "referrals.sql"));
await cp(path.join(root, "hostinger/trial-reminders.sql"), path.join(out, "trial-reminders.sql"));
await cp(path.join(root, "hostinger/pro-productivity-suite.sql"), path.join(out, "pro-productivity-suite.sql"));
await cp(path.join(root, "hostinger/README.md"), path.join(out, "README.md"));
const source = JSON.parse(await readFile(path.join(root, "artifacts/api-server/package.json"), "utf8"));
const workspace = JSON.parse(await readFile(path.join(root, "package.json"), "utf8"));
const deps = {};
// Remaining imports are bundled by esbuild; these are deliberately external.
for (const name of ["knex", "mysql2", "pg", "pino", "pino-pretty", "thread-stream", "sharp", "@google-cloud/storage", "google-auth-library"]) {
  if (source.dependencies[name] || source.devDependencies[name]) {
    deps[name] = source.dependencies[name] || source.devDependencies[name];
  }
}
await writeFile(path.join(out, "package.json"), JSON.stringify({
  name: "billwise-hostinger", version: "1.0.0", private: true, type: "module",
  engines: { node: ">=22" }, scripts: {
    start: "node dist/index.mjs", backup: "node ops/backup.mjs", "cleanup:logos": "node ops/cleanup-logos.mjs",
    "pro:reconcile": "node dist/reconcile-pro.mjs", "pro:check": "node dist/check-cashfree.mjs",
    "trials:remind": "node dist/send-trial-reminders.mjs",
  },
  dependencies: deps,
  // npm installs this standalone package without pnpm's workspace overrides.
  overrides: workspace.overrides,
}, null, 2));
process.stdout.write("Standalone upload prepared in generated-artifacts/hostinger-app\n");
