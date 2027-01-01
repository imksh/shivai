const DEFAULT_CSE_BASE_URL = "https://shivai.app";

export function getGoogleCseId(): string {
  return process.env.EXPO_PUBLIC_GOOGLE_CSE_ID?.trim() || "";
}

export function getGoogleCseBaseUrl(): string {
  const configured = process.env.EXPO_PUBLIC_GOOGLE_CSE_BASE_URL?.trim();
  if (configured) {
    try {
      return new URL(configured).origin;
    } catch {
      return DEFAULT_CSE_BASE_URL;
    }
  }
  return DEFAULT_CSE_BASE_URL;
}

export function buildGoogleSearchUrl(query: string): string {
  return `https://www.google.com/search?q=${encodeURIComponent(query.trim())}`;
}

export function normalizeDirectWebUrl(rawInput: string): string | null {
  const trimmed = rawInput.trim();
  if (!trimmed || /\s/.test(trimmed)) return null;

  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      return parsed.protocol === "http:" || parsed.protocol === "https:"
        ? parsed.toString()
        : null;
    } catch {
      return null;
    }
  }

  if (/^localhost(?::\d+)?(?:\/.*)?$/i.test(trimmed)) {
    return `http://${trimmed}`;
  }

  if (/^[a-z0-9-]+(?:\.[a-z0-9-]+)+(?::\d+)?(?:\/.*)?$/i.test(trimmed)) {
    return `https://${trimmed}`;
  }

  return null;
}

export function extractCseTargetUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase();
    const isGoogleHost =
      host === "www.google.com" ||
      host === "google.com" ||
      host.endsWith(".google.com");

    if (isGoogleHost && parsed.pathname === "/url") {
      const q = parsed.searchParams.get("q") || parsed.searchParams.get("url");
      if (q && /^https?:\/\//i.test(q)) return q;
    }

    if (isGoogleHost && parsed.pathname === "/aclk") {
      const adUrl = parsed.searchParams.get("adurl");
      if (adUrl && /^https?:\/\//i.test(adUrl)) return adUrl;
    }
  } catch {
    // Ignore malformed URLs
  }
  return null;
}

export function isCseInternalHostUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase();
    if (
      host === "cse.google.com" ||
      host === "clients1.google.com" ||
      host.endsWith(".gstatic.com") ||
      host === "www.gstatic.com"
    ) {
      return true;
    }
    if (
      (host === "www.google.com" || host === "google.com") &&
      parsed.pathname.startsWith("/cse")
    ) {
      return true;
    }
  } catch {
    // Not a valid URL
  }
  return false;
}

export function getHostnameLabel(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    return parsed.hostname.replace(/^www\./i, "");
  } catch {
    return rawUrl;
  }
}
