"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { TEST_SITE_HOST } from "@/lib/site-url";

function subscribe() {
  return () => {};
}

function getIsTestSite() {
  if (typeof window === "undefined") return false;
  return window.location.hostname === TEST_SITE_HOST;
}

function getServerSnapshot() {
  return false;
}

/** Hinweisleiste auf test.koderlauf.de – nicht indexieren, klar als Test markieren. */
export function TestBanner() {
  const isTest = useSyncExternalStore(subscribe, getIsTestSite, getServerSnapshot);
  const ref = useRef<HTMLDivElement>(null);

  /* Tatsächliche Bannerhöhe als CSS-Variable bereitstellen, damit Inhalte unter dem
     fixierten Header + Banner (z. B. Hero-Maskottchen) nicht verdeckt werden. */
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const root = document.documentElement;
    const update = () => {
      // Abstand von der Header-Unterkante bis zur Banner-Unterkante (inkl. kleiner Lücke dazwischen)
      const headerBottom = document.querySelector("header")?.getBoundingClientRect().bottom ?? 0;
      const extra = Math.max(0, el.getBoundingClientRect().bottom - headerBottom);
      root.style.setProperty("--test-banner-height", `${Math.ceil(extra)}px`);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => {
      observer.disconnect();
      root.style.removeProperty("--test-banner-height");
    };
  }, [isTest]);

  if (!isTest) return null;

  return (
    <div
      ref={ref}
      role="status"
      className="fixed top-[4.5rem] left-0 right-0 z-40 border-b border-amber-500/40 bg-amber-500/95 px-4 py-2 text-center text-xs font-semibold uppercase tracking-widest text-amber-950 sm:top-[4.75rem] sm:text-sm"
    >
      Testumgebung · {TEST_SITE_HOST} · nicht die offizielle Seite
    </div>
  );
}
