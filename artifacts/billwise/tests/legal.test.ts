import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Router, Route, Switch } from "wouter";
import {
  CONTACT_ADDRESS, CONTACT_EMAIL, LEGAL_DATE, LEGAL_DATE_ISO, OPERATOR, SUBSCRIPTION_SELLER, legalPages,
} from "../src/lib/legal-content";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const app = read("src/App.tsx");
const content = legalPages.map((page) => `${page.introduction} ${page.sections.map((s) => `${s.heading} ${s.paragraphs.join(" ")}`).join(" ")}`).join(" ");

describe("public legal information", () => {
  it("publishes a pre-rendered homepage with matching robots and sitemap files", () => {
    const html = read("index.html");
    const robots = read("public/robots.txt");
    const sitemap = read("public/sitemap.xml");
    assert.match(html, /<title>GST Billing Software for Small Businesses \| VianEasy<\/title>/);
    assert.match(html, /<meta name="description" content="[^"]{150,160}" \/>/);
    assert.match(html, /<link rel="canonical" href="https:\/\/vianeasy\.com\/" \/>/);
    assert.match(html, /<script type="application\/ld\+json">[\s\S]*?"@type": "WebApplication"/);
    assert.match(robots, /^User-agent: \*\nAllow: \//m);
    assert.match(robots, /^Sitemap: https:\/\/vianeasy\.com\/sitemap\.xml$/m);
    assert.match(sitemap, /^<\?xml version="1\.0" encoding="UTF-8"\?>[\s\S]*?<loc>https:\/\/vianeasy\.com\/<\/loc>/);
    assert.doesNotMatch(sitemap, /\/dashboard|\/invoices|\/customers/);
    const prerender = read("scripts/prerender-landing.mjs");
    assert.match(prerender, /data-prerendered="landing"/);
    assert.match(prerender, /<h1/);
    assert.match(prerender, /noindex, nofollow/);
  });

  it("publishes four complete pages at stable routes, including trailing-slash refresh URLs", () => {
    assert.deepEqual(legalPages.map((page) => page.path), [
      "/privacy-policy", "/terms-of-service", "/cancellation-refund-policy", "/contact",
    ]);
    for (const page of legalPages) {
      assert.ok(page.description.length > 50);
      assert.ok(page.sections.length >= 3);
      assert.match(page.introduction, /VIAN TECHNOVATIONS LLP/);
      for (const base of ["", "/billing"]) {
        const renderRoute = (url: string) => renderToStaticMarkup(createElement(
          Router, { base, ssrPath: `${base}${url}` },
          createElement(Switch, null,
            createElement(Route, { path: page.path }, "public legal page"),
            createElement(Route, null, "not found")),
        ));
        assert.equal(renderRoute(page.path), "public legal page");
        assert.equal(renderRoute(`${page.path}/`), "public legal page");
        assert.equal(renderRoute(`${page.path}/other`), "not found");
      }
    }
  });

  it("keeps legal routes outside authentication and workspace gates", () => {
    assert.match(app, /legalPages\.map\(\(page\) => <Route key=\{page\.path\} path=\{page\.path\} component=\{LegalPage\}/);
    assert.doesNotMatch(app, /protectedPage\(LegalPage/);
    const publicPage = read("src/pages/legal.tsx") + read("src/components/legal-layout.tsx");
    assert.doesNotMatch(publicPage, /useGetWorkspace|useUser|useAuth|<Show|<Redirect|fetch\(/);
    assert.match(app, /<WouterRouter base=\{basePath\}>/);
    const server = readFileSync(new URL("../../api-server/src/app.ts", import.meta.url), "utf8");
    assert.match(server, /app\.get\("\/"[\s\S]*?res\.sendFile\(path\.join\(webRoot, "index\.html"\)\)/);
    assert.match(server, /app\.get\("\/\{\*splat\}"[\s\S]*?res\.sendFile\(appShell\)/);
  });

  it("uses the exact supplied operator, email and contact address without a contact form", () => {
    assert.equal(OPERATOR, "VIAN TECHNOVATIONS LLP");
    assert.equal(CONTACT_EMAIL, "hello@viantechnovations.com");
    assert.equal(CONTACT_ADDRESS, "A-1103, Aksha Ambar, Moshi-Alandi Road, Dudulgaon, Pimpri-Chinchwad, Pune 413105");
    const page = read("src/pages/legal.tsx");
    assert.match(page, /href=\{`mailto:\$\{CONTACT_EMAIL\}`\}/);
    assert.match(page, /Contact address: \{CONTACT_ADDRESS\}/);
    assert.match(page, /<strong>\{OPERATOR\}<\/strong>/);
    assert.doesNotMatch(page, /<form|<input|tel:/i);
    assert.doesNotMatch(content, /registered office|phone|telephone|\+\d[\d\s-]{8,}/i);
  });

  it("contains final content and a fixed publication date, not visitor-relative dates", () => {
    assert.equal(LEGAL_DATE, "7 December 2026");
    assert.equal(LEGAL_DATE_ISO, "2026-12-07");
    assert.doesNotMatch(content, /\bdraft\b|placeholder|lorem ipsum|example\.com|\bTODO\b|\bTBD\b|template|lawyer.approved|guaranteed compliant/i);
    assert.match(read("src/pages/legal.tsx"), /date=\{LEGAL_DATE\}/);
    assert.match(read("src/components/legal-layout.tsx"), /Effective/);
    assert.match(read("src/components/legal-layout.tsx"), /Last updated/);
  });

  it("separates certificate billing particulars from the existing contact address", () => {
    assert.equal(SUBSCRIPTION_SELLER.legalName, OPERATOR);
    assert.equal(SUBSCRIPTION_SELLER.gstin, "27ABDFV3473G1ZZ");
    assert.equal(SUBSCRIPTION_SELLER.registrationType, "Regular");
    assert.equal(SUBSCRIPTION_SELLER.stateCode, "27");
    assert.match(SUBSCRIPTION_SELLER.registeredAddress, /Maharashtra 412105$/);
    const page = read("src/pages/legal.tsx");
    assert.match(page, /GSTIN: \{SUBSCRIPTION_SELLER.gstin\}/);
    assert.match(page, /Registered billing address: \{SUBSCRIPTION_SELLER.registeredAddress\}/);
    assert.doesNotMatch(page, /gstcervian|<iframe|<embed/);
  });

  it("publishes approved pricing and launch policies without claiming payments are live", () => {
    assert.match(content, /₹199 per month or ₹1,999 paid upfront for a year/);
    assert.match(content, /₹149 per month.*₹1,499 paid upfront for a year/);
    assert.match(content, /Founding Member pricing applies only to the first subscription year\. Subsequent renewals will be at the standard price, communicated before renewal\./);
    assert.match(content, /plus 18% GST/);
    assert.match(content, /₹234\.82 monthly or ₹2,358\.82 yearly/);
    assert.match(content, /renewals are manual/);
    assert.match(content, /within seven calendar days/);
    assert.match(content, /Renewal purchases do not restart/);
    assert.match(content, /Cashfree.*connection and checkout checks/);
    assert.match(content, /without consuming your document allowance/);
    assert.match(content, /does not rewrite those snapshots/);
    assert.doesNotMatch(content, /Stripe|Whop|guaranteed refund|legally approved/i);
    const pricing = read("src/components/pricing-comparison.tsx");
    assert.match(pricing, /GST 18%/);
    assert.match(pricing, /Total ₹/);
    assert.match(pricing, /will not use your invoice allowance/);
  });

  it("describes paid Pro checkout as available in plan guidance", () => {
    const pricing = read("src/components/pricing-comparison.tsx");
    const templatePicker = read("src/components/document-template-picker.tsx");
    assert.match(pricing, /Paid Pro is available from Pro billing on the Plans page/);
    assert.doesNotMatch(pricing, /Paid checkout is not available yet|Test checkout availability is shown/);
    assert.match(templatePicker, /Paid Pro is available on the Plans page/);
    assert.doesNotMatch(templatePicker, /Paid checkout is not yet available/);
  });

  it("accurately distinguishes bookkeeping, free usage and unavailable subscriptions", () => {
    for (const path of ["/terms-of-service", "/cancellation-refund-policy"]) {
      const text = legalPages.find((page) => page.path === path)!.sections.flatMap((s) => s.paragraphs).join(" ");
      assert.match(text, /10 invoices and 10 quotations per business per calendar month/);
      assert.match(text, /Paid checkout is unavailable/);
      assert.match(text, /no automatic recurring charges occur/i);
      assert.match(text, /no VianEasy subscription fees (?:are )?presently refundable/i);
      assert.match(text, /bookkeeping/);
      assert.match(text, /cancelled.*count|cancelled records count/i);
    }
    assert.match(content, /not.*payment processor/);
    assert.match(content, /Invoice Registration Portal \(IRP\)/);
    assert.match(content, /mandatory.*rights/);
  });

  it("covers actual data, providers, sharing limitations and privacy requests", () => {
    const text = legalPages[0].sections.flatMap((s) => s.paragraphs).join(" ");
    for (const term of ["Clerk", "Hostinger", "MySQL", "Google Fonts", "Replit", "PostgreSQL", "App Storage", "bearer link", "WhatsApp", "UPI", "snapshots", "cookies", "backups", "under 18"]) {
      assert.ok(text.includes(term), `missing privacy disclosure: ${term}`);
    }
    assert.match(text, /does not mean all production records.*stored by Replit/);
    assert.match(text, /does not currently offer self-service share-link revocation/);
    assert.match(text, /no self-service account-deletion or full-data-export/);
    assert.match(text, /erasure is not guaranteed/);
    assert.match(text, /We do not sell/);
  });

  it("exposes consistent links on landing, authentication and signed-in screens", () => {
    for (const path of ["src/pages/landing.tsx", "src/components/app-shell.tsx", "src/App.tsx"]) {
      const text = read(path);
      assert.match(text, /<LegalLinks/);
      assert.match(text, /VianEasy is operated by \{OPERATOR\}/);
    }
    const layout = read("src/components/legal-layout.tsx");
    for (const page of legalPages) assert.ok(layout.includes(`href: "${page.path}"`));
    assert.match(layout, /<Link[\s\S]*?href="\/"/);
    assert.match(layout, /flex-wrap/);
    assert.match(layout, /focus-visible:ring/);
    assert.match(app, /privacyPageUrl: `\$\{basePath\}\/privacy-policy`/);
    assert.match(app, /termsPageUrl: `\$\{basePath\}\/terms-of-service`/);
    assert.match(app, /document\.title = legal[\s\S]*?\$\{legal\.title\} — VianEasy/);
    assert.match(app, /legal\?\.description/);
    assert.match(app, /const isIndexable = !section \|\| !!legal \|\| !!seoPage/);
  });
});
