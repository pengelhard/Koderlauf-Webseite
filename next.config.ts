import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.unsplash.com",
      },
      {
        protocol: "https",
        hostname: "dulsyqvhylxjdtntbzbw.supabase.co",
      },
    ],
  },
  async redirects() {
    return [
      { source: "/anmeldungen", destination: "/teilnehmer", permanent: true },
    ];
  },
  async rewrites() {
    return [
      {
        source: "/fassjagd/:slug/og.jpg",
        destination: "/api/fassjagd/og/:slug",
      },
    ];
  },
  async headers() {
    const noStoreIcon = [
      { key: "Cache-Control", value: "public, max-age=0, must-revalidate" },
    ];
    // Fassjagd-Seiten sind serverseitig gerendert (Race-Result + DB). Kurz am CDN cachen,
    // damit nicht jeder Aufruf eine Funktion startet (die Tafel pollt ohnehin /api/fassjagd).
    const fassjagdPage = [
      { key: "Cache-Control", value: "public, s-maxage=60, stale-while-revalidate=120" },
      // Vercel überschreibt Cache-Control bei dynamischen Seiten auf "private, no-store";
      // dieser Header gilt nur für das Vercel-CDN und wird dort respektiert.
      { key: "Vercel-CDN-Cache-Control", value: "s-maxage=60, stale-while-revalidate=120" },
    ];
    return [
      { source: "/fassjagd", headers: fassjagdPage },
      { source: "/fassjagd/:slug((?!admin$)[^/]+)", headers: fassjagdPage },
      ...[
        "/favicon.ico",
        "/koder-icon.png",
        "/koder-icon-192.png",
        "/koder-icon.svg",
        "/apple-touch-icon.png",
        "/mascot-koderlauf.png",
      ].map((source) => ({ source, headers: noStoreIcon })),
    ];
  },
};

export default nextConfig;
