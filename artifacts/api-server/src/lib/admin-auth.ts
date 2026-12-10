import { getAuth } from "@clerk/express";
import type { Request, RequestHandler } from "express";
import { BillingError } from "./billing-math";

export function configuredAdminIds(raw = process.env.ADMIN_USER_IDS ?? ""): Set<string> {
  return new Set(
    raw
      .split(",")
      .map((entry) => entry.trim())
      .filter(Boolean),
  );
}

export function isAdminIdentity(params: {
  userId?: string | null;
  sessionClaims?: Record<string, unknown> | null;
  adminUserIds?: string;
}): boolean {
  const userId = params.userId?.trim();
  if (!userId) return false;
  if (configuredAdminIds(params.adminUserIds).has(userId)) return true;

  const claims = params.sessionClaims;
  const metadataRole =
    (claims?.metadata as { role?: unknown } | undefined)?.role ??
    (claims?.publicMetadata as { role?: unknown } | undefined)?.role ??
    (claims?.public_metadata as { role?: unknown } | undefined)?.role;
  return metadataRole === "admin";
}

export function isPlatformAdmin(req: Request): boolean {
  const auth = getAuth(req);
  return isAdminIdentity({
    userId: auth.userId,
    sessionClaims: (auth.sessionClaims as Record<string, unknown> | null | undefined) ?? null,
  });
}

/** Strict server-side admin gate. Always used after requireUser. */
export const requireAdmin: RequestHandler = (req, _res, next) => {
  if (!isPlatformAdmin(req)) {
    throw new BillingError("Administrator access is required.", 403);
  }
  next();
};
