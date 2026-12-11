export const META_PIXEL_ID = "1184505154046448";

type FbqFn = (
  command: "init" | "track" | "trackCustom",
  eventName: string,
  params?: Record<string, unknown>,
) => void;

declare global {
  interface Window {
    fbq?: FbqFn;
  }
}

const REG_START_SESSION_KEY = "vianeasy_meta_reg_start_v1";
const REG_COMPLETE_STORAGE_KEY = "vianeasy_meta_reg_complete_v1";
const VIEW_CONTENT_SESSION_PREFIX = "vianeasy_meta_vc_v1:";

let initialPageViewConsumed = false;
let lastTrackedPath: string | null = null;

function getFbq(): FbqFn | null {
  if (typeof window === "undefined") return null;
  return typeof window.fbq === "function" ? window.fbq : null;
}

/**
 * Tracks SPA route transitions without duplicating the initial PageView
 * fired by the Meta Pixel base snippet in index.html.
 */
export function trackMetaPageView(path: string): void {
  const normalized = path || "/";
  if (!initialPageViewConsumed) {
    initialPageViewConsumed = true;
    lastTrackedPath = normalized;
    return;
  }
  if (lastTrackedPath === normalized) return;
  lastTrackedPath = normalized;
  const fbq = getFbq();
  if (!fbq) return;
  fbq("track", "PageView");
}

/**
 * Tracks ViewContent once per key per browser session.
 */
export function trackMetaViewContent(contentName: string, contentCategory = "product_page"): void {
  if (typeof window === "undefined") return;
  const storageKey = `${VIEW_CONTENT_SESSION_PREFIX}${contentName}`;
  try {
    if (window.sessionStorage.getItem(storageKey)) return;
    window.sessionStorage.setItem(storageKey, "1");
  } catch {
    // Ignore storage restriction errors.
  }
  const fbq = getFbq();
  if (!fbq) return;
  fbq("track", "ViewContent", {
    content_name: contentName,
    content_category: contentCategory,
  });
}

/**
 * Tracks clicks on Start Free / Sign-up CTA buttons.
 * Intentionally does NOT fire CompleteRegistration.
 */
export function trackMetaSignUpClick(buttonLocation: string): void {
  const fbq = getFbq();
  if (!fbq) return;
  fbq("trackCustom", "SignUpButtonClick", {
    button_location: buttonLocation,
  });
}

/**
 * Tracks when a visitor opens the sign-up flow, deduplicated per session.
 */
export function trackMetaRegistrationStart(): void {
  if (typeof window === "undefined") return;
  try {
    if (window.sessionStorage.getItem(REG_START_SESSION_KEY)) return;
    window.sessionStorage.setItem(REG_START_SESSION_KEY, "1");
  } catch {
    // Ignore storage restriction errors.
  }
  const fbq = getFbq();
  if (!fbq) return;
  fbq("trackCustom", "RegistrationStart", {
    content_name: "VianEasy Free Account",
  });
}

/**
 * Tracks CompleteRegistration strictly after successful account/workspace creation.
 * Deduplicated persistently per user identifier so refreshes never double-count.
 */
export function trackMetaCompleteRegistration(uniqueUserKey: string): boolean {
  if (typeof window === "undefined" || !uniqueUserKey) return false;
  try {
    const raw = window.localStorage.getItem(REG_COMPLETE_STORAGE_KEY);
    const seen: string[] = raw ? JSON.parse(raw) : [];
    if (seen.includes(uniqueUserKey)) return false;
    seen.push(uniqueUserKey);
    window.localStorage.setItem(REG_COMPLETE_STORAGE_KEY, JSON.stringify(seen.slice(-20)));
  } catch {
    // Ignore storage restriction errors.
  }
  const fbq = getFbq();
  if (!fbq) return false;
  fbq("track", "CompleteRegistration", {
    content_name: "VianEasy Free Account",
    status: "completed",
    currency: "INR",
    value: 0,
  });
  return true;
}
