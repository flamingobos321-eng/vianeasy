import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { productBrandingAssetUrl } from "../src/lib/product-branding-assets";

const readProjectFile = (path: string) =>
  readFileSync(new URL(path, import.meta.url));
const readProjectText = (path: string) =>
  readProjectFile(path).toString("utf8");

describe("product branding", () => {
  it("keeps full and light logos on the supplied product wordmark", () => {
    const component = readProjectText("../src/components/bits.tsx");

    assert.match(
      component,
      /productBrandingAssetUrl\("wordmark\.png",\s*import\.meta\.env\.BASE_URL\)/,
    );
    assert.match(component, /light\s*&&\s*"bg-white px-1\.5 py-1"/);
    assert.match(component, /GST Billing Made Simple\./);

    const wordmark = readProjectFile("../public/wordmark.png");
    assert.deepEqual(
      [wordmark.readUInt32BE(16), wordmark.readUInt32BE(20)],
      [1792, 403],
      "the supplied wordmark dimensions changed",
    );
    assert.equal(
      createHash("sha256").update(wordmark).digest("hex"),
      "79519594eab11d267d77fd4726aed54e7defce9712145c11296a8b96acf8d22e",
      "the approved product wordmark changed; review the new asset before updating this baseline",
    );
  });

  it("resolves product branding assets under the configured base path", () => {
    assert.equal(productBrandingAssetUrl("wordmark.png", "/"), "/wordmark.png");
    assert.equal(
      productBrandingAssetUrl("wordmark.png", "/billing"),
      "/billing/wordmark.png",
    );
    assert.equal(
      productBrandingAssetUrl("favicon.ico", "/billing/"),
      "/billing/favicon.ico",
    );

    const html = readProjectText("../index.html");
    assert.match(html, /href="%BASE_URL%favicon\.ico"/);
    assert.match(html, /href="%BASE_URL%favicon\.svg"/);
  });

  it("keeps the supplied favicon at every declared size", () => {
    const html = readProjectText("../index.html");
    const faviconLink = html.match(
      /<link rel="icon" href="%BASE_URL%favicon\.ico" sizes="([^"]+)"/,
    );
    assert.ok(faviconLink, "index.html must declare the product favicon");
    assert.deepEqual(
      faviconLink[1].split(/\s+/).sort((a, b) => parseInt(a) - parseInt(b)),
      ["16x16", "32x32", "48x48", "64x64", "128x128", "256x256"],
    );

    const favicon = readProjectFile("../public/favicon.ico");
    assert.equal(favicon.readUInt16LE(0), 0, "favicon must be an ICO file");
    assert.equal(favicon.readUInt16LE(2), 1, "favicon must contain icon entries");
    const entryCount = favicon.readUInt16LE(4);
    const dimensions = Array.from({ length: entryCount }, (_, index) => {
      const offset = 6 + index * 16;
      const width = favicon.readUInt8(offset) || 256;
      const height = favicon.readUInt8(offset + 1) || 256;
      return `${width}x${height}`;
    }).sort((a, b) => parseInt(a) - parseInt(b));
    assert.deepEqual(dimensions, [
      "16x16",
      "32x32",
      "48x48",
      "64x64",
      "128x128",
      "256x256",
    ]);
    assert.equal(
      createHash("sha256").update(favicon).digest("hex"),
      "f8e35f9e0ddb2c353d8a9fb876e720c62d37cd116fcbb704218017ee88cb061f",
      "the approved product favicon changed; review the new asset before updating this baseline",
    );
  });
});
