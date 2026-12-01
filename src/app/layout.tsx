import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { ThemeProvider } from "@/components/theme-provider";
import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { StickyCta } from "@/components/layout/sticky-cta";
import { TestBanner } from "@/components/layout/test-banner";
import { MobileMotionConfig } from "@/components/mobile-motion-config";
import { EVENT } from "@/lib/event-config";
import { getBuildSiteUrl, getBuildTarget } from "@/lib/site-url";
import { SportsEventJsonLd } from "@/components/json-ld";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
  weight: ["400", "500", "600", "700", "800", "900"],
});

const streckenListe = EVENT.strecken.map((s) => s.name).join(", ");

// Statische Metadaten (kein headers()): Das Build-Ziel steht zur Build-Zeit fest, damit alle
// Seiten statisch/ISR vom CDN kommen. Die Test-Seite wird zusätzlich per Proxy
// (X-Robots-Tag: noindex für Nicht-Social-Crawler) und robots.txt abgeschirmt.
const siteUrl = getBuildSiteUrl();
const isTestBuild = getBuildTarget() === "test";

export const metadata: Metadata = {
    title: {
      default: `Koderlauf ${EVENT.jahr} – Der jährliche Koderlauf in Obermögersheim`,
      template: "%s | Koderlauf",
    },
    description: `Der jährliche Koderlauf in Obermögersheim. Strecken, Galerie und Anmeldung für den Koderlauf ${EVENT.jahr} am ${EVENT.datumFormatiert}.`,
    metadataBase: new URL(siteUrl),
    // Canonical nur auf der Live-Seite; "./" wird pro Seite gegen metadataBase aufgelöst.
    ...(isTestBuild ? {} : { alternates: { canonical: "./" } }),
    openGraph: {
      title: `Koderlauf ${EVENT.jahr} – ${EVENT.claim}`,
      description: `Koderlauf in ${EVENT.ort} am ${EVENT.datumFormatiert}. ${streckenListe}.`,
      type: "website",
      locale: "de_DE",
      siteName: "Koderlauf",
      url: "./",
      images: [
        {
          url: `${siteUrl}/opengraph-image`,
          width: 1200,
          height: 630,
          alt: `Koderlauf ${EVENT.jahr} – ${EVENT.claim}`,
          type: "image/png",
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: `Koderlauf ${EVENT.jahr}`,
      description: `Koderlauf am ${EVENT.datumFormatiert} in ${EVENT.ort}`,
    },
    // Echtes Maskottchen aus public/mascot-koderlauf.png (transparent).
    // Kein SVG in der Liste: Chrome würde sonst ein anderes Icon bevorzugen.
    // Keine app/icon.png+icon.svg (Next 16 Turbopack-Crash). Query gegen Browser-Cache.
    icons: {
      icon: [
        { url: "/koder-icon.png?v=20260916-2", type: "image/png", sizes: "32x32" },
        { url: "/koder-icon-192.png?v=20260916-2", type: "image/png", sizes: "192x192" },
        { url: "/favicon.ico?v=20260916-2", type: "image/x-icon", sizes: "16x16 32x32 48x48" },
      ],
      shortcut: "/koder-icon.png?v=20260916-2",
      apple: [{ url: "/apple-touch-icon.png?v=20260916-2", sizes: "180x180" }],
    },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="de" suppressHydrationWarning>
      <body className={`${inter.variable} font-sans antialiased`}>
        <SportsEventJsonLd />
        <ThemeProvider>
          <MobileMotionConfig />
          <Navbar />
          <TestBanner />
          <main className="min-h-screen">{children}</main>
          <Footer />
          <StickyCta />
        </ThemeProvider>
      </body>
    </html>
  );
}
