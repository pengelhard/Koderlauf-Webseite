/** Öffentliche Produktionsdomain */
export const PROD_SITE_HOST = "koderlauf.de";
export const PROD_SITE_URL = `https://${PROD_SITE_HOST}`;

/** Test-/Preview-Domain (Option B) */
export const TEST_SITE_HOST = "test.koderlauf.de";
export const TEST_SITE_URL = `https://${TEST_SITE_HOST}`;

export function isTestHost(host: string | null | undefined): boolean {
  if (!host) return false;
  return host.split(":")[0].toLowerCase() === TEST_SITE_HOST;
}

/** Host aus Request-Headern. Öffentliche koderlauf.de-Domains gewinnen vor vercel.app. */
export function hostFromHeaders(headersList: { get(name: string): string | null }): string | null {
  const host = headersList.get("host");
  const hostName = host?.split(":")[0]?.toLowerCase() ?? "";
  if (hostName === TEST_SITE_HOST || hostName === PROD_SITE_HOST || hostName === `www.${PROD_SITE_HOST}`) {
    return host;
  }
  const forwarded = headersList.get("x-forwarded-host")?.split(",")[0]?.trim() || null;
  return forwarded || host;
}

/** Basis-URL anhand des Request-Hosts (SSR) oder Fallbacks (Build/Client). */
export function getSiteUrlFromHost(host: string | null | undefined): string {
  if (isTestHost(host)) return TEST_SITE_URL;
  if (host && !host.includes("localhost")) {
    const clean = host.split(":")[0];
    if (clean.endsWith(".vercel.app")) return `https://${clean}`;
    if (clean === PROD_SITE_HOST || clean === `www.${PROD_SITE_HOST}`) {
      return PROD_SITE_URL;
    }
  }

  const fromEnv = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "");
  if (fromEnv) return fromEnv;

  if (process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL}`;
  }

  return PROD_SITE_URL;
}

export function getSiteUrl(): string {
  return getSiteUrlFromHost(null);
}

export function getPublicDomainLabel(url: string = getSiteUrl()): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return PROD_SITE_HOST;
  }
}

/** Kanonische Produktions-URL ohne Query/Hash und ohne trailing Slash. */
export function getCanonicalUrl(pathname: string): string {
  const raw = pathname.startsWith("/") ? pathname : `/${pathname}`;
  const path = raw === "/" ? "" : raw.replace(/\/+$/, "");
  return `${PROD_SITE_URL}${path}`;
}

/**
 * Build-Ziel dieser Auslieferung (zur Build-Zeit festgelegt, kein Request nötig):
 * - "production": Branch production / Vercel-Production (koderlauf.de)
 * - "test": Branch main (test.koderlauf.de)
 * - sonst (Feature-Branch-Previews, lokal): wie Production, damit nie versehentlich
 *   noindex oder falsche Canonicals auf der Live-Seite landen.
 * So bleiben Layout, robots.txt und OG-Bild statisch (CDN) statt pro Aufruf zu rendern.
 */
export type BuildTarget = "production" | "test";

export function getBuildTarget(env: Record<string, string | undefined> = process.env): BuildTarget {
  if (env.VERCEL_ENV === "production") return "production";
  if (env.VERCEL_GIT_COMMIT_REF === "main") return "test";
  const fromEnv = env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "");
  if (fromEnv && isTestHost(fromEnv.replace(/^https?:\/\//, ""))) return "test";
  return "production";
}

/** Öffentliche Basis-URL passend zum Build-Ziel (ohne trailing Slash). */
export function getBuildSiteUrl(env: Record<string, string | undefined> = process.env): string {
  return getBuildTarget(env) === "test" ? TEST_SITE_URL : PROD_SITE_URL;
}
