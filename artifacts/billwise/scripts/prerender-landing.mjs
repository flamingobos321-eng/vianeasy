import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

process.env.NODE_ENV = "production";

const { createElement } = await import("react");
const { renderToString } = await import("react-dom/server");
const { createServer } = await import("vite");

const artifactRoot = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const outputDir = path.join(artifactRoot, "dist", "public");
const indexPath = path.join(outputDir, "index.html");
const appPath = path.join(outputDir, "app.html");
const sourceHtml = await readFile(indexPath, "utf8");

const server = await createServer({
  configFile: path.join(artifactRoot, "vite.config.ts"),
  mode: "production",
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true },
  appType: "custom",
  logLevel: "error",
});

try {
  const [{ LandingBootstrap }, { ErrorBoundary }] = await Promise.all([
    server.ssrLoadModule("/src/seo/landing-bootstrap.tsx"),
    server.ssrLoadModule("/src/components/error-boundary.tsx"),
  ]);
  const NoopApp = () => null;
  const landingMarkup = renderToString(
    createElement(
      ErrorBoundary,
      { resetKey: "/" },
      createElement(LandingBootstrap, { App: NoopApp }),
    ),
  );

  if (!landingMarkup.includes("<h1") || !landingMarkup.includes("GST Billing")) {
    throw new Error("Rendered homepage is missing its primary heading.");
  }

  const emptyRoot = '<div id="root"></div>';
  if (!sourceHtml.includes(emptyRoot)) {
    throw new Error("Built homepage root could not be located.");
  }
  const robots = await readFile(path.join(outputDir, "robots.txt"), "utf8");
  const sitemap = await readFile(path.join(outputDir, "sitemap.xml"), "utf8");
  if (!robots.includes("Sitemap: https://vianeasy.com/sitemap.xml")) {
    throw new Error("robots.txt is missing the sitemap location.");
  }
  if (!sitemap.includes("<loc>https://vianeasy.com/</loc>")) {
    throw new Error("The sitemap is missing the public homepage URL.");
  }

  const appShell = sourceHtml
    .replace(
      '<meta name="robots" content="index, follow" />',
      '<meta name="robots" content="noindex, nofollow" />',
    )
    .replace(/\s*<link rel="canonical"[^>]*\/>/, "")
    .replace(/\s*<meta property="og:url"[^>]*\/>/, "")
    .replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>\s*/, "")
    .replace(
      "<title>GST Billing Software for Small Businesses | VianEasy</title>",
      "<title>VianEasy</title>",
    )
    .replace(
      /<meta property="og:title" content="[^"]*" \/>/,
      '<meta property="og:title" content="VianEasy" />',
    )
    .replace(
      /<meta name="twitter:title" content="[^"]*" \/>/,
      '<meta name="twitter:title" content="VianEasy" />',
    );

  await writeFile(appPath, appShell, "utf8");
  await writeFile(
    indexPath,
    sourceHtml.replace(
      emptyRoot,
      `<div id="root" data-prerendered="landing">${landingMarkup}</div>`,
    ),
    "utf8",
  );
} finally {
  await server.close();
}

console.log("Pre-rendered the VianEasy homepage and wrote the non-indexable app shell.");
