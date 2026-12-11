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

  it("publishes agent-readiness files, Content-Signal, complete JSON-LD, and homepage mailto contact", () => {
    const robots = readFileSync(new URL("../public/robots.txt", import.meta.url), "utf8");
    assert.match(robots, /^Content-Signal:\s*search=yes/m);
    assert.match(robots, /^Sitemap:\s*https:\/\/vianeasy\.com\/sitemap\.xml$/m);

    const llms = readFileSync(new URL("../public/llms.txt", import.meta.url), "utf8");
    assert.match(llms, /^# VianEasy/m);
    assert.match(llms, /^> /m);
    assert.match(llms, /\[Free GST Billing Plan\]\(https:\/\/vianeasy\.com\/free-gst-billing-software\)/);

    const indexMd = readFileSync(new URL("../public/index.md", import.meta.url), "utf8");
    assert.match(indexMd, /^# VianEasy/m);
    assert.match(indexMd, /mailto:hello@viantechnovations\.com/);

    const mcpCard = JSON.parse(readFileSync(new URL("../public/.well-known/mcp/server-card.json", import.meta.url), "utf8"));
    assert.equal(mcpCard.name, "vianeasy");
    assert.ok(mcpCard.version);
    assert.ok(mcpCard.endpoint);
    assert.ok(mcpCard.capabilities);

    const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
    const jsonLdMatch = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
    assert.ok(jsonLdMatch, "index.html must contain JSON-LD");
    const jsonLd = JSON.parse(jsonLdMatch[1]);
    const org = jsonLd["@graph"].find((node: { "@type": string }) => node["@type"] === "Organization");
    assert.ok(org?.email, "Organization JSON-LD must include email");
    assert.ok(org?.telephone, "Organization JSON-LD must include telephone");
    assert.ok(org?.address?.postalCode, "Organization JSON-LD must include PostalAddress");
    assert.ok(Array.isArray(org?.sameAs) && org.sameAs.length > 0, "Organization JSON-LD must include sameAs");

    const sitemap = readFileSync(new URL("../public/sitemap.xml", import.meta.url), "utf8");
    const urlBlocks = [...sitemap.matchAll(/<url>[\s\S]*?<\/url>/g)].map((m) => m[0]);
    assert.ok(urlBlocks.length >= 8, "sitemap should list all public pages including /about");
    assert.match(sitemap, /<loc>https:\/\/vianeasy\.com\/about<\/loc>/);
    for (const block of urlBlocks) {
      assert.match(block, /<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/, "every sitemap URL must include lastmod");
    }

    const legalLayout = readFileSync(new URL("../src/components/legal-layout.tsx", import.meta.url), "utf8");
    assert.match(legalLayout, /href:\s*"\/about"/);

    const landing = readFileSync(new URL("../src/pages/landing.tsx", import.meta.url), "utf8");
    assert.match(landing, /mailto:\$\{CONTACT_EMAIL\}/);
    assert.match(landing, /CONTACT_PHONE_HREF/);
    assert.doesNotMatch(landing, /CustomerTestimonials/, "landing page must not render unverified testimonials");
    assert.match(landing, /ProductShowcase/);
    assert.match(landing, /ConversionFaq/);
    assert.match(landing, /Always Free/);
    assert.match(landing, /Start Free/);
    assert.match(landing, /Explore Live Demo/);

    assert.match(html, /1184505154046448/, "index.html must include Meta Pixel ID");
    assert.match(html, /fbq\('track', 'PageView'\)/);

    const metaPixel = readFileSync(new URL("../src/lib/meta-pixel.ts", import.meta.url), "utf8");
    assert.match(metaPixel, /CompleteRegistration/);
    assert.match(metaPixel, /SignUpButtonClick/);
    assert.match(metaPixel, /RegistrationStart/);
    assert.match(metaPixel, /ViewContent/);

    const mainTsx = readFileSync(new URL("../src/main.tsx", import.meta.url), "utf8");
    assert.match(mainTsx, /registerWebMcpTools\(\)/);
    const webmcp = readFileSync(new URL("../src/lib/webmcp.ts", import.meta.url), "utf8");
    assert.match(webmcp, /modelContext\.registerTool/);
  });
});
