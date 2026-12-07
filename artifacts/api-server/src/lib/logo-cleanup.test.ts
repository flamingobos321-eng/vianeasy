import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, readFile, rm, symlink, utimes } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import { ObjectStorageService, objectStorageClient } from "./objectStorage";
import {
  cleanupHostedLogoUploads, cleanupCloudLogoUploads, expiredStagingObject, reclaimStagingObjects,
  LOGO_STAGING_RETENTION_MS, type StagingObject,
} from "./logo-cleanup";

const id = "1".repeat(32);
test("cloud adapter lists only logo staging and deletes the exact expired generation", async () => {
  const now = Date.now();
  const old = new Date(now - LOGO_STAGING_RETENTION_MS - 1).toISOString();
  const prefix = "private/uploads/logo-staging/";
  const calls: unknown[] = [];
  const directory = mock.method(ObjectStorageService.prototype, "getPrivateObjectDir", () => "/test-bucket/private");
  const bucket = mock.method(objectStorageClient, "bucket", (() => ({
    getFilesStream: (options: unknown) => {
      assert.deepEqual(options, { prefix });
      const file = (name: string, updated = old, generation: string | undefined = "123") => ({
        name, metadata: { timeCreated: old, updated, generation },
        delete: async (options: unknown) => { calls.push({ name, options }); },
      });
      return Readable.from([
        file(`${prefix}abcd/${id}`),
        file(`${prefix}ef01/${id}`, new Date(now).toISOString()),
        file(`private/uploads/${id}`),
        file(`private/logos/abcd/${id}.webp`),
        { ...file(`${prefix}abcd/${"2".repeat(32)}`), metadata: {} },
      ]);
    },
  })) as unknown as typeof objectStorageClient.bucket);
  try {
    assert.equal(await cleanupCloudLogoUploads(now), 1);
    assert.deepEqual(calls, [{
      name: `${prefix}abcd/${id}`, options: { ifGenerationMatch: "123", ignoreNotFound: true },
    }]);
    assert.equal(bucket.mock.calls[0].arguments[0], "test-bucket");
  } finally { bucket.mock.restore(); directory.mock.restore(); }
});
test("cloud sweep only reclaims expired logo-staging objects and handles generation races", async () => {
  const now = Date.now();
  const old = now - LOGO_STAGING_RETENTION_MS - 1;
  assert.equal(expiredStagingObject(`abcd/${id}`, old, now), true);
  const deleted: string[] = [];
  async function* entries(): AsyncGenerator<StagingObject> {
    for (const [relative, modified] of [
      [`abcd/${id}`, old], [`ef01/${id}`, now], [`abcd/${id}`, NaN],
      [`../${id}`, old], [`logos/abcd/${id}.webp`, old],
      [`abcd/${id}.webp`, old], [`abcd/nested/${id}`, old],
    ] as const) {
      yield { relative, modified, delete: async () => { deleted.push(relative); } };
    }
    for (const code of [404, 412]) {
      yield { relative: `abcd/${id}`, modified: old, delete: async () => { throw { code }; } };
    }
  }
  assert.equal(await reclaimStagingObjects(entries(), now), 1);
  assert.deepEqual(deleted, [`abcd/${id}`]);
  async function* failure(): AsyncGenerator<StagingObject> {
    yield { relative: `abcd/${id}`, modified: old, delete: async () => { throw new Error("storage unavailable"); } };
  }
  await assert.rejects(() => reclaimStagingObjects(failure(), now), /storage unavailable/);
});

test("Hostinger cleanup removes abandoned staging across tenants but preserves saved versions, fresh uploads and unrelated files", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "logo-cleanup-"));
  const outside = await mkdtemp(path.join(os.tmpdir(), "logo-outside-"));
  const driver = process.env.LOGO_STORAGE_DRIVER;
  const dir = process.env.LOGO_STORAGE_DIR;
  process.env.LOGO_STORAGE_DRIVER = "filesystem";
  process.env.LOGO_STORAGE_DIR = root;
  try {
    const files = [
      `uploads/abcd/${id}`, `uploads/ef01/${id}`, // orphaned/replaced tickets need no DB row
      `uploads/abcd/${"2".repeat(32)}`, // recent upload
      `logos/abcd/${id}.webp`, // historical invoice/quotation image
      `logos/ef01/${id}.webp`, // another business's current logo
      "uploads/abcd/keep.txt", // not a recognised staging file
      `uploads/not-a-tenant/${id}`,
    ];
    for (const file of files) {
      await mkdir(path.dirname(path.join(root, file)), { recursive: true });
      await writeFile(path.join(root, file), file);
    }
    const now = Date.now() + LOGO_STAGING_RETENTION_MS + 60_000;
    await utimes(path.join(root, files[2]), new Date(now), new Date(now));
    await writeFile(path.join(outside, id), "outside business asset");
    await symlink(outside, path.join(root, "uploads", "dead"));
    await symlink(path.join(outside, id), path.join(root, "uploads/abcd", "3".repeat(32)));
    assert.equal(await cleanupHostedLogoUploads(now), 2);
    for (const file of files.slice(0, 2)) await assert.rejects(readFile(path.join(root, file)), { code: "ENOENT" });
    for (const file of files.slice(2)) assert.equal(await readFile(path.join(root, file), "utf8"), file);
    assert.equal(await readFile(path.join(outside, id), "utf8"), "outside business asset");
    assert.equal(await cleanupHostedLogoUploads(now), 0);
    process.env.LOGO_STORAGE_DIR = path.join(root, "uploads", "dead");
    await assert.rejects(() => cleanupHostedLogoUploads(now), /symlink/);
    process.env.LOGO_STORAGE_DIR = "/tmp/public/logos";
    await assert.rejects(() => cleanupHostedLogoUploads(now), /private absolute/);
    process.env.LOGO_STORAGE_DIR = root;
    process.env.LOGO_STORAGE_DRIVER = "app-storage";
    await assert.rejects(() => cleanupHostedLogoUploads(now), /filesystem/);
  } finally {
    if (driver === undefined) delete process.env.LOGO_STORAGE_DRIVER; else process.env.LOGO_STORAGE_DRIVER = driver;
    if (dir === undefined) delete process.env.LOGO_STORAGE_DIR; else process.env.LOGO_STORAGE_DIR = dir;
    await rm(root, { recursive: true, force: true });
    await rm(outside, { recursive: true, force: true });
  }
});
