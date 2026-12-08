"use client";

import { motion, useScroll, useTransform } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { AnmeldeLink } from "@/components/anmeldung/anmelde-link";
import { CountdownTimer } from "@/components/sections/countdown";
import { EVENT } from "@/lib/event-config";

const HERO_VIDEO_SRC = "https://videos.pexels.com/video-files/2711092/2711092-hd_1920_1080_24fps.mp4";
const HERO_FALLBACK_IMG = "https://images.unsplash.com/photo-1448375240586-882707db888b?w=1920&q=80";

/** Parallax nur auf Desktop mit Maus – auf Touch-Geräten verursacht das scroll-gekoppelte
 *  Transform sichtbare Rendering-Artefakte (Ghosting) und Jank. */
function useParallaxEnabled() {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px) and (pointer: fine)");
    const update = () => setEnabled(mq.matches);
    const id = requestAnimationFrame(update);
    mq.addEventListener("change", update);
    return () => {
      cancelAnimationFrame(id);
      mq.removeEventListener("change", update);
    };
  }, []);
  return enabled;
}

export function Hero() {
  const ref = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [videoError, setVideoError] = useState(false);
  const parallaxEnabled = useParallaxEnabled();
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start start", "end start"],
  });

  /* Video pausieren, sobald der Hero aus dem Viewport gescrollt ist: Ein weiter
     laufendes Video erzeugt dauerhafte Compositing-Updates, die auf Mobil-GPUs
     beim Scrollen Ghosting verursachen (und unnötig Akku kosten). */
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        vid.play().catch(() => {});
      } else {
        vid.pause();
      }
    });
    observer.observe(vid);
    return () => observer.disconnect();
  }, [videoError]);

  const bgY = useTransform(scrollYProgress, [0, 1], ["0%", "30%"]);
  const bgScale = useTransform(scrollYProgress, [0, 1], [1, 1.15]);
  // Kein scroll-gekoppeltes Opacity mehr: In Chrome-Responsive/Device-Mode liefert useScroll
  // mitunter sofort progress≈1 → Opacity 0 → nur dunkles Video/Overlay sichtbar („schwarzer Bildschirm“).

  return (
    <section ref={ref} className="relative min-h-[100svh] w-full overflow-hidden">
      <motion.div
        style={parallaxEnabled ? { y: bgY, scale: bgScale } : undefined}
        className="absolute inset-0 z-0"
      >
        {!videoError ? (
          <video
            ref={videoRef}
            autoPlay
            muted
            loop
            playsInline
            onError={() => setVideoError(true)}
            className="h-full w-full object-cover"
            poster={HERO_FALLBACK_IMG}
          >
            <source src={HERO_VIDEO_SRC} type="video/mp4" />
          </video>
        ) : (
          <motion.div
            animate={{ scale: [1, 1.08, 1] }}
            transition={{ duration: 20, repeat: Infinity, ease: "easeInOut" }}
            className="h-full w-full"
          >
            <Image
              src={HERO_FALLBACK_IMG}
              alt="Koderlauf"
              fill
              priority
              className="object-cover"
              unoptimized
            />
          </motion.div>
        )}
      </motion.div>

      <div className="absolute inset-0 z-10 bg-gradient-to-t from-forest-deep/90 via-forest-deep/50 to-forest-deep/30" />

      {/* Oben Platz für den fixierten Header (auf test.koderlauf.de inkl. Test-Banner), unten für den
          mobilen Sticky-CTA. justify-center-safe: Ist der Inhalt höher als der freie Platz, wird oben
          ausgerichtet statt mittig – sonst rutscht das Maskottchen unter den Header. */}
      <motion.div className="relative z-20 flex min-h-[100svh] flex-col items-center justify-center-safe px-4 pt-[calc(var(--site-top-offset)+0.75rem)] h-mid:pt-[calc(var(--site-top-offset)+0.5rem)] pb-[calc(var(--mobile-sticky-cta-height)+1.5rem)] text-center md:pb-16">
        <motion.div
          initial={{ opacity: 0, scale: 0.8, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.7, type: "spring" as const, stiffness: 150 }}
          className="mb-2 h-short:mb-1 h-mobile:mb-0"
        >
          <Image
            src="/mascot-koderlauf.png"
            alt="Koderlauf Maskottchen"
            width={72}
            height={79}
            className="h-xshort:h-12 h-xshort:w-auto drop-shadow-[0_4px_20px_rgba(255,107,0,0.4)]"
            priority
          />
        </motion.div>

        <motion.p
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="mb-4 h-short:mb-2 h-short:py-2 h-xshort:mb-1 h-mobile:mb-1 h-mobile:py-1.5 hero-date-badge rounded-lg bg-black/50 px-5 py-2.5 text-base font-extrabold uppercase tracking-[0.18em] text-koder-orange-bright shadow-[0_4px_24px_rgba(0,0,0,0.45)] ring-1 ring-white/10 lg:backdrop-blur-sm sm:text-lg sm:tracking-[0.22em] md:text-xl md:tracking-[0.25em] [text-shadow:0_1px_2px_rgba(0,0,0,0.9)]"
        >
          {EVENT.datumFormatiert} &middot; {EVENT.ort}
        </motion.p>

        <motion.h1
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.1 }}
          className="text-6xl font-extrabold leading-[0.95] tracking-[-0.04em] text-white sm:text-7xl md:text-8xl lg:text-[7rem] h-mid:text-5xl sm:h-mid:text-6xl h-xshort:text-[2.25rem] sm:h-xshort:text-[2.75rem] h-mobile:text-[3rem]"
        >
          KODERLAUF
          <br />
          <span className="text-gradient-orange">{EVENT.jahr}</span>
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.3 }}
          className="mt-6 h-short:mt-3 h-xshort:mt-2 h-mobile:mt-2 max-w-lg text-lg font-medium text-white/80 md:text-xl"
        >
          {EVENT.claim}
        </motion.p>

        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.6, delay: 0.5 }}
          className="hero-countdown mt-8 h-short:mt-4 h-xshort:mt-2 h-mobile:mt-3"
        >
          <CountdownTimer targetDate={EVENT.datum} />
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.62 }}
          className="mt-8 h-short:mt-4 h-xshort:mt-2 h-mobile:mt-3 hero-gap-buttons flex flex-col gap-4 h-short:gap-2 h-mobile:gap-1.5 sm:flex-row sm:h-short:gap-4"
        >
          <Link
            href="/strecken"
            className="rounded-2xl border-2 border-white/20 bg-white/10 px-8 py-3.5 h-xshort:py-2.5 h-mobile:py-2.5 text-sm font-semibold uppercase tracking-widest text-white lg:backdrop-blur-sm transition-colors hover:border-white/40 hover:bg-white/20"
          >
            Strecken
          </Link>
          <Link
            href="/galerie"
            className="rounded-2xl border-2 border-white/20 bg-white/10 px-8 py-3.5 h-xshort:py-2.5 h-mobile:py-2.5 text-sm font-semibold uppercase tracking-widest text-white lg:backdrop-blur-sm transition-colors hover:border-white/40 hover:bg-white/20"
          >
            Galerie
          </Link>
          <AnmeldeLink
            className="glow-orange rounded-2xl bg-koder-orange px-8 py-3.5 h-xshort:py-2.5 h-mobile:py-2.5 text-sm font-semibold uppercase tracking-widest text-white transition-all hover:bg-koder-orange-bright"
          >
            Zur Anmeldung
          </AnmeldeLink>
        </motion.div>
        <motion.p
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.68 }}
          className="mt-4 h-short:mt-2 h-xshort:mt-1 text-sm text-white/80 [text-shadow:0_1px_2px_rgba(0,0,0,0.8)]"
        >
          Online-Anmeldeschluss: {EVENT.onlineAnmeldeschlussAnzeige}
        </motion.p>
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.75 }}
          className="mt-6 h-short:mt-3 h-xshort:mt-2 h-mobile:mt-2 hero-gap-fass"
        >
          <Link
            href="/fassjagd"
            className="text-sm font-semibold uppercase tracking-widest text-koder-orange-bright hover:underline [text-shadow:0_1px_2px_rgba(0,0,0,0.8)]"
          >
            Fassjagd · Wer holt das Fass?
          </Link>
        </motion.div>
      </motion.div>

      {/* No bottom fade — avoids flicker line at video-to-content transition */}
    </section>
  );
}
