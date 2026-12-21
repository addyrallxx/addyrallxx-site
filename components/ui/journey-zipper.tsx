// Native-size Blender sequence player, mounted by the Journey section during warm-up.
const FRAMES = 240;
const WARM_FRAMES = 24;
const DECODE_WINDOW = 48;
const DECODE_BATCH = 6;
const DOWNLOAD_BATCH = 6;
const PAINT_INTERVAL = 1000 / 60;
const MAX_STEP = 2.5;

type DataConnection = EventTarget & { saveData?: boolean };

/** Decode WebP off the page thread and transfer the resulting native-size bitmap. */
function zipperDecoder() {
  const source = URL.createObjectURL(new Blob([`
    self.onmessage = async ({ data: { id, blob } }) => {
      try {
        const image = await createImageBitmap(blob);
        self.postMessage({ id, image }, [image]);
      } catch {
        self.postMessage({ id });
      }
    };
  `], { type: "text/javascript" }));
  const pending = new Map<number, (image?: ImageBitmap) => void>();
  let worker: Worker | undefined;
  let id = 0;

  /** Release the worker and settle every decode waiting for a reply. */
  function dispose() {
    worker?.terminate();
    worker = undefined;
    pending.forEach(resolve => resolve());
    pending.clear();
    URL.revokeObjectURL(source);
  }
  try {
    worker = new Worker(source);
    worker.onmessage = ({ data }: MessageEvent<{ id: number; image?: ImageBitmap }>) => {
      pending.get(data.id)?.(data.image);
      pending.delete(data.id);
    };
    worker.onerror = dispose;
  } catch {
    dispose();
  }
  return {
    /** Fall back to the browser decoder on engines that block Blob workers. */
    async bitmap(blob: Blob) {
      if (!worker) return createImageBitmap(blob);
      const job = ++id;
      const result = new Promise<ImageBitmap | undefined>(resolve => pending.set(job, resolve));
      worker.postMessage({ id: job, blob });
      const image = await result;
      if (!image && worker) throw new Error("Undecodable zipper frame");
      return image;
    },
    dispose,
  };
}

/** Give network and decode work a turn outside the scrub callback. */
export function journeyIdle(work: () => void, timeout = 500) {
  if (!window.requestIdleCallback) {
    const timer = window.setTimeout(work, 32);
    return () => clearTimeout(timer);
  }
  const callback = window.requestIdleCallback(work, { timeout });
  return () => window.cancelIdleCallback(callback);
}

/** Buffer compressed frames separately from the directional decoded window. */
export function mountJourneyZipper(
  host: HTMLElement,
  size: 960 | 1920,
  reduced: boolean,
  advanceTimeline: (progress: number) => void,
) {
  const stride = size === 960 ? 2 : 1;
  const frameCount = FRAMES / stride;
  const last = frameCount - 1;
  const section = host.closest(".journey")!;
  const canvas = host.querySelector("canvas")!;
  const ctx = canvas.getContext("2d", { alpha: false })!;
  const connection = (navigator as Navigator & { connection?: DataConnection }).connection;
  const lifetime = new AbortController();
  const decoder = zipperDecoder();
  const blobs = new Map<number, Blob>();
  const images = new Map<number, ImageBitmap>();
  const failed = new Set<number>();
  const downloading = new Set<number>();
  const decoding = new Set<number>();
  let background = new AbortController();
  let visible = false, warmStarted = false, warmed = false, fetching = false;
  let backgroundReady = false;
  let backgroundTimer = 0;
  let index = reduced ? last : 0, target = index, requested = index, shown = -1;
  let direction = 1, paints = 0, raf = 0, deadline = 0;
  let cancelDecode: (() => void) | undefined;
  let cancelFetch: (() => void) | undefined;

  const attempts = new Map<number, number>();
  /** A frame that could not be loaded borrows its closest good neighbour. */
  function stand(frame: number) {
    let f = frame;
    while (failed.has(f) && f > 0) f--;
    while (failed.has(f) && f < last) f++;
    return f;
  }

  /** Paint the exact timeline sample, or leave the previous pixels intact. */
  function paint(progress: number) {
    const sample = progress * last;
    if (!visible || document.hidden || Math.abs(sample - shown) < .0001) return;
    const lower = Math.floor(sample), upper = Math.ceil(sample);
    const first = images.get(stand(lower)), second = images.get(stand(upper));
    if (!first || !second) return;

    if (canvas.width !== first.width || canvas.height !== first.height) {
      canvas.width = first.width;
      canvas.height = first.height;
    }
    ctx.drawImage(first, 0, 0);
    if (upper !== lower) {
      ctx.globalAlpha = sample - lower;
      ctx.drawImage(second, 0, 0);
      ctx.globalAlpha = 1;
    }
    shown = sample;
    host.dataset.frame = String(sample);
    host.dataset.paints = String(++paints);
    host.dataset.ready = "true";
  }

  /** Advance the whole scene at display pace, holding when either blend neighbour is missing. */
  function tick(now: number) {
    raf = 0;
    if (!visible || document.hidden) return;
    if (now + 1.6 < deadline) {
      requestDraw();
      return;
    }

    const distance = target - index;
    let sample = shown < 0 ? index : Math.abs(distance) < .03 ? target
      : index + Math.sign(distance) * Math.min(Math.abs(distance) * .14, MAX_STEP / stride);
    const lower = Math.floor(sample), upper = Math.ceil(sample);
    const newWindow = lower !== Math.floor(requested);
    requested = sample;
    if (newWindow) queueDecode();
    if (!images.has(stand(lower)) || !images.has(stand(upper))) {
      queueDecode();
      if (connection?.saveData) queueFetch();
      // An integer frame inside this step can carry motion while the next blend pair decodes.
      const step = sample > index ? 1 : -1;
      sample = step > 0 ? lower : upper;
      while ((sample - index) * step > 0 && !images.has(stand(sample))) sample -= step;
      if ((sample - index) * step <= 0) return;
    }

    index = sample;
    deadline = Math.max(deadline + PAINT_INTERVAL, now + PAINT_INTERVAL * .8);
    advanceTimeline(index / last);
    // A stationary timeline does not dispatch onUpdate for its opening sample.
    paint(index / last);
    requestDraw();
  }

  /** Render on demand, including after a decode completes at a stationary scroll position. */
  function requestDraw() {
    if (raf || !visible || document.hidden || (target === index && Math.abs(shown - index) < .0001)) return;
    raf = requestAnimationFrame(tick);
  }

  /** Keep both blend neighbours first, then bias the remaining slots toward travel. */
  function decodeOrder() {
    if (reduced) return [last];
    const lower = Math.floor(requested), upper = Math.ceil(requested);
    const order = lower === upper ? [lower] : [lower, upper];
    if (connection?.saveData) return order;

    const start = Math.max(0, Math.min(frameCount - DECODE_WINDOW, lower - (direction > 0 ? 14 : 33)));
    const end = start + DECODE_WINDOW - 1;
    // Two steps ahead for every step behind, while retaining the whole window for reversal.
    for (let distance = 1; order.length < DECODE_WINDOW; distance++) {
      const ahead = (direction > 0 ? upper : lower) + direction * distance;
      const behind = (direction > 0 ? lower : upper) - direction * Math.ceil(distance / 2);
      if (ahead >= start && ahead <= end) order.push(ahead);
      if (distance % 2 && behind >= start && behind <= end) order.push(behind);
    }
    return order;
  }

  /** Retain one compressed copy per frame and discard work if its signal is aborted. */
  async function download(frame: number, signal: AbortSignal, priority: "auto" | "low") {
    if (signal.aborted || blobs.has(frame) || failed.has(frame) || downloading.has(frame)) return;
    downloading.add(frame);
    try {
      const name = String(frame * stride).padStart(3, "0");
      const response = await fetch(`/journey-ashform/zip-${size}/${name}.webp`, { signal, priority });
      if (!response.ok) throw new Error("Missing zipper frame");
      blobs.set(frame, await response.blob());
    } catch {
      // A dropped request gets two more tries; after that the nearest frame stands in for it.
      const tries = (attempts.get(frame) ?? 0) + 1;
      attempts.set(frame, tries);
      if (signal.aborted) return;
      if (tries >= 3) failed.add(frame);
      else window.setTimeout(() => { if (!lifetime.signal.aborted) void download(frame, lifetime.signal, priority).then(queueDecode); }, 700 * tries);
    } finally {
      downloading.delete(frame);
    }
  }

  /** Decode asynchronously and close results which finish after disposal. */
  async function decode(frame: number) {
    const blob = blobs.get(frame);
    if (!blob || images.has(frame) || failed.has(frame) || lifetime.signal.aborted) return;
    try {
      const image = await decoder.bitmap(blob);
      if (!image) return;
      if (lifetime.signal.aborted) image.close();
      else images.set(frame, image);
    } catch {
      failed.add(frame);
    }
  }

  /** Refill the decoded window in background tasks without making one slow decode hold up the pool. */
  function queueDecode() {
    if (!warmed || decoding.size >= DECODE_BATCH || cancelDecode || lifetime.signal.aborted || document.hidden) return;
    const timer = window.setTimeout(() => {
      cancelDecode = undefined;
      if (lifetime.signal.aborted || document.hidden) return;
      const order = decodeOrder();
      const batch = order.filter(frame => blobs.has(frame) && !images.has(frame) && !decoding.has(frame) && !failed.has(frame))
        .slice(0, DECODE_BATCH - decoding.size);
      for (const frame of batch) {
        decoding.add(frame);
        void decode(frame).then(() => {
          decoding.delete(frame);
          if (images.size > DECODE_WINDOW) {
            const currentOrder = new Set(decodeOrder());
            for (const [key, image] of images) {
              if (currentOrder.has(key)) continue;
              image.close();
              images.delete(key);
              break;
            }
          }
          requestDraw();
          queueDecode();
        });
      }
    }, 0);
    cancelDecode = () => clearTimeout(timer);
  }

  /** Fill the compressed cache on idle turns, prioritizing the current window. */
  function queueFetch() {
    if (!backgroundReady || reduced || fetching || cancelFetch || lifetime.signal.aborted || document.hidden) return;
    if (connection?.saveData && !visible) return;
    cancelFetch = journeyIdle(async () => {
      cancelFetch = undefined;
      if (lifetime.signal.aborted || document.hidden) return;
      const saving = connection?.saveData;
      if (saving && !visible) return;
      const order = decodeOrder();
      if (!saving) {
        const rest = new Set(order);
        for (let frame = WARM_FRAMES; frame < frameCount; frame++) {
          if (!rest.has(frame)) order.push(frame);
        }
      }
      const batch = order.filter(frame => !blobs.has(frame) && !failed.has(frame) && !downloading.has(frame))
        .slice(0, DOWNLOAD_BATCH);
      if (!batch.length) return;
      fetching = true;
      const signal = saving ? lifetime.signal : background.signal;
      await Promise.all(batch.map(frame => download(frame, signal, "low")));
      fetching = false;
      queueDecode();
      queueFetch();
    });
  }

  /** Wake after visibility or data-saving changes, and cancel speculative requests on Save-Data. */
  function wake() {
    if (connection?.saveData) background.abort();
    else if (background.signal.aborted) background = new AbortController();
    requestDraw();
    queueDecode();
    queueFetch();
  }

  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    host.dataset.running = String(visible && !document.hidden);
    wake();
  });
  observer.observe(section);

  /** Release the remaining frames after the opening and the first proximity or timeout signal. */
  function allowBackground() {
    backgroundReady = true;
    clearTimeout(backgroundTimer);
    proximity?.disconnect();
    queueFetch();
  }

  /** The hidden tour must never count as visitor proximity. */
  function opening() {
    const phase = document.documentElement.dataset.intro;
    return phase === "running" || phase === "exiting";
  }

  let proximity: IntersectionObserver | undefined;
  /** Sample the section distance in viewport heights after opening or resizing. */
  function observeProximity() {
    if (!backgroundTimer || backgroundReady) return;
    proximity?.disconnect();
    proximity = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && !opening()) allowBackground();
    }, { rootMargin: `${window.innerHeight * 3}px 0px` });
    proximity.observe(section);
  }
  window.addEventListener("resize", observeProximity);

  /** Start the timeout at the end of the opening and resample the actual scroll position. */
  function checkOpening() {
    if (!warmStarted || reduced || backgroundReady || opening() || backgroundTimer) return;
    backgroundTimer = window.setTimeout(allowBackground, 4000);
    observeProximity();
  }

  const intro = new MutationObserver(checkOpening);
  intro.observe(document.documentElement, { attributes: true, attributeFilter: ["data-intro"] });
  /** Keep visibility diagnostics current and wake an interrupted idle queue. */
  function visibility() {
    host.dataset.running = String(visible && !document.hidden);
    wake();
  }
  document.addEventListener("visibilitychange", visibility);
  connection?.addEventListener("change", wake);

  return {
    /** Fetch the opening run during the loader and prime the first paint. */
    async warm() {
      warmStarted = true;
      checkOpening();
      const first = reduced ? [last] : Array.from({ length: WARM_FRAMES }, (_, frame) => frame);
      await Promise.all(first.map(async (frame, offset) => {
        await download(frame, lifetime.signal, "auto");
        if (offset < 2) {
          await decode(frame);
          requestDraw();
        }
      }));
      warmed = true;
      wake();
    },
    /** Update the destination without decoding or drawing in the scroll callback. */
    seek(progress: number) {
      target = progress * last;
      if (!visible && shown < 0) requested = index = target;
      const nextDirection = target < index ? -1 : 1;
      if (direction !== nextDirection) {
        direction = nextDirection;
        queueDecode();
      }
      requestDraw();
    },
    paint,
    /** Restrict pointer motion to the active stage. */
    isVisible() {
      return visible && !document.hidden;
    },
    /** Release network, decoded memory, callbacks and observers when leaving the page. */
    dispose() {
      lifetime.abort();
      background.abort();
      decoder.dispose();
      cancelDecode?.();
      cancelFetch?.();
      cancelAnimationFrame(raf);
      observer.disconnect();
      intro.disconnect();
      window.removeEventListener("resize", observeProximity);
      proximity?.disconnect();
      clearTimeout(backgroundTimer);
      document.removeEventListener("visibilitychange", visibility);
      connection?.removeEventListener("change", wake);
      images.forEach(image => image.close());
      images.clear();
      blobs.clear();
    },
  };
}
