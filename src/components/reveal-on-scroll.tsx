"use client";

import { useEffect } from "react";

/**
 * Fades `[data-reveal]` sections in as they scroll into view. Content is
 * visible in the server HTML; hiding only starts once this has run, and
 * anything already on screen is revealed first, so nothing flickers. Skipped
 * entirely when the user prefers reduced motion.
 */
export default function RevealOnScroll() {
  useEffect(() => {
    if (!("IntersectionObserver" in window)) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const root = document.documentElement;
    const elements = Array.from(document.querySelectorAll<HTMLElement>("[data-reveal]"));
    const viewportHeight = window.innerHeight;
    for (const element of elements) {
      const bounds = element.getBoundingClientRect();
      if (bounds.top < viewportHeight && bounds.bottom > 0) element.classList.add("is-revealed");
    }
    root.classList.add("reveal-ready");

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.add("is-revealed");
          observer.unobserve(entry.target);
        }
      },
      { rootMargin: "0px 0px -10% 0px" },
    );
    for (const element of elements) {
      if (!element.classList.contains("is-revealed")) observer.observe(element);
    }

    return () => {
      observer.disconnect();
      root.classList.remove("reveal-ready");
    };
  }, []);

  return null;
}
