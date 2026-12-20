// Defers below-fold effects until their section is within 1.5 viewport heights.
export function whenNearby(element: Element, start: () => void | (() => void)) {
  let observer: IntersectionObserver;
  let cleanup: void | (() => void);
  const watch = () => {
    observer?.disconnect();
    observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      window.removeEventListener("resize", watch);
      cleanup = start();
    }, { rootMargin: `${Math.ceil(innerHeight * 1.5)}px 0px` });
    observer.observe(element);
  };
  window.addEventListener("resize", watch);
  watch();
  return () => {
    window.removeEventListener("resize", watch);
    observer.disconnect();
    cleanup?.();
  };
}
