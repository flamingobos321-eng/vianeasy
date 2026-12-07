import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { sql } from "../db/connection";
import { businessView, createDocument, unpack, type BusinessRow } from "./billing-store";
import { today } from "./billing-math";
import { beginLogoUpload, finishLogoUpload, normaliseLogo, pendingLogo, removeLogo, type LogoBusinessData } from "./business-logos";
import { deleteLogoObject, readLogoObject, writeHostedUpload } from "./logo-storage";
import { cleanupHostedLogoUploads, LOGO_STAGING_RETENTION_MS } from "./logo-cleanup";

const png = () => sharp({ create: { width: 120, height: 40, channels: 4, background: "#0467a4" } }).png().toBuffer();
test("logo validation rejects scripts, corrupt input and re-encodes accepted images", async () => {
  const output = await normaliseLogo(await png());
  const meta = await sharp(output).metadata();
  assert.equal(meta.format, "webp");
  assert.equal(meta.width, 120);
  await assert.rejects(() => normaliseLogo(Buffer.from("<svg xmlns='http://www.w3.org/2000/svg' width='2' height='2'/>")), /valid/);
  await assert.rejects(() => normaliseLogo(Buffer.from("not an image")), /valid/);
});
test("logo ownership, persistence, snapshot retention and external-host storage", async () => {
  const id = randomUUID(), otherId = randomUUID(), customerId = randomUUID();
  const rows = [id, otherId].map((businessId) => ({
    id: businessId, owner_id: `logo-test-${businessId}`, next_invoice: 1, next_quotation: 1,
    created_at: new Date().toISOString(), data: JSON.stringify({ name: "Logo test business", stateCode: "29", plan: "free" }),
  }));
  const image = await png();
  const cloudPaths: string[] = [];
  const originalDriver = process.env.LOGO_STORAGE_DRIVER;
  const originalDir = process.env.LOGO_STORAGE_DIR;
  let localDir: string | undefined;
  try {
    await sql("bw_businesses").insert(rows);
    await sql("bw_customers").insert({ id: customerId, business_id: id, name: "Logo test customer", data: JSON.stringify({ name: "Logo test customer" }) });
    // Exercise the real presigned upload path used by the preview.
    const ticket = await beginLogoUpload(id, { name: "test.png", contentType: "image/png", size: image.length });
    const row = await sql<BusinessRow>("bw_businesses").where("id", id).first();
    assert.ok(row);
    cloudPaths.push(pendingLogo(row, ticket.uploadId).path);
    const other = await sql<BusinessRow>("bw_businesses").where("id", otherId).first();
    assert.throws(() => pendingLogo(other!, ticket.uploadId), /belong/);
    await assert.rejects(() => finishLogoUpload(otherId, ticket.uploadId), /belong/);
    const r = await fetch(ticket.uploadUrl, { method: "PUT", body: new Uint8Array(image), headers: { "Content-Type": "image/png" } });
    assert.equal(r.ok, true, `Storage upload failed with status ${r.status}`);
    const saved = await finishLogoUpload(id, ticket.uploadId);
    assert.match(saved.logoUrl ?? "", /^\/api\/business-logos\//);
    const persisted = await sql<BusinessRow>("bw_businesses").where("id", id).first();
    const privateData = unpack<LogoBusinessData>(persisted!.data);
    const asset = Object.values(privateData._logoAssets!)[0];
    cloudPaths.push(asset);
    assert.equal(businessView(persisted!).logoUrl, saved.logoUrl);
    assert.equal("_logoAssets" in businessView(persisted!), false);
    assert.equal((await sharp(await readLogoObject(asset)).metadata()).format, "webp");
    const document = await createDocument(id, {
      kind: "invoice", customerId, date: today(), dueDate: today(), inclusive: false, taxType: "no_gst",
      items: [{ name: "Test", quantity: 1, rate: 100, gstRate: 0 }],
    });
    const snapshot = unpack<{ _business: { logoUrl: string } }>(document.data);
    assert.equal(snapshot._business.logoUrl, saved.logoUrl);
    await removeLogo(id);
    const updated = await sql<BusinessRow>("bw_businesses").where("id", id).first();
    assert.equal(businessView(updated!).logoUrl, null);
    const original = await sql("bw_documents").where("id", document.id).first();
    assert.equal(unpack<{ _business: { logoUrl: string } }>(original.data)._business.logoUrl, saved.logoUrl);
    assert.ok((await readLogoObject(asset)).length > 0);
    // Check the explicit Hostinger storage adapter without assuming local disk in Replit.
    process.env.LOGO_STORAGE_DRIVER = "filesystem";
    localDir = await mkdtemp(path.join(os.tmpdir(), "vianeasy-logo-test-"));
    process.env.LOGO_STORAGE_DIR = localDir;
    const hostedPath = `/objects/uploads/${id}/${"a".repeat(32)}`;
    await writeHostedUpload(hostedPath, image);
    assert.deepEqual(await readLogoObject(hostedPath), image);
    await assert.rejects(() => writeHostedUpload("/objects/uploads/../../public/injected", image), /Invalid/);
    const uploadHosted = async () => {
      const row = await sql<BusinessRow>("bw_businesses").where("id", id).first();
      const data = unpack<LogoBusinessData>(row!.data);
      delete data._logoUploadRequestedAt;
      await sql("bw_businesses").where("id", id).update({ data: JSON.stringify(data) });
      const ticket = await beginLogoUpload(id, { name: "hosted.png", contentType: "image/png", size: image.length });
      const pending = await sql<BusinessRow>("bw_businesses").where("id", id).first();
      const objectPath = pendingLogo(pending!, ticket.uploadId).path;
      await writeHostedUpload(objectPath, image);
      return { ticket, objectPath };
    };
    // Ticket replacement must not make abandoned files invisible to cleanup.
    const abandoned = await uploadHosted();
    const firstHosted = await uploadHosted();
    const firstLogo = await finishLogoUpload(id, firstHosted.ticket.uploadId);
    const snapshots = [];
    for (const kind of ["invoice", "quotation"] as const) {
      snapshots.push(await createDocument(id, {
        kind, customerId, date: today(), dueDate: today(), inclusive: false, taxType: "no_gst",
        items: [{ name: "Snapshot test", quantity: 1, rate: 100, gstRate: 0 }],
      }));
    }
    const replacement = await uploadHosted();
    const currentLogo = await finishLogoUpload(id, replacement.ticket.uploadId);
    const retained = await sql<BusinessRow>("bw_businesses").where("id", id).first();
    const localAssets = Object.values(unpack<LogoBusinessData>(retained!.data)._logoAssets!).filter((p) => p !== asset);
    assert.equal(localAssets.length, 2);
    assert.notEqual(firstLogo.logoUrl, currentLogo.logoUrl);
    assert.equal(await cleanupHostedLogoUploads(Date.now() + LOGO_STAGING_RETENTION_MS + 60_000), 2);
    await assert.rejects(() => readLogoObject(abandoned.objectPath), { code: "ENOENT" });
    for (const objectPath of localAssets) assert.ok((await readLogoObject(objectPath)).length > 0);
    for (const snapshot of snapshots) {
      const original = await sql("bw_documents").where("id", snapshot.id).first();
      assert.equal(unpack<{ _business: { logoUrl: string } }>(original.data)._business.logoUrl, firstLogo.logoUrl);
    }
    assert.equal(businessView(retained!).logoUrl, currentLogo.logoUrl);
    await removeLogo(id);
    assert.equal(await cleanupHostedLogoUploads(Date.now() + LOGO_STAGING_RETENTION_MS + 60_000), 0);
    for (const objectPath of localAssets) assert.ok((await readLogoObject(objectPath)).length > 0);
  } finally {
    if (originalDriver === undefined) delete process.env.LOGO_STORAGE_DRIVER;
    else process.env.LOGO_STORAGE_DRIVER = originalDriver;
    if (originalDir === undefined) delete process.env.LOGO_STORAGE_DIR;
    else process.env.LOGO_STORAGE_DIR = originalDir;
    for (const objectPath of cloudPaths) await deleteLogoObject(objectPath).catch(() => {});
    if (localDir) await rm(localDir, { recursive: true, force: true });
    await sql("bw_activity").whereIn("business_id", [id, otherId]).delete();
    await sql("bw_documents").whereIn("business_id", [id, otherId]).delete();
    await sql("bw_customers").whereIn("business_id", [id, otherId]).delete();
    await sql("bw_businesses").whereIn("id", [id, otherId]).delete();
    await sql.destroy();
  }
});
