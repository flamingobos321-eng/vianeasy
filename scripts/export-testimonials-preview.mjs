import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const require = createRequire(new URL("../artifacts/api-server/package.json", import.meta.url));
const { build } = require("esbuild");
const frontend = fileURLToPath(new URL("../artifacts/billwise/", import.meta.url));
const output = new URL("../generated-artifacts/testimonials-preview/", import.meta.url);
const result = await build({
  stdin: {
    contents: `import { createElement } from "react";
      import { createRoot } from "react-dom/client";
      import CustomerTestimonials from "./src/components/customer-testimonials";
      createRoot(document.getElementById("root")).render(createElement(CustomerTestimonials));`,
    resolveDir: frontend,
    loader: "tsx",
  },
  bundle: true, platform: "browser", format: "iife", write: false,
  jsx: "automatic", minify: true, outdir: "/tmp/testimonials-review-build",
  tsconfig: `${frontend}tsconfig.json`,
  loader: { ".webp": "dataurl" },
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
});
const css = result.outputFiles.find((f) => f.path.endsWith(".css")).text;
const js = result.outputFiles.find((f) => f.path.endsWith(".js")).text;
const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>VianEasy — Testimonial section preview</title>
<style>:root{--app-font-sans:Inter,system-ui,-apple-system,sans-serif}*{box-sizing:border-box}body{margin:0;font-family:var(--app-font-sans);background:#fff}${css}</style>
</head><body><div id="root"></div><script>${js.replace(/<\/script/gi, "<\\/script")}</script></body></html>`;
await mkdir(output, { recursive: true });
await writeFile(new URL("index.html", output), html);
console.log("Created generated-artifacts/testimonials-preview/index.html with inline images, styling and interactive carousel.");
