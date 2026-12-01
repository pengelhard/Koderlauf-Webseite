import type { MetadataRoute } from "next";
import { getBuildTarget, PROD_SITE_HOST, PROD_SITE_URL } from "@/lib/site-url";

// Statisch (Build-Ziel statt Request-Host): robots.txt kommt vom CDN, ohne Funktionsaufruf.
export default function robots(): MetadataRoute.Robots {
  if (getBuildTarget() === "test") {
    return {
      rules: [
        { userAgent: "Googlebot", disallow: "/" },
        { userAgent: "Googlebot-Image", disallow: "/" },
        { userAgent: "Bingbot", disallow: "/" },
        { userAgent: "facebookexternalhit", allow: "/" },
        { userAgent: "Facebot", allow: "/" },
        { userAgent: "WhatsApp", allow: "/" },
        { userAgent: "Twitterbot", allow: "/" },
        { userAgent: "*", disallow: "/" },
      ],
    };
  }

  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/fassjagd/admin", "/admin"] },
    sitemap: `${PROD_SITE_URL}/sitemap.xml`,
    host: PROD_SITE_HOST,
  };
}
