import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { isTestHost, PROD_SITE_HOST } from "@/lib/site-url";
import { isSocialCrawler } from "@/lib/social-crawler";

const WWW_HOST = `www.${PROD_SITE_HOST}`;

export function proxy(request: NextRequest) {
  const host = (request.headers.get("host") ?? "").split(":")[0].toLowerCase();

  if (host === WWW_HOST) {
    const url = request.nextUrl.clone();
    url.hostname = PROD_SITE_HOST;
    url.protocol = "https:";
    url.port = "";
    return NextResponse.redirect(url, 301);
  }

  const response = NextResponse.next();

  const path = request.nextUrl.pathname;
  const social = isSocialCrawler(request.headers.get("user-agent"));
  const ogImage = path.includes("/opengraph-image") || path.includes("/twitter-image") || path.endsWith("/og.jpg");
  // Google bleibt draußen; WhatsApp/Facebook brauchen die OG-Karte ohne noindex.
  if (isTestHost(host) && !social && !ogImage) {
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
  }

  return response;
}

// Der Proxy wird nur für Hosts gebraucht, bei denen er etwas tut: test.koderlauf.de
// (noindex-Header) und www.koderlauf.de (301 auf die Hauptdomain). Auf koderlauf.de
// selbst läuft er nicht mehr (kein Funktionsaufruf pro Request); Assets, _next und
// Bilder sind weiterhin ausgenommen. Matcher müssen Literale sein (statische Analyse).
export const config = {
  matcher: [
    {
      source: "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
      has: [{ type: "host", value: "test.koderlauf.de" }],
    },
    {
      source: "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
      has: [{ type: "host", value: "www.koderlauf.de" }],
    },
  ],
};
