import { useEffect, type RefObject } from "react";

/**
 * Scroll reveals for marketing pages. Elements marked `data-reveal` start
 * hidden only after this hook runs, so content stays visible without
 * JavaScript and for crawlers. Reduced-motion users get no animation.
 * Children of `data-reveal-stagger` animate one after another via `--i`.
 */
export function useReveal(root: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const element = root.current;
    if (!element || typeof IntersectionObserver === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.add("is-in");
          observer.unobserve(entry.target);
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.12 },
    );

    const watch = () => {
      element.querySelectorAll<HTMLElement>("[data-reveal-stagger]").forEach((group) => {
        Array.from(group.children).forEach((child, index) =>
          (child as HTMLElement).style.setProperty("--i", String(Math.min(index, 8))),
        );
      });
      element
        .querySelectorAll("[data-reveal]:not(.is-in), [data-reveal-stagger]:not(.is-in)")
        .forEach((node) => observer.observe(node));
    };

    element.classList.add("reveal-on");
    watch();
    // Sections that load data later (reviews, best sellers) mount new nodes.
    const mutations = new MutationObserver(watch);
    mutations.observe(element, { childList: true, subtree: true });

    return () => {
      observer.disconnect();
      mutations.disconnect();
      element.classList.remove("reveal-on");
    };
  }, [root]);
}
