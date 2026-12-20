// Advances native lazy images ahead of section reveals. Mounted by the root layout.
"use client";

import { useEffect } from "react";

/** Warm responsive images before entry without issuing a separate fetch. */
export function SectionImagePreload() {
  useEffect(() => {
    if (!("IntersectionObserver" in window)) return;

    const selector = 'img[loading="lazy"]';
    const near = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const image = entry.target as HTMLImageElement;
        image.loading = "eager";
        near.unobserve(image);
      }
    }, { rootMargin: "150% 0px" });

    // Track media swapped by route transitions or mounted by a section.
    const update = (node: Node, adding: boolean) => {
      if (!(node instanceof Element)) return;
      const watch = (image: Element) => {
        if (adding && image.isConnected) near.observe(image);
        else near.unobserve(image);
      };
      if (node.matches(selector)) watch(node);
      node.querySelectorAll(selector).forEach(watch);
    };

    update(document.body, true);
    const changes = new MutationObserver(records => {
      for (const record of records) {
        record.removedNodes.forEach(node => update(node, false));
        record.addedNodes.forEach(node => update(node, true));
      }
    });
    changes.observe(document.body, { childList: true, subtree: true });

    return () => {
      changes.disconnect();
      near.disconnect();
    };
  }, []);

  return null;
}
