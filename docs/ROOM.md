# ROOM: the home hero as Adnan's room (direction of record, 2026-12-20)

Owner: Claude (lead). Inputs: Astra teardown (codex done/q800 result) and Gemini Helium teardown
(raw-assets/room-ref/gem-teardown.md) of the reference clip raw-assets/room-ref/clip.mp4.
This replaces the current Hero section on `/`. Everything below the hero stays for now.

## 1. Thesis
A real-time 3D room at Calgary blue hour: Rockies and city lights outside, warm 3000 K practicals inside.
Everything on the desk and shelves is real work you can click. The reference room could belong to any
YouTuber; ours tells Dhaka to Calgary through objects: TotalTex thread and the notebook (Dhaka) on a desk
looking out at the Rockies (Calgary). Signature detail: one copper thread runs from a TotalTex cone across
the desk into the notebook binding, and on scroll that same thread carries into the Journey ribbon.

## 2. Decisions (made, not options)
- Pipeline: hybrid. Headless Blender (bpy) builds modular GLBs; lighting baked (AO plus lightmap atlas,
  Cycles on CPU or a Colab H100/A100, never the laptop GPU for the hero bake); three.js r185 renders it live
  with the existing gsap/lenis stack; DOM for cards, the computer OS and the notebook. No new runtime
  dependency (three/examples/jsm loaders are in the package already).
- No real-time shadows, no full-scene bloom (one selective emissive pass at most), no realtime reflections.
- Palette #18 Ash Form (vault colour-palettes-alive): chrome charcoal #242329, mist ink #BECFD4,
  copper #DF855D as THE accent (thread, active hotspot, Meridian's core ring). It also matches Meridian's own
  design system, so the monitor and the site agree. No navy, no gold, no glows on UI.
- Light temperatures: window 7000 K, shelf LED strips 3000 K, desk lamp 3500 K, monitor 6000 K. Monitor
  about 0.7 stops brighter than nearby wood.
- RGB tower: Adnan wants real RGB. It gets it, as a slow curated drift (copper to teal to violet, 12 s loop,
  never rainbow strobe). Case design waits for Adnan's references.
- The seven link pills are cut. Navigation is the room itself plus the existing site chrome.
- The recruiter path is never gated: HERO.facts stay readable on top of the room, every card has a direct
  link, and scrolling always works.

## 3. bar.md (5 to 7 visible mechanisms, numbers)
1. First paint is a matching poster frame in under 1.2 s on desktop broadband; the live scene crossfades over
   it (300 ms) when the GLB is ready. Never a blank canvas.
2. Idle life without anyone touching it: PC fans 0.35 rev/s, 20 to 35 dust motes in the window light, clouds
   drift 90 s per cycle, city lights twinkle (2 to 4 percent of windows change per 10 s), Meridian on the
   monitor updates one readout every 6 to 9 s, RGB drift 12 s. Nothing else moves.
3. Pointer parallax: camera translates up to 7 cm x, 3 cm y, yaws 2 degrees, damped 350 ms. No auto orbit.
4. Hotspots: 6 px core, 24 px ring, 48 px hit area; hover grows the ring to 32 px in 160 ms and shows a label
   pill; occluded markers hide; object meshes are clickable too.
5. Focus moves: in 950 ms, between targets 600 ms, out 800 ms, power3.inOut. Card slides in 220 ms.
6. Computer entry: 1.2 s dolly until the screen corners meet the viewport, then a 120 ms crossfade to the DOM OS.
   Esc and a persistent back control restore the previous camera.
7. 60 fps desktop (p95 frame under 16.7 ms on the RTX 3060 laptop at DPR 1.5), stable 30 fps phone, 180k / 65k
   visible triangles, at most 65 / 35 draw calls, scene transfer at most 6 MB / 3 MB.

## 4. Layout (metres; floor y=0, back wall z=0, room x -2.1..2.1, depth 3.6, ceiling 2.7)
Desktop home camera: pos (0.35, 1.45, 3.1) looking at (0.35, 1.15, 0), vertical FOV 40.
Phone camera (separate composition, not a crop): pos (0.6, 1.4, 3.7) looking at (0.6, 1.3, 0), FOV 52.
| id | object | centre |
|---|---|---|
| window | back-wall window, Calgary blue hour, 3 parallax layers (sky, Rockies, city) | x -1.4, y 1.6, z 0 |
| monitor | 34 in ultrawide running Meridian | 0.75, 1.12, 0.22 |
| pc | tempered-glass RGB tower on the desk, right end | 1.6, 0.98, 0.30 |
| e92 | 1:18 E92 on the upper shelf, front three-quarter to camera | 1.25, 2.00, 0.12 |
| totaltex | six thread cones on a stand, upper shelf left | 0.30, 2.00, 0.12 |
| puzzled | small vertical display on the lower shelf playing the Puzzled showcase | 0.35, 1.66, 0.10 |
| handled | phone on a stand (Handled screen) | 1.22, 0.84, 0.35 |
| fittrack | tablet on desk left, tilted (FitTrack screen) | 0.02, 0.80, 0.38 |
| notebook | TotalTex notebook, front of desk, slightly open, copper thread into the binding | 0.45, 0.76, 0.55 |
Also: walnut slat wall behind the desk (x -0.4..2.0) with two shelves (y 1.55, 1.95) and 3000 K strips under
each, desk top y 0.74 (x -0.2..1.8, depth 0.7), keyboard, mouse, desk mat (felt texture), mug, desk lamp,
chair cropped lower left, plant by the window, floor lamp right corner.

## 5. Pinned interfaces (parallel builders must not change these)
- `lib/room/manifest.ts`: `ROOM_HOTSPOTS` (id, anchor, camera, action) and `ROOM_CAMERAS`. Copy is in
  `lib/content.ts` `ROOM` (Claude owns it).
- GLB contract (every room GLB in `public/room/`): Y-up metres, same origin as section 4. Named nodes;
  empties `hs_<id>` (hotspot anchor) and `cam_<id>` (camera position, -Z looks at target) override the
  manifest numbers when present. Emissive materials: `led_*`, `screen_monitor`, `screen_phone`,
  `screen_tablet`, `screen_puzzled`, `rgb_*`, `angel_eyes`, `tail_lights`. Spinning parts: `fan_*`.
- Events on window: `room:progress` (CustomEvent detail { p: 0..1 }, real loading progress) and
  `room:ready` (first live frame drawn). The preloader listens to these; the existing `intro:done` event and
  `data-intro` contract stay as they are for the rest of the site.
- Overlays: `<RoomOS open onClose />` in `components/room/os/room-os.tsx`;
  `<NotebookOverlay open onClose />` in `components/room/notebook-overlay.tsx`.

## 6. Preloader (replaces the 000 to 100 counter)
Ash charcoal ground. One copper thread draws itself across the screen and stitches Adnan's name (real
progress drives the draw, no fake counter, no minimum wait). When `room:ready` fires: the thread pulls taut
(200 ms), the ground splits along it and opens (700 ms, expo.inOut) onto the room poster/live scene, then the
shelf strips rise 350 ms, the monitor wakes 180 ms later, the camera settles forward 10 cm over 900 ms.
Ceiling 4 s, then it exits anyway. Reduced motion: no draw, a 200 ms fade.

## 7. Scroll out
The first 0.8 viewport heights of scroll tilt the camera down toward the notebook and copper thread, fade
room UI, then the page moves on; the thread hands off to the Journey ribbon. Room rendering stops when the
hero is offscreen or the tab is hidden (document.hidden only, never blur).

## 8. Phone and fallbacks
Separate phone camera and hotspot set (phone and tablet merge into one hotspot). No gyroscope. Reduced
motion, no WebGL, or save-data: the poster image with the same hotspots as DOM buttons.

## 9. Open risks
- The public notebook flipbook must be checked for bank details, account numbers and street addresses
  (PLAN section 7) before it is embedded.
- E92 brief said M Sport bumpers; the real car has M3 style bumper and skirts and Hankook Ventus RS4 tyres
  (CAR in lib/content.ts). Fix pass queued after the first build.
- PC tower look waits on Adnan's reference images.

## 10. Round-two corrections (Astra q802, adopted 2026-12-20)
- Desktop home camera (0.20, 1.45, 3.40) -> (0.20, 1.31, 0), FOV 42: window, TotalTex and E92 markers land at
  (154,101), (756,136), (1101,158) at 1440x900, clear of the nav. Facts get reserved screen space tested against markers.
- Phone: two framings at z 3.5, FOV 56: home x 0.25 and right x 1.00, joined by a 450 ms horizontal pan (swipe or
  an arrow control). PC and the Handled phone stand live in the right framing. The window keeps its own hotspot.
- Thread: five cones on the upper shelf, the sixth on the desk at (-0.10, 0.815, 0.22), 15 cm tall. The copper thread
  runs from it around the tablet's left edge into the notebook binding. Keyboard stays clear.
- Monitor entry: dolly ends at z 0.90 where the 79.4 x 34 cm screen matches viewport WIDTH; the bezel stays, then
  the DOM screen expands vertically over 240 ms. (Replaces "corners meet the viewport".)
- Preloader: the poster shows immediately; the copper thread draws OVER it; the opaque charcoal phase is capped at
  600 ms; a 450 ms reveal overlaps a 650 ms settle. The full name stitch plays on the first visit only; repeat
  visits get the 450 ms reveal. The poster is interactive from first paint.
- Phase 2 idea (approved by Claude, after the base ships): click the desk cone and a fictional trims order travels
  the copper thread (6 s, skippable): the notebook opens to the product, Meridian receives it, the monitor resolves
  into the TotalTex Ops workflow. Synthetic data only.

## 11. Penthouse pass (Adnan, 2026-12-20 06:59, adopted)
Adnan: the room is a carbon copy of the reference; make it a modern, aesthetic penthouse. Changes:
- Corner glass: floor-to-ceiling glazing on the whole left part of the back wall (x -2.1 to -0.35, y 0.05 to 2.65)
  AND the left side wall (z 0.3 to 3.4), thin black mullions every 1.2 m. The view is a REAL-looking 3D night/blue-hour
  downtown Calgary skyline (towers with lit windows, a few red aviation lights) in front of layered Rocky Mountains
  (Banff silhouettes, 3 to 4 depth layers with atmospheric haze, last light on the peaks), rendered as parallax layers.
- Gaming chair (premium, black with copper stitching) at the desk, turned 20 degrees toward camera; replaces the office chair.
- RGB lamp: a modern floor light bar in the corner by the glass (vertical diffused LED, slow drift copper -> violet -> teal,
  12 s, matched to the PC RGB) plus a cove LED strip in the ceiling edge. Keep the 3000 K shelf strips.
- Penthouse materials: microcement or warm plaster walls, wide oak floor, a low wool rug under the desk, one tall plant
  by the glass, the walnut slat wall kept behind the desk. Reflections of the city faintly in the glass (cheap: a
  low-opacity mirrored backdrop plane), no realtime reflections.
- PC: dark dual-chamber tinted-glass case per Adnan's references (raw-assets/pc-ref/), see the PC job.
Layout, hotspot ids, cameras and the GLB contract (section 5) stay; the window hotspot anchor moves to the glass centre.
