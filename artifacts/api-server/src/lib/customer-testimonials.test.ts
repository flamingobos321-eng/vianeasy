import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { readFile } from "node:fs/promises";
import { build } from "esbuild";

const frontend = fileURLToPath(new URL("../../../billwise/", import.meta.url));
const people = [
  ["Rakesh Gaikwad", "Small Business Owner"],
  ["Priyanka Sharma", "Chartered Accountant"],
  ["Amit Bajaj", "Freelancer"],
  ["Sanjay Bhatt", "Proprietor – Stella Studio"],
  ["Pankaj Awasthi", "Proprietor – PA Computers"],
];

test("approved testimonials render five supplied portraits, statements and accessible carousel controls without ratings", async () => {
  const result = await build({
    stdin: {
      contents: `import { createElement } from "react";
        import { renderToStaticMarkup } from "react-dom/server";
        import CustomerTestimonials from "./src/components/customer-testimonials";
        export const render = () => renderToStaticMarkup(createElement(CustomerTestimonials));`,
      resolveDir: frontend, loader: "tsx",
    },
    bundle: true, platform: "node", format: "cjs", write: false, jsx: "automatic",
    tsconfig: `${frontend}tsconfig.json`, outdir: "/tmp/testimonial-component-test",
    loader: { ".webp": "dataurl" },
  });
  const module = { exports: {} as { render: () => string } };
  const script = result.outputFiles.find((f) => f.path.endsWith(".js"))!;
  new Function("require", "module", "exports", script.text)(createRequire(import.meta.url), module, module.exports);
  const html = module.exports.render();
  for (const [name, role] of people) {
    assert.ok(html.includes(name));
    assert.ok(html.includes(role));
    assert.ok(html.includes(`Portrait of ${name}`));
  }
  assert.equal((html.match(/<blockquote/g) || []).length, 5);
  assert.equal((html.match(/<img /g) || []).length, 5);
  assert.equal((html.match(/data:image\/webp;base64,/g) || []).length, 5);
  assert.equal((html.match(/data-testid="button-testimonial-dot-/g) || []).length, 5);
  assert.ok(html.includes('aria-label="Previous testimonial"'));
  assert.ok(html.includes('aria-label="Next testimonial"'));
  assert.ok(html.includes('aria-roledescription="carousel"'));
  assert.ok(!/draft|awaiting approval|verified review|aggregateRating|ratingValue|star-rating/i.test(html));
});

test("testimonials remain on the public homepage with scoped responsive, swipe and reduced-motion styles", async () => {
  const page = await readFile(`${frontend}src/pages/landing.tsx`, "utf8");
  assert.ok(page.includes("<CustomerTestimonials />"));
  const css = await readFile(`${frontend}src/components/customer-testimonials.module.css`, "utf8");
  assert.ok(css.includes("scroll-snap-type: x mandatory"));
  assert.ok(css.includes("prefers-reduced-motion: reduce"));
  assert.ok(css.includes(":focus-visible"));
  assert.ok(css.includes("hsl(203 95% 33%)"));
});
