import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

process.env.NODE_ENV = "production";

const { createElement } = await import("react");
const { renderToString } = await import("react-dom/server");
const { Router } = await import("wouter");
const { createServer } = await import("vite");

const artifactRoot = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const outputDir = path.join(artifactRoot, "dist", "public");
const indexPath = path.join(outputDir, "index.html");
const appPath = path.join(outputDir, "app.html");
const sourceHtml = await readFile(indexPath, "utf8");
const appBasePath = (process.env.BASE_PATH || "/").replace(/\/$/, "");

const server = await createServer({
  configFile: path.join(artifactRoot, "vite.config.ts"),
  mode: "production",
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true },
  appType: "custom",
  logLevel: "error",
});

try {
  const [{ LandingBootstrap }, { ErrorBoundary }, { PublicSeoPage, publicSeoPages }, legalModule, { legalPages }] = await Promise.all([
    server.ssrLoadModule("/src/seo/landing-bootstrap.tsx"),
    server.ssrLoadModule("/src/components/error-boundary.tsx"),
    server.ssrLoadModule("/src/seo/public-pages.tsx"),
    server.ssrLoadModule("/src/pages/legal.tsx"),
    server.ssrLoadModule("/src/lib/legal-content.ts"),
  ]);
  const LegalPage = legalModule.default;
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

  const escapeHtml = (value) => value
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");

  const replaceOrAdd = (html, pattern, tag) => {
    if (pattern.test(html)) return html.replace(pattern, tag);
    return html.replace("</head>", `    ${tag}\n  </head>`);
  };

  const createPageHtml = ({ markup, title, description, route, indexable = true }) => {
    let html = sourceHtml.replace(emptyRoot, `<div id="root">${markup}</div>`);
    html = html.replace(/<title>[\s\S]*?<\/title>/, `<title>${escapeHtml(title)}</title>`);
    html = replaceOrAdd(
      html,
      /<meta name="description" content="[^"]*" \/>/,
      `<meta name="description" content="${escapeHtml(description)}" />`,
    );
    html = replaceOrAdd(
      html,
      /<meta name="robots" content="[^"]*" \/>/,
      `<meta name="robots" content="${indexable ? "index, follow" : "noindex, nofollow"}" />`,
    );
    html = html.replace(/\s*<link rel="canonical"[^>]*\/>/, "");
    html = html.replace(/\s*<meta property="og:url"[^>]*\/>/, "");
    const canonical = `https://vianeasy.com${route === "/" ? "/" : route}`;
    html = replaceOrAdd(
      html,
      /<meta property="og:title" content="[^"]*" \/>/,
      `<meta property="og:title" content="${escapeHtml(title)}" />`,
    );
    html = replaceOrAdd(
      html,
      /<meta property="og:description" content="[^"]*" \/>/,
      `<meta property="og:description" content="${escapeHtml(description)}" />`,
    );
    html = html.replace(
      /<meta property="og:site_name"[^>]*\/>/,
      `$&\n    <meta property="og:url" content="${canonical}" />`,
    );
    html = replaceOrAdd(
      html,
      /<meta name="twitter:title" content="[^"]*" \/>/,
      `<meta name="twitter:title" content="${escapeHtml(title)}" />`,
    );
    html = replaceOrAdd(
      html,
      /<meta name="twitter:description" content="[^"]*" \/>/,
      `<meta name="twitter:description" content="${escapeHtml(description)}" />`,
    );
    html = html.replace(
      /<meta name="description"[^>]*\/>/,
      `$&\n    <link rel="canonical" href="${canonical}" />`,
    );
    return html;
  };

  const routeManifest = [];
  const addPrerenderedRoute = async ({ route, filename, markup, title, description }) => {
    const html = createPageHtml({ markup, title, description, route });
    await writeFile(path.join(outputDir, filename), html, "utf8");
    routeManifest.push({ path: route, file: filename });
  };

  const homeHtml = createPageHtml({
    markup: landingMarkup,
    title: "GST Billing Software for Small Businesses | VianEasy",
    description: "Create GST invoices, quotations and credit notes, track payments, and review GST reports with VianEasy. Start free with 10 invoices and 10 quotations a month.",
    route: "/",
  });

  for (const page of publicSeoPages) {
    const markup = renderToString(createElement(
      Router,
      { base: appBasePath, ssrPath: `${appBasePath}${page.path}` || page.path },
      createElement(PublicSeoPage, { page }),
    ));
    if (!markup.includes(`<h1`) || !markup.includes(page.heading)) {
      throw new Error(`Pre-rendered public page is missing its primary heading: ${page.path}`);
    }
    await addPrerenderedRoute({
      route: page.path,
      filename: `${page.path.slice(1)}.html`,
      markup,
      title: page.title,
      description: page.description,
    });
  }

  for (const page of legalPages) {
    const markup = renderToString(createElement(
      Router,
      { base: appBasePath, ssrPath: `${appBasePath}${page.path}` || page.path },
      createElement(LegalPage),
    ));
    if (!markup.includes(`<h1`) || !markup.includes(escapeHtml(page.title))) {
      throw new Error(`Pre-rendered legal page is missing its title: ${page.path}`);
    }
    await addPrerenderedRoute({
      route: page.path,
      filename: `${page.path.slice(1)}.html`,
      markup,
      title: `${page.title} — VianEasy`,
      description: page.description,
    });
  }

  await writeFile(path.join(outputDir, "index.html"), homeHtml, "utf8");
  await writeFile(path.join(outputDir, "prerendered-routes.json"), JSON.stringify(routeManifest, null, 2), "utf8");

  const robots = await readFile(path.join(outputDir, "robots.txt"), "utf8");
  const sitemap = await readFile(path.join(outputDir, "sitemap.xml"), "utf8");
  if (!robots.includes("Sitemap: https://vianeasy.com/sitemap.xml")) {
    throw new Error("robots.txt is missing the sitemap location.");
  }
  for (const route of ["/", ...publicSeoPages.map((page) => page.path), ...legalPages.map((page) => page.path)]) {
    const url = `https://vianeasy.com${route === "/" ? "/" : route}`;
    if (!sitemap.includes(`<loc>${url}</loc>`)) {
      throw new Error(`The sitemap is missing an intended public page: ${url}`);
    }
  }
  if (/\/(dashboard|invoices|customers|admin)\b/.test(sitemap)) {
    throw new Error("The sitemap must not include private application routes.");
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
    homeHtml.replace(
      '<div id="root">',
      `<div id="root" data-prerendered="landing">`,
    ),
    "utf8",
  );
} finally {
  await server.close();
}

console.log("Pre-rendered the VianEasy homepage and wrote the non-indexable app shell.");
