import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

describe("intent-based public SEO pages", () => {
  const source = readFileSync(new URL("../src/seo/public-pages.tsx", import.meta.url), "utf8");

  it("publishes only the focused Free-plan and GST-invoice intents", () => {
    const paths = [...source.matchAll(/path: "(\/[a-z-]+)"/g)].map((match) => match[1]);
    assert.deepEqual(paths, [
      "/free-gst-billing-software",
      "/gst-invoice-software",
    ]);
  });

  it("uses unique search titles, descriptions, and one clear H1 per page", () => {
    const titles = [...source.matchAll(/title:\s*"([^"]+)"/g)].map((match) => match[1]);
    const descriptions = [...source.matchAll(/description:\s*\n?\s*"([^"]+)"/g)].map((match) => match[1]);
    assert.equal(new Set(titles).size, titles.length);
    assert.equal(new Set(descriptions).size, descriptions.length);
    assert.equal(titles.length, 2);
    assert.equal(descriptions.length, 2);

    for (const title of titles) {
      assert.ok(title.length >= 50 && title.length <= 60, `title length: ${title.length}`);
    }
    for (const description of descriptions) {
      assert.ok(description.length >= 150 && description.length <= 160, `description length: ${description.length}`);
    }
    assert.match(source, /<h1[\s\S]*?\{page\.heading\}[\s\S]*?<\/h1>/);
    assert.match(source, /Start free/);
    assert.match(source, /Explore the read-only demo/);
  });

  it("states the Free allowance accurately and avoids unavailable feature promises", () => {
    assert.match(source, /10 invoices per business per calendar month/);
    assert.match(source, /10 quotations per business per calendar month/);
    assert.match(source, /limited rather than unlimited/i);
    assert.match(source, /does not file GST returns/i);
    assert.match(source, /does not submit GST returns.*e-way bills/i);
    assert.match(source, /HSN or SAC/);
    assert.match(source, /CGST and SGST/);
    assert.match(source, /IGST/);
  });
});
