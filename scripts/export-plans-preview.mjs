import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const require = createRequire(new URL("../artifacts/api-server/package.json", import.meta.url));
const { build } = require("esbuild");
const frontend = fileURLToPath(new URL("../artifacts/billwise/", import.meta.url));
const output = new URL("../generated-artifacts/plans-preview/", import.meta.url);
const bundle = await build({
  stdin: {
    contents: `import {createElement} from "react"; import {createRoot} from "react-dom/client";
      import Pricing from "./src/components/pricing-comparison";
      createRoot(document.getElementById("root")).render(createElement(Pricing));`,
    resolveDir: frontend, loader: "tsx",
  },
  bundle: true, platform: "browser", format: "iife", write: false, jsx: "automatic",
  minify: true, outdir: "/tmp/plans-review-build", tsconfig: `${frontend}tsconfig.json`,
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
});
const css = bundle.outputFiles.find((file) => file.path.endsWith(".css")).text;
const js = bundle.outputFiles.find((file) => file.path.endsWith(".js")).text;
await mkdir(output, { recursive: true });
await writeFile(new URL("index.html", output), `<!doctype html><html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>VianEasy — Free and Pro preview</title>
<style>:root{--font-display:Inter,system-ui,sans-serif}*{box-sizing:border-box}body{margin:0;background:#fff;font-family:Inter,system-ui,sans-serif}button{font-family:inherit}${css}</style>
</head><body><div id="root"></div><script>${js.replace(/<\/script/gi, "<\\/script")}</script></body></html>`);
process.stdout.write("Created generated-artifacts/plans-preview/index.html\n");
