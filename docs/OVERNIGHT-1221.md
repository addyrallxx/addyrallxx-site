# Overnight 2026-12-21: smoothness first (spec of record)

Owner's bar, his words: "butter smooth", "very immersive motion experience", "without the jitters", "The visual experience is all that I care about", "I don't want to compromise resolution for cheap fixes". Priority: 1 performance and smoothness, 2 visual quality, 3 everything else.

## Rules for every lane
- Read C:/Users/adnan/.claude/tools/router/worker-rules.md. Work ONLY in your worktree and ONLY on your files. No commits, no pushes, no stash, no new dependencies. No em or en dashes.
- Copy lives in lib/content.ts and is Claude's. Never edit it or add user-facing strings; if one is missing, put TODO(copy) in your report.
- No eyebrows, no numbers beside headings, no labels in the 3D room, no glows, no gradients on text except where asked.
- Motion: slow and Apple-like. transform and opacity only. No layout reads in scroll handlers, no React state per frame, no top/left/width/height animation, no filter animation on large layers. Scene moves ease in and out over 0.9 to 1.6 s; UI feedback stays 150 to 300 ms. Reduced motion always has a still version.
- NOTHING may be created, measured or refreshed in the middle of a scroll. Create ScrollTriggers, import chunks and decode first frames inside onWarm() from lib/warm.ts, which the loader runs before it opens. Never call ScrollTrigger.refresh() yourself.
- Section heights are final at first paint (reserve space with CSS), so no pin moves later.
- Offscreen means idle: no rAF, no video playing, no canvas drawing outside the viewport.
- Never lower image, video or model quality to win speed.
- window.__lenis is the only scroller. Scroll runs at display refresh rate (240 Hz here), so a scrubbed frame must cost under 3 ms.

## Lanes
| Lane | Who | Owns |
|---|---|---|
| Loader, room engine, hero, notebook dive, smooth scroll | Claude | components/intro, components/room/room-engine.ts, room-scene.tsx, room.css, rgb.ts, notebook-overlay.tsx, components/sections/hero*, components/smooth-scroll.tsx, app/, lib/ |
| Work carousel | Gemini | components/work/** except captures, components/ui/scroll-video.* |
| Handled deck re-capture | Gemini | assets-src/capture/**, public/work-media/handled-deck.* |
| PC lighting panel and desktop OS | Gemini | components/room/pc-menu.*, components/room/os/** |
| Story, side projects, kinetic type, skills | Gemini | components/sections/info.*, alongside-school.*, taste.*, method.*, tools.*, components/ui/word-reveal.* |
| Zipper | Codex | components/ui/journey-zipper.tsx, components/sections/journey.* |
| Blender assets (E92, shelf, Puzzled object) | Codex | assets-src/room/** (exports go there; Claude installs them) |
| Smoothness harness | Codex | scripts/smooth-check.mjs |

## Round 2 (07:20): weight, last stalls, phones
Budgets are in GOAL.md. Baseline first load: 57.5 MB desktop, 45.6 MB phone, opening ends at 12.8 s and 13.1 s.
| Lane | Who | Owns |
|---|---|---|
| Media weight and loading order | Codex | components/work/work-carousel.tsx, lib/work-media.ts, components/ui/journey-zipper.tsx, components/ui/scroll-video.*, components/ui/section-reveal-preload.tsx, public/work-media, public/puzzled/*.mp4 and *.webm, public/journey-ashform |
| Phone: home page sections and shared base | Gemini | app/globals.css, app/f12.css, app/f13.css, components/sections/*.css, components/services/*.css, components/work/*.css |
| Phone: menu, room overlays, inner pages | Gemini | components/chrome/**, components/room/os/**, components/room/pc-menu.*, components/school/**, app/school/**, app/work/** |
| Opening, tour, room engine | Claude | components/intro, components/room/*.ts, room-scene.tsx, room.css, app/layout.tsx |
