const STORAGE_KEY = "vianeasy:pending-referral-code";

export function captureReferralCodeFromUrl(search: string = typeof window !== "undefined" ? window.location.search : ""): string | null {
  try {
    const params = new URLSearchParams(search);
    const raw = params.get("ref")?.trim().toUpperCase();
    if (!raw || !/^[A-Z0-9-]{4,24}$/.test(raw)) return null;
    if (typeof window !== "undefined" && window.localStorage) {
      window.localStorage.setItem(STORAGE_KEY, raw);
    }
    return raw;
  } catch {
    return null;
  }
}

export function getStoredReferralCode(): string {
  try {
    if (typeof window === "undefined" || !window.localStorage) return "";
    return window.localStorage.getItem(STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}

export function clearStoredReferralCode(): void {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      window.localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // Ignore storage access errors cleanly.
  }
}
