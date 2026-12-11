import express, { type Express, type ErrorRequestHandler } from "express";
import path from "node:path";
import { existsSync, readFileSync } from "node:fs";
import { clerkMiddleware, getAuth } from "@clerk/express";
import { rateLimit, ipKeyGenerator } from "express-rate-limit";
import { publishableKeyFromHost } from "@clerk/shared/keys";
import { canonicalClerkHost } from "./lib/clerk-host";
import { ZodError } from "zod";
import pinoHttp from "pino-http";
import router from "./routes";
import { logger } from "./lib/logger";
import { BillingError } from "./lib/billing-math";
import { CLERK_PROXY_PATH, clerkProxyMiddleware, getClerkProxyHost } from "./middlewares/clerkProxyMiddleware";
import proWebhookRouter from "./routes/pro-webhook";

const app: Express = express();
app.set("trust proxy", 1);

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0]?.replace(/(\/public\/documents\/)[^/]+/, "$1[redacted]"),
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);
app.disable("x-powered-by");
app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("Cache-Control", "no-store");
  next();
});
app.use(CLERK_PROXY_PATH, clerkProxyMiddleware());
// Provider events use raw-body HMAC authentication, not browser cookies/CSRF.
app.use(proWebhookRouter);
app.use(express.json({ limit: "256kb" }));
app.use(express.urlencoded({ extended: true }));
app.use((req, res, next) => {
  if (!["GET", "HEAD", "OPTIONS"].includes(req.method)) {
    if (req.headers["sec-fetch-site"] === "cross-site") {
      res.status(403).json({ error: "Cross-site requests are not allowed." });
      return;
    }
    const origin = req.get("origin");
    if (origin) {
      let host: string;
      try { host = new URL(origin).host; } catch {
        res.status(403).json({ error: "Invalid request origin." }); return;
      }
      if (host !== getClerkProxyHost(req)) {
        res.status(403).json({ error: "Request origin does not match this application." }); return;
      }
    }
  }
  next();
});
app.use(clerkMiddleware((req) => ({
  publishableKey: publishableKeyFromHost(canonicalClerkHost(getClerkProxyHost(req) ?? ""), process.env.CLERK_PUBLISHABLE_KEY),
})));
app.use("/api", rateLimit({
  windowMs: 60_000,
  limit: 180,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  keyGenerator: (req) => getAuth(req).userId ?? ipKeyGenerator(req.ip ?? "127.0.0.1"),
  message: { error: "Too many requests. Please wait a minute and try again." },
}));

app.use("/api", router);
app.use("/api", (_req, res) => { res.status(404).json({ error: "Endpoint not found." }); });

// Hostinger runs ONE process: it serves the built web app and API together.
// In the development preview, Vite owns the web app instead.
const webRoot = path.resolve(process.env.STATIC_DIR || "../billwise/dist/public");
if (process.env.NODE_ENV === "production" && existsSync(path.join(webRoot, "index.html"))) {
  const appShell = path.join(webRoot, "app.html");
  if (!existsSync(appShell)) {
    throw new Error("The built app shell is missing; rebuild the web artifact before starting production.");
  }
  app.use(
    "/assets",
    express.static(path.join(webRoot, "assets"), {
      index: false,
      maxAge: "1y",
      immutable: true,
      setHeaders: (res) => {
        res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
      },
    }),
  );
  // Missing hashed assets (e.g. from a previous deploy) must 404 instead of returning app.html.
  app.use("/assets", (_req, res) => {
    res.status(404).end();
  });
  app.use(
    express.static(webRoot, {
      index: false,
      setHeaders: (res, filePath) => {
        if (!filePath.endsWith(".html")) {
          res.setHeader("Cache-Control", "public, max-age=86400");
        }
      },
    }),
  );
  const prerenderedRoutesPath = path.join(webRoot, "prerendered-routes.json");
  if (existsSync(prerenderedRoutesPath)) {
    const routes = JSON.parse(readFileSync(prerenderedRoutesPath, "utf8")) as unknown;
    if (!Array.isArray(routes)) {
      throw new Error("The prerendered public route manifest must be an array.");
    }
    for (const route of routes) {
      if (
        !route ||
        typeof route.path !== "string" ||
        !/^\/[a-z0-9-]+(?:\/[a-z0-9-]+)*$/.test(route.path) ||
        typeof route.file !== "string" ||
        path.basename(route.file) !== route.file ||
        !route.file.endsWith(".html")
      ) {
        throw new Error("The prerendered public route manifest contains an invalid entry.");
      }
      app.get(route.path, (_req, res) => {
        res.sendFile(path.join(webRoot, route.file));
      });
    }
  }
  const KNOWN_SPA_ROUTE = /^\/(sign-in|sign-up|demo|pricing|terms|privacy|refund|founding-supporters|view|onboarding|dashboard|customers|products|invoices|quotations|documents|collections|reports|gst-filing|settings|plans|admin)(\/|$)/;
  const HOMEPAGE_LINK_HEADER = '</llms.txt>; rel="describedby"; type="text/plain", </index.md>; rel="alternate"; type="text/markdown", </sitemap.xml>; rel="sitemap"; type="application/xml"';
  const prefersMarkdown = (accept?: string): boolean => {
    if (!accept) return false;
    const lower = accept.toLowerCase();
    if (!lower.includes("text/markdown")) return false;
    if (!lower.includes("text/html")) return true;
    // Compare explicit quality values if both are listed
    const qOf = (mime: string) => {
      const m = lower.match(new RegExp(`${mime.replace("/", "\\/")}(?:[^,]*?;\\s*q=([0-9.]+))?`));
      return m ? (m[1] ? Number.parseFloat(m[1]) : 1) : 0;
    };
    return qOf("text/markdown") >= qOf("text/html");
  };

  const mcpCardPath = path.join(webRoot, ".well-known", "mcp", "server-card.json");
  if (existsSync(mcpCardPath)) {
    app.get("/.well-known/mcp/server-card.json", (_req, res) => {
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.setHeader("Cache-Control", "public, max-age=3600");
      res.sendFile(mcpCardPath, { dotfiles: "allow" });
    });
  }
  const llmsTxtPath = path.join(webRoot, "llms.txt");
  if (existsSync(llmsTxtPath)) {
    app.get("/llms.txt", (_req, res) => {
      res.setHeader("Content-Type", "text/plain; charset=utf-8");
      res.setHeader("Cache-Control", "public, max-age=3600");
      res.sendFile(llmsTxtPath);
    });
  }
  const indexMdPath = path.join(webRoot, "index.md");
  if (existsSync(indexMdPath)) {
    app.get("/index.md", (_req, res) => {
      res.setHeader("Content-Type", "text/markdown; charset=utf-8");
      res.setHeader("Cache-Control", "public, max-age=3600");
      res.sendFile(indexMdPath);
    });
  }
  app.get("/", (req, res) => {
    res.setHeader("Link", HOMEPAGE_LINK_HEADER);
    res.vary("Accept");
    if (existsSync(indexMdPath) && prefersMarkdown(req.headers.accept)) {
      res.setHeader("Content-Type", "text/markdown; charset=utf-8");
      res.sendFile(indexMdPath);
      return;
    }
    res.sendFile(path.join(webRoot, "index.html"));
  });
  app.get("/{*splat}", (req, res) => {
    if (KNOWN_SPA_ROUTE.test(req.path)) {
      res.sendFile(appShell);
      return;
    }
    res.status(404).sendFile(appShell);
  });
}
const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  if (err instanceof ZodError || err?.name === "ZodError") {
    const issue = err.issues?.[0];
    res.status(400).json({ error: issue ? `${issue.path.join(".") || "Input"}: ${issue.message}` : "Invalid request." });
  } else if (err instanceof BillingError) {
    res.status(err.status).json({ error: err.message });
  } else if (err?.code === "23505" || err?.code === "ER_DUP_ENTRY") {
    res.status(409).json({ error: "This record already exists. Refresh and try again." });
  } else {
    req.log.error({ name: err?.name, code: err?.code }, "Request failed");
    res.status(500).json({ error: "Something went wrong. Please try again." });
  }
};
app.use(errorHandler);

export default app;
