// Work carousel media per project (docs/REDESIGN-1220.md). Owned by Claude; capture lanes deliver files into
// public/work-media/ and Claude updates the paths here. Read by components/work/**.

export type WorkMedia = {
  /** video: a capture that autoplays when the panel opens. live: the real site in a scaled iframe that reloads on
   *  entry so its own intro plays (only sites that allow framing). slides: real screenshots animated in sequence. */
  kind: "video" | "live" | "slides";
  mp4?: string;
  webm?: string;
  poster: string;
  /** live: the URL framed; video stays as the fallback for phones, reduced motion and failure. */
  src?: string;
  slides?: string[];
  /** Portrait device capture shown in a phone frame beside the main media (Handled, FitTrack). */
  phone?: { mp4: string; webm?: string; poster: string };
};

export const WORK_MEDIA: Record<string, WorkMedia> = {
  puzzled: { kind: "video", mp4: "/puzzled/showcase.mp4", webm: "/puzzled/showcase.webm", poster: "/puzzled/poster.webp" },
  handled: { kind: "video", mp4: "/work-media/handled-deck.mp4", webm: "/work-media/handled-deck.webm", poster: "/work-media/handled-deck.webp", phone: { mp4: "/work-media/handled-phone.mp4", webm: "/work-media/handled-phone.webm", poster: "/work-media/handled-phone.webp" } },
  "totaltex-web": { kind: "video", mp4: "/work-media/totaltex-web-load.mp4", webm: "/work-media/totaltex-web-load.webm", poster: "/work-media/totaltex-web-load.webp" },
  "totaltex-ops": { kind: "slides", poster: "/totaltex-ops/ops-1.webp", slides: ["/totaltex-ops/ops-1.webp", "/totaltex-ops/ops-2.webp", "/totaltex-ops/ops-3.webp"] },
  sadman: { kind: "video", mp4: "/work-media/sadman-load.mp4", webm: "/work-media/sadman-load.webm", poster: "/work-media/sadman-load.webp" },
  // TODO(media): Meridian needs a sanitised demo capture; poster until then.
  meridian: { kind: "video", poster: "/studio/composite.webp" },
  fittrack: { kind: "video", poster: "/work-media/fittrack-shot-1.webp", phone: { mp4: "/work-media/fittrack-device.mp4", webm: "/work-media/fittrack-device.webm", poster: "/work-media/fittrack-device.webp" } },
};
