# Portfolio rebuild handoff

## 2026-12-21 08:20: round 2, weight, phones, cleanup (current; read this first)
Live on main and level4. Goal and budgets: GOAL.md (rewritten). Lanes and rules: docs/OVERNIGHT-1221.md. Lane reports: assets-src/night-1221/.

| Production build, cold profile | Before round 2 | Now | Budget |
|---|---:|---:|---:|
| Desktop download before the opening ends | 57.5 MB | 24 MB | 22 MB |
| Phone download before the opening ends | 45.6 MB | 12 MB | 9 MB |
| Room painted (desktop) | 9.2 s | about 4 to 5 s | |
| Skills section, phone, 4x CPU slowdown | 24 fps | 46 fps | 60 fps |

Live gate on 716757a: hero to Work worst frame 4.5 ms, p95 about 4.4 ms nearly everywhere, 2 of 32 checks over budget (single frames of 37 and 46 ms).

What changed: clips load only when their slide is near and phones get their own encodes; zipper loads 24 frames first; Services clips play only on screen; rounded corners on Work videos are painted, not clipped (clips cost 40 to 100 ms of GPU program builds); the skills list no longer animates its font width on scroll; phones render the full room at 2x with 1024 and 2048 px textures and drop pixels only if they cannot hold 40 fps; a still of the room covers connections too slow for the 20 s limit. Phone layout system, menu sheet, lighting sheet, desktop overlay and inner pages reworked.

Cleanup: 626 unused tracked files removed (all in git history). Raw models, the deck source and unique originals moved to assets-src (not in git).

Open:
1. Held by a machine guard, needs Adnan to run: `Remove-Item -Recurse -Force assets-src/blender/zv3, scratch-preview` (old red zipper frames, 443 MB, and scratch files).
2. On production (compressed) the opening downloads 21.6 MB on desktop and 9 to 10 MB on a phone, so both sit at their budgets. The room models (about 6 MB) are the next target.
6. One of 14 live phone openings hit the 20 s limit (the first after a deploy) and showed the still. 13 took about 10.4 s. Not reproduced, cause unknown: a cold CDN cache is the first suspect.
3. Physical iPhone, Safari and a real Android are untested. Everything here is Chrome with touch emulation.
4. Lighthouse not re-run.
5. E92 donor model licences still to confirm.

## 2026-12-21 07:05: overnight smoothness run
On level4 and pushed: 6e62ec1 plus this docs commit. **main and production are NOT updated**: auto mode blocked the push to main, Adnan decides. To ship: `git push origin level4:main`, then run `node scripts/smooth-check.mjs https://addyrallxx-site.vercel.app`.
Spec: docs/OVERNIGHT-1221.md. Gates: tsc clean, eslint 0 errors, copy-gate clean, build ok.

What changed and why:
- The "old hero" was public/room/poster.webp under a transparent canvas. It now renders only when WebGL fails. The room wakes half a screen early, and going home from another page waits for room:ready behind the route sheet.
- Opening: components/intro (stitch.ts drawing, stitch-worker.ts, tour.ts, intro.tsx). Drawn in a worker, at least 8.4 s, 20 s cap from mount. It runs lib/warm.ts tasks, walks the page once so Chrome compiles its paint shaders, then dissolves.
- onWarm() replaces every "set up when near" pattern. Never create a ScrollTrigger, import a chunk or call refresh during a scroll.
- Room: one transmission material (the perfume glass) was drawing the whole scene twice. Removed, plus static batching (batch.ts): about 1,350 draws a frame to about 180. Idle renders at 30 fps, full rate while anything moves. RGB is one world-space shader (rgb.ts) driven by the lighting panel (pc-menu.tsx, lib/room/rgb-state.ts).
- Work clips restart at zero in both directions (Handled had a leftover #t=19). Deck re-recorded uncut at 1080p60, 67 s. Meridian slide is a real recording of the room desktop.
- New: E92 v8 (20 draws, lit rings), decanter, gamepad, jigsaw display, desktop OS, notebook dive, side project scenes, info chapters, room stills in public/story.

Measured (1440x900, 240 Hz, cold profile, quiet machine): p95 4.3 ms in nearly every section, page height never changes during scroll, no backward jumps. Hero to Work worst frame 162 ms before, 4.4 ms after.

Open:
1. Two one-off cold-profile stalls: about 67 ms at the first Work handover, about 80 ms entering Work from below. Both are Chrome paint shader compiles, cached after the first visit.
2. Lighthouse not re-run. The long opening will lower the mobile score.
3. Physical phone and Safari not tested.
4. public/room/poster-800.webp is unused; a machine guard held its deletion.
5. Worktrees wt-work, wt-story, wt-roomui, wt-zip, wt-deck in projects/_archive/portfolio (about 2.5 GB) are fully merged and can be removed.
6. Card fan (Other Things) still repeats Handled, TotalTex and the E92. Kept because Adnan tuned it; ask before changing.
7. E92 donor model licences still to confirm. Raw public/room/e92.glb stays uncommitted.

## 2026-12-20 14:55: Level 5 paused for the evening
Live on main and level4: 61c3300 (room round 6 plus E92 v7) on top of f76b4bf and 84efa7b. Gates at that commit: tsc clean, lint 0 errors, build ok.
61c3300 shipped: 2048 walnut PBR desk top (also hides the stale shadow mark), E92 seated by its true lowest tyre vertex (no rear float), a silhouette contact shadow with tyre AO, the mouse moved left, a first performance pass (desktop scroll median 20.7 to 12.5 ms). E92 v7 (Gemini, Cycles GPU renders in assets-src/room/e92/v3/renders/v7-*.png): both angel eyes matched D65 white, 19 inch polished BBS LMs with thinner sidewalls, gold M Brembo calipers and drilled ceramic discs, darker Bernina Grey with baked gold flake maps, 5 percent rear and rear-quarter tint, one gloss carbon for the roof, mirrors, lip and diffuser, a PSM ducktail spoiler. Build scripts: assets-src/room/e92/v3/build_v6.py and build_v7.py.
Usage at pause: Claude 5 h 75 percent (resets about 15:20), week 12 percent; Codex 5 h about 10 percent left (resets 15:30); Gemini 5 h about 46 percent left. Next session starts in a new chat after all three reset: call get_usage, read this section, then ~/.claude/conductor/MISSION.md.
Open issues (nothing is running; all queues empty; cron autopilot deleted; MISSION.md status paused):
1. Scroll stutter at the hero to Work carousel pin boundary: p95 146 ms, max 167 ms on the dev server (median now 12.5 ms). Re-measure on a production build (next build, next start on port 3110, confirm the PID owns the port), then fix. Read raw-assets/perf-trace.md (Codex q829, landed after Gemini's loop started and was never acted on) and raw-assets/report-r6-perf.md first.
2. Cold-start main-thread tasks 153 ms and 127 ms against a 50 ms budget.
3. Re-export the Draco public/room/opt/totaltex.glb and opt/shelfprops.glb to meshopt.
4. Lighthouse not re-run since 61c3300 (last live: mobile 70, desktop 94). Target mobile 80+, desktop 95+, 60 fps idle, scroll and glide at full quality.
5. Not yet checked by eye in the room: E92 v7 paint in room lighting (the PMREM env sets paint envMapIntensity 0.28), camera glide feel, iPad close-up, the room at 390 px. Front tyres sit 0.15 mm above the desk (rake in the GLB); invisible but noted.
6. heading-order a11y at components/work/work-carousel.tsx:918. 12 ESLint warnings (0 errors).
7. E92 donor model licences: confirm and list in the footer credits.
8. Meridian work slide is still a poster; needs a live demo capture.
9. Raw public/room/e92.glb (23.8 MB, v7 export) is modified but deliberately NOT committed: the site loads only public/room/opt/e92.glb. Decide: restore it with git checkout or move raw exports out of public/.
10. Untracked and unreferenced, leave alone: public/icons/playwright.svg and remotion.svg (zero bytes), public/puzzled/showcase-safe.mp4/.webm, public/studio/background.png.
11. Adnan said there is "a lot of stuff" to touch up; he will give the list next session. Wait for it before starting new work.

## 2026-12-20 evening: Level 5 state (current; read this first)
Live on main: 84efa7b (room round 5) on top of bd50785, d995d6b, 9413557, 3ec4c40, cad47c3. Specs: docs/ROOM.md (s1 to s11), docs/REDESIGN-1220.md, docs/BACKLOG-NIGHT-1220.md, docs/BACKLOG-R4-1220.md. Mission and every job id: ~/.claude/conductor/MISSION.md. Vault: wiki/concepts/Portfolio Level 5.md and wiki/projects/portfolio/ (Gemini 772c is updating them).
Shipped: 3D penthouse room hero (photoreal Calgary backdrop v2, E92 with BBS LM and gold M brakes, RGB PC, desk kit with Secretlab Titan and the real TotalTex notebook, shelf props, iPad with FitTrack, Claude Code style monitor with dock, clickable objects with camera glides, no labels), always-on "blue hour stitch" loader (Claude), sheet page transitions (Claude), School page rework, Work carousel with 60 fps captures for all 7 projects (skip bug fixed via ScrollTrigger.sort/refresh after the lazy pin), Services viewer, card fan, Ash Form palette, footer with credits. Lighthouse live: mobile 70, desktop 94.
In flight: Gemini 20261220-134845-build-4f16acc744af E92 v6 (driver angel eye, 19 inch polished LMs, thinner sidewalls, Bernina gold-flake paint, unified carbon, PSM spoiler from raw-assets/spoiler-ref), Gemini ff59 room r6 (desk texture, real contact shadow, rear float, mouse left) plus a 4-iteration performance loop to 60 fps at full quality, Codex q829 performance trace (raw-assets/perf-trace.md feeds ff59), Gemini 772c vault update.
Rules learned today: loader always plays; motion slow and Apple-like; no eyebrows anywhere; no labels in the room; public copy says only "BBS" for wheels; GPU and Colab allowed for renders; Gemini gets big batched jobs with WorkDir = repo root; NOOP or SCOPE_VIOLATION from the Gemini wrapper usually still produced work (check files); always confirm partner usage against reset times; commit by explicit paths, no Co-Authored-By lines.
Next: review E92 v6 renders and room-r6 frames, push, then keep iterating performance and visual quality until Adnan's 60 fps bar is met.


## 2026-12-20 night: Level 5 overnight run (current)
Specs: docs/ROOM.md (s1 to s11), docs/REDESIGN-1220.md, docs/BACKLOG-NIGHT-1220.md (Adnan's 16 overnight items). Mission and job ids: ~/.claude/conductor/MISSION.md. Vault: wiki/concepts/Portfolio Level 5.md and wiki/projects/portfolio/. Preview: next dev on :3300 (Claude's). Landed today: room hero with baked penthouse shell, E92 v3 (donor-built, 96 percent silhouette), PC, TotalTex props v3, preloader, Meridian OS overlay, notebook overlay, Work carousel (Puzzled pattern, autoplaying captures, S26 frames), Services viewer, card fan, Ash Form site pass, zipper re-render, reload-to-top. Not yet committed: Codex q810 commits, pushes level4 and merges main after gates.

## 2026-12-20 Room hero (in flight, nothing committed)

Current. Spec of record: docs/ROOM.md (sections 1 to 10). Mission: ~/.claude/conductor/MISSION.md. The home hero becomes a real-time 3D room (Calgary blue hour, Ash Form palette, copper thread signature) with clickable work objects, a Meridian OS inside the monitor, a TotalTex notebook flipbook and a thread-stitch preloader. Reference clip and teardowns: raw-assets/room-ref/. In flight: Sonnet greybox scene (components/room, hero.tsx), Gemini props / Room OS / preloader, Codex E92 GLB (q801) then room shell GLB (q803), Haiku notebook privacy audit. Waiting on Adnan: RGB PC case references.

## 2026-11-07 Wave 3 final release

This is current; all sections below are historical. Application implementation through a3798bb is pushed to level4 and main, with Vercel production READY and 20 hosted Chrome checks passing at https://addyrallxx-site.vercel.app.

- Completed round2/3: readable three-image Other Things cards, kinetic gradient tool panel preserving all six groups, four full-section service colour floods and vivid editorial media, live satin thread ribbon in Journey (not a globe), verbatim Info bio with 2028/timeline composition, and complete E92 photo framing. Approved sphere gradient retained.
- Inherited Wave3 video, larger nav, route curtains, Method copy and palette work were preserved. Source and both Puzzled outputs remain 1024x576, 30fps, 58s; H264 retains 1740 frames with faststart. q90 images retain native detail.
- Root review fixes include leaf text clipping, shared 60Hz cadence, hidden/offscreen/reduced gates, service contrast, phone footer clearance, clock glyph alignment, true city endpoint framing, correct marquee intrinsic content height and E92 x/xPercent ownership. Removed a legacy numeric school result and repaired copy-gate Unicode regex/canaries.
- Final source gates: TypeScript, copy-gate, targeted ESLint and production build pass. Local real Chrome: 69 dedicated + 239 Level4 + 46 Wave2 + 35 field/video checks pass. All ten frame configurations pass; normal p95 4.3 to 4.5ms, worst 4x 20.9ms, no long tasks. Concurrent field/video: 180 video frames in six seconds, zero drops, p95 4.4ms. Ribbon paints 360 to 361 frames per six-second sample at normal and 4x on desktop/phone.
- Gemini code, test, privacy and visual outputs were independently checked and verdict-stamped. Final visual review found zero blockers across fresh 1440/390 DPR1 captures. Reports distinguish earlier failed attempts from the final serial pass.
- Reports: wave3-report.md and docs/wave3-levelup-audit.md. Full evidence: C:/Users/adnan/AppData/Local/Temp/claude/briefs/w2/wave3-final-*.log, wave3-round3/ and wave3-hosted/. Local server 33692 is stopped and port 3100 is clear; all owned browsers closed.
- Physical phone and Safari are not verified. Untracked PNG originals with WebP twins, showcase-safe videos and two zero-byte SVGs remain excluded. No new dependency, paid asset/API, purchase, stash, broad staging or force push.


## 2026-11-07 Wave 3: premium motion and media

This section is current. All sections below describe historical checkpoints. Implementation through `13b4b04` is committed and pushed to `level4`. Main promotion is pending the final serial browser gate.

- Shipped to previews: the inherited Wave 2 integration, native Puzzled video re-encodes, layered cobalt/navy route curtain, larger navigation rail, half-resolution lit WebGL surface behind the skill globe, eased cursor attraction, scroll drift, bounded object perspective, shorter resume-tone Method copy and clearer ink hierarchy.
- Video source is natively 1024x576, 30fps, 58s. H264 CRF18 slow with faststart and VP9 CRF28 retain that resolution and cadence. Images retain complete frames and q90 responsive delivery from integration. No synthetic upscale, new dependency, paid asset or Pro component.
- Gemini reviews were checked against source and actual Chrome captures. Fixed route backplate geometry, active-nav and phone focus contrast, fan transform ownership across widths, sphere alignment and field stacking, phone projection breakpoint, field-aware icon contrast, settled small-text hinges and clipped glyphs, mobile clock city labels and lifecycle cleanup. Quiet hero space, intentional type occlusion and the pinned video stage remain authored choices.
- Source gates pass: typecheck, copy-gate, production build and targeted ESLint. Method copy passes deslop 5/5. Latest dedicated Chrome suite passes 34 checks, including a visible native-video clone running concurrently with the active field: p95 4.4ms, no long tasks. The production player retains its offscreen pause gate. Final Level 4 and Wave 2 suites are running serially; this is not yet a production acceptance claim.
- Tests now check actual logo fill contrast against the field's conservative minimum luminance .29, retaining the 3:1 graphical threshold. Some brand fills switch to ink for contrast. The former exact TypeScript/Kotlin-on-paper assertions were replaced by the stronger actual-background check. Text thresholds remain 4.5:1; frame limits remain 16.7ms normal, 33ms at 4x CPU and 50ms maximum long task. Magnetic tests verify 100 events coalesce to one active read and no inert reads.
- Evidence and plan: `C:/Users/adnan/AppData/Local/Temp/claude/briefs/w2/wave3-plan.md`, `wave3-report.md`, `wave3-check.log`, `wave3-verify.log`, `wave3-wave2-check.log`, and DPR 1 captures in `wave3/`. Preview branch alias: https://addyrallxx-site-git-level4-addyrallxxs-projects.vercel.app.
- Retained exclusions: original PNG twins, showcase-safe videos and the two zero-byte SVGs remain untracked. Do not stage them. Physical phone and Safari checks remain open. Final cleanup and hosted smoke follow release.

## 2026-11-07 wave 2 (uncommitted)

This is the current working-tree handoff. Older sections below describe historical builds. HEAD remains fb90d30; this integration run did not stage, commit or push.

- Integrated the existing day-only wave 2 build: clip 1 hero portal, clip 7 pinned Work swaps, clip 14 city track, layered Studio depth, service masks and E92 sequence. Seven projects now include Sadman's live portfolio. Its capture contains only the procedural skyline, with no street portraits.
- Fresh complete Ops dashboard and TotalTex homepage captures are 2880x2200 at DPR 2, q90. Ops used only the existing fictional scratch DB on port 54329. Handled and FitTrack primary screens retain native 1290x2796 DPR 3 detail, contain fitting and zero inset padding. Phone frames clear the fixed chrome; older 780px FitTrack gallery sources cap at 260 CSS px for DPR 3 density. Studio assets use native 1585x992 sources instead of upscaling.
- Services now has cobalt type, CTA, progress and media fields. Work paints only the current and preceding beats, selected from the scrubbed playhead. Magnetic links skip offscreen/inert layout reads. Lenis follows live reduced-motion changes; ambient mesh motion uses transforms.
- Final gates: TypeScript, targeted ESLint, copy-gate and build pass. Real Chrome: 241 Level 4, 52 F12 and 46 Wave 2 checks pass, with zero console/runtime/HTTP errors. All ten unchanged frame budgets pass with uninterrupted visibility and zero long tasks. Desktop scroll p95 4.4ms normal / 20.9ms at 4x CPU; phone scroll 4.4ms / 12.6ms. Wipe 4.5ms. Photographed chrome contrast minimum 8.05:1.
- Evidence: C:/Users/adnan/AppData/Local/Temp/claude/briefs/w2/integrate-report.md. Final logs and 1000x900 DPR 1 hero/work/services/e92 captures are in that folder's final/ directory. Exact Studio rates .05/.12/.22, six-pixel pointer axes, fast-scroll continuity, exposed-only magnetic measurements, reduced-motion recovery and all phone images at DPR 3 were checked.
- No task web servers, scratch Postgres or automation Chrome sessions remain. The old chain3 deployment watcher was stopped so writing the report cannot trigger a commit/push. Do not restart it without a new deployment instruction.
- Retained: zero-byte public/icons/remotion.svg and playwright.svg, unreferenced showcase-safe videos and original PNGs. No files deleted. No new dependencies. Gemini adversarial review is the final queue handoff, targeting final/gemini-review.md; its findings are pending. Physical phone, Safari, hosted portfolio acceptance and Claude's editorial copy pass remain open.

## Current state (2026-10-11): Level 4 "Two skies" live in production

- Live at https://addyrallxx-site.vercel.app. Implementation through `8577f6d`; preceding docs checkpoint `06abb7b` is on origin `level4` and `main`. Older handoffs below are historical.
- Shipped: always-night two skies, resume hero, logo globe and sections, stacking Work cards, pinned E92 photos/tach, Contact glyph pit, Work routes, destination wipes and clocks (`17baba9`, `59dcc1b`, `54fcc0f`, `423fbf9`, `388ea1f`, `8622a7d`, `bd670e8`, `4097579`).
- Shipped: metadata labels, kinetic type, meshes, marquees, split flaps, School banner/tree, contrast/accessibility/metadata/404 repairs and active nav (`ab0e4e6`, `519d45d`, `61e3c63`, `e133e83`, `6bde5f2`), plus phone layouts (`8577f6d`). Empty Questions stays hidden.
- F9 records 246 production Chrome assertions and all eight unchanged frame budgets passing, with no console/runtime/HTTP errors. Phone checks use Chrome emulation; physical handset/Safari acceptance remains open. This docs checkpoint does not rerun browser acceptance. Existing F13 coverage and warmed-frame caveats remain applicable.

### Next

- Copy pass by Claude (humanizer, slopmonster).
- Design Loop critics on the hero.
- Twinkle audit.
- FAQ copy.
- Portrait from Adnan.

## F12 local implementation, 2026-10-10, image gate blocked

F12 is uncommitted on `level4`, based on F11 commit
`ab0e4e69eafe26d3b24ffb48df278e8ca9c6da4d`. No site copy or dependencies changed.
It adds lit paragraphs, kinetic hero letters and marquee bands, the three
scoped meshes, facts/clocks/labels split flaps, boxed glyph physics and the
brutal copy pill, service media strips and section tint. Settled flaps retain
flat cards and exact generated glyphs; two animated faces exist only during
each character's flip. Tickers use the shared GSAP/Lenis clock.

Required image acceptance is RED: TotalTex Ops and Puzzled have empty `WORK`
image arrays in `lib/content.ts`, with no approved matching files in `public`.
Internal tools, Automation and Dealership operations use provisional existing
typographic project visuals. Adnan was asked whether this fallback is acceptable.
No response or approved paths received. Nothing is staged, committed or pushed.
Do not commit or push while that required image gate is red.

Build, TypeScript, copy-gate, 90 seeded rectangular physics cases and 41 focused
F12 Chrome assertions and all 246 Level 4 assertions pass. All eight unchanged
frame budgets pass with both marquees running and no long tasks. Final status is recorded in
`C:/Users/adnan/AppData/Local/Temp/claude/briefs/f12-progress.md`; read it before
claiming the complete acceptance gate is green. Phone checks are real Chrome
emulation, not physical hardware.

Owned production server: port 3100, PID 27368, command line confirmed. Confirm
that PID again before stopping it. Port 3000 was untouched. Diagnostic scripts
were removed. The four requested DPR 1, 1000px viewport captures are in the
briefs directory: `f12-hero.png`, `f12-marquee.png`, `f12-services.png`,
`f12-pit.png`. Browser verification uses `scripts/f12-check.mjs` and the unchanged
budget thresholds in `scripts/level4-check.mjs`.

## F8 completion, 2026-10-10

F8 finishes Contact, the Work index and five static project pages, the shared
route wipe, 12 hour clocks, the bottom chrome scrim and the School no-grades
guard. TypeScript and Kotlin keep their brand colours; globe depth runs .45
to 1 without selection. Each part is committed and pushed to level4 and then
fast-forwarded to main only after tsc, copy-gate, build and real Chrome verify
pass on the agent's confirmed port 3100 server. Frame thresholds stay intact.

Missing copy: project metadata labels Kind, Year, Stack and Status, and the
What it does heading. These labels render nothing. Supplied project values
and does lines render. FitTrack shows its supplied status instead of its live
link while the existing history-cleanup restriction is unresolved. Questions
stays hidden while FAQ.items is empty.

The progress ledger and final production verification status are at
`C:/Users/adnan/AppData/Local/Temp/claude/briefs/f8-progress.md`. The four
requested 1000px viewport captures are there as f8-globe.png, f8-contact.png,
f8-work-page.png and f8-clocks.png. Clock-only F7 capture and progress are
also there. Bottom chrome contrast is measured against captured E92 pixels
in both skies. Its tertiary period token is locally strengthened for 4.5:1.

Concurrent lib/content.ts copy edits and public/e92/profile.jpg are outside
F8 ownership and remain unstaged. Browser evidence is real Chrome with phone
emulation, not physical phone hardware. Read the ledger for final deployment
state before treating the older handoffs below as current.

Read `GOAL.md` first (cold-start plan of record, carries the Level 4
objective), then this file for current state, then `CLAUDE.md` for operating
rules, then `docs/REDESIGN.md` (design of record) and `bar.md`. `PLAN.md`
sections 1 to 7 still carry the narrative spine and confidentiality rules.

### Adnan's direction, 2026-10-10

- The site is also his resume: lead with hard facts (UCalgary CS April 2028,
  Puzzled co-founder, incoming TotalTex managing director, summer 2027
  internships), not only "Systems with taste".
- Keep and enhance the skill sphere: 60fps, premium, ink colour aligned,
  redesign allowed. Add Services, Alongside school (side work while
  studying: Puzzled, TotalTex, Handled AI, the studio), and Questions last.
- Fluid hover reveal was too wide and lingered, then "too messy". Retuned:
  radius day 2.5, night 6; dye dissipation 2.8 day, 2.2 night; a stroke is
  gone in about 0.5s.
- BMW M tricolour stripe at exactly three moving moments (intro finale split,
  scroll velocity rev bar, E92 card), never the BMW logo or the M letter. An
  optional `///` mark (three slanted tricolour bars, no M) is allowed.
- The rev bar must be a period-correct E92-era analogue tach.
- E92 335xi: public copy says only "BMW Individual Bernina Grey" (never
  "wrapped" or "painted"). Photos from Drive folder "E92 pics" via rclone.
  Build notes are now in the vault (`E92 335xi (Project Car)`).

### GitHub profile (full access granted by Adnan; Sadman gave the go-ahead)

- Live: public `addyrallxx/addyrallxx` (profile README: animated day/night
  SVG banners plus six project cards, generated by
  `C:/Users/adnan/projects/github-showcase/profile/build.mjs` and
  `cards.mjs`) and public `addyrallxx/studio` (AI tooling scripts, secret
  scanned twice, MIT).
- Kept private: totaltex-ops, totaltex-web, puzzled-ops, CPSC 598, and
  sadman-shakib-portfolio (consent for street portraits unconfirmed, internal
  docs committed; do not publish until fixed).
- fittrack is PUBLIC and its history held health data and a Gmail. The
  history scrub is waiting on Adnan's explicit yes before any force-push.
  Do not link fittrack anywhere until it is done.
- TotalTex Ops screenshots still not captured (local Postgres service
  stopped, needs admin; `seed:buyers` holds real buyer names).
- For Adnan by hand: pin repos in the GitHub UI (no API), turn on "include
  private contributions" in profile settings.

### Traps learned this stretch (also in CLAUDE.md Known traps)

- A sky that pauses on window blur freezes whenever focus moves to another
  window, including the off screen verification Chrome. Pause on
  `document.hidden` only.
- Vercel previews are SSO protected; the identity abort rule applies.

### Do not touch without asking

The archived `rebuild` branch and anything under `totaltex-ops/samples/`.

## Settled decisions, carried forward

Still true: graduation April 2028; public email
`adnanshakib.business@gmail.com`; LinkedIn and GitHub only; staying on the
vercel.app URL; TotalTex named outright, Adnan taking over as managing
director; Puzzled started 2023, worked with more than seven Calgary
dealerships and dealer families; Claude writes copy, Codex reviews, Gemini is
excluded from copy. Adnan grades progress in named Levels, not chunk numbers.

## Deployment

Git origin `github.com/addyrallxx/addyrallxx-site.git`. Branch `main` feeds production `addyrallxx-site.vercel.app`; `level4` is the working branch and is fast-forwarded to `main` for releases. Vercel Deployment Protection is ON; a preview needs a Vercel login
or a temporary share link from the Vercel MCP `get_access_to_vercel_url`
(expires after 23 hours). Do not disable deployment protection (account
setting, never authorised). Level 4 is live; release pushes to `main` are fast-forward only.

## Outstanding, unchanged by Level 4

- Adnan's portrait (the E92 photos and build notes are in).
- TotalTex Ops screenshots (Postgres service, seeded demo data only).
- Phone checked only in Chrome emulation at 390x844, never real hardware.

## History, condensed

- **Level 1** (before 2026-09-20): dark editorial spine, flat starfield.
- **Level 2** (2026-09-20): 3D star volume, Cosmos bloom, coverflow,
  ScrollTilt, first procedural hero object.
- **Level 3** (2026-09-20, `b9aea76`, `f4a5627`): procedural galaxy with
  differential rotation, ion blue `#7b8cff` replacing red, sphere jitter fix,
  three scroll driven shape morphs, 58 live checks passing, `framer-motion`
  removed (`31ffdc4`). All of it was retired by Level 4 (see `docs/REDESIGN.md`
  section 10); the lessons survive as CLAUDE.md Known traps (404 check placed
  where it can fail, intro overlay measured instead of the page, stale server
  on port 3000, sampling resolution, `git add -A` during live agents).
- **2026-10-09:** design floor fixes under the Jack Roberts protocol
  (`59f0628`); `docs/DESIGN.md` is superseded by `docs/REDESIGN.md`.

### Handoff, 2026-10-10 late night (Claude, usage nearly out)

- F3.5 landed as `2381531`: analogue tach and grouped globe. Codex reports 125 checks green and phone 4x scroll p95 12.6ms (root cause: forced layout from scrollY reads in the sky, fixed by cached Lenis positions). Claude viewed the globe and night tach captures and they look right. **Claude has NOT re-run verify on its own server yet: do that first.**
- F3.6 (review fixes) was running; F4 (`briefs/f4-sections.md`: Taste, How I work, Info with the E92 block from `docs/e92-copy.md`, hidden Questions, Contact, /work pages, transitions) is chained to start after it. Logs and progress: `C:/Users/adnan/AppData/Local/Temp/claude/briefs/f36*.md|log`, `f4*.md|log`. Read their "Missing copy" and "Decisions I made" lists, re-run tsc, copy-gate, build and verify yourself, and look at f4-info.png, f4-contact.png and f4-work-page.png.
- Gemini tach research failed twice (turn cap, one page opened). Dropped; spec in REDESIGN section 14 stands.
- After F4: copy passes, Design Loop critics, impeccable detect, preship 20, twinkle audit, then production only on Adnan's word.
- **Update, 01:40:** F3.6 committed as `6ae0419` (2 real fixes, 8 findings judged false). Level 3 galaxy archived to branch `archive-level3-galaxy` (the create-next-app site was already on `old-site-archive`). `main` fast-forwarded to level4: **Level 4 is live in production** at addyrallxx-site.vercel.app. F4 relaunched with Adnan's changes: the tach leaves the chrome and lives in the Info E92 block (sweeps when the block enters view); page transitions per REDESIGN 6.5, segerman.dev style; Codex pushes `level4:main` after each fully green part. Check `briefs/f4-progress.md` and the live site first.
- **Update, late:** F4 stopped before anything went green and was folded into **F5** (`briefs/f5-combined.md`, log `f5.log`, progress `f5-progress.md`). Adds Adnan's asks: always night on load; globe as brand colour logos only, no text; the E92 as its own home section `#e92` with the tach, photos and specs; the E92 card replaced in Other things by "Class steward"; a `/school` page (copy in `SCHOOL`, vault facts only). **Claude still needs from Adnan: his course list and anything else for /school** (no grades or courses are on the site yet). Codex deploys each green part to main.
- **Update, 02:50:** F5 parts 1 to 8 are live (always night, tach out of chrome, colour logo globe, Taste, Method, Info, the E92 section with tach and photos, three typographic cards, /school with coursework, hidden FAQ). Codex hit its usage limit (reset 04:57). **Windows scheduled task `portfolio-codex-f8` runs `briefs/run-f8.sh` at 05:05**: F8 = globe colour fix (TypeScript and Kotlin came out white), Contact, /work pages, page transitions, the new 12 hour clocks with sun and moon figures (`briefs/f7-clocks.md`), a scrim under the bottom chrome, a no-grades check on /school. Progress in `briefs/f8-progress.md`. Delete the scheduled task afterwards: `schtasks /Delete /TN portfolio-codex-f8 /F`. Never put grades, GPA, student ID or birthdate anywhere (Adnan's transcript is in his Downloads, course names only were used).

### F11 Part A, 2026-10-10
Selected Work now uses sticky stacking cards, masked words, clip morphs, image parallax, velocity skew and cursor followers. Phone cards are sequential with media first. Preserved Claude's content edits. tsc, copy-gate, build and 225 real Chrome checks passed on confirmed own 3100 PID 27288. All eight frame budget configurations passed. F11 progress and screenshot evidence are in the Temp claude/briefs folder. Parts B to H remain.

### F11 Part B, 2026-10-10
Display L heading parallax, entry hairlines, magnetic section pills and 42px/32px globe logos are implemented. Sky and globe now use the existing GSAP ticker, with visibility pause. tsc, copy-gate, build and 229 Chrome checks passed on own confirmed 3100 PID 17200. Eight frame configurations and redundant repeats passed. Part C is in progress and not included in this checkpoint.

### F11 Part C, 2026-10-10
Curved GSAP wipes and centered supplied destination names are complete. Timing is 650ms cover, 180ms hold, 750ms reveal. Shared motion clock is capped at 60Hz and animated Work layers are promoted to meet the unchanged budgets. tsc, copy-gate, build and 225 Chrome checks passed on own 3100 PID 1984. All eight budgets passed; wipe p95 4.3ms. Parts D/H and E are prepared in the working tree, excluded from this checkpoint. G remains.

### F11 Parts D/H, 2026-10-10
The tach and cropped gallery are retired. The supplied 2000x1125 profile now lives in a golden-hour 220vh pinned scene with lens opening, stripe, one sun sweep, build-row reveals and word-masked sign off. Phone, no-JS and reduced motion show complete unpinned content. tsc, copy-gate, build and 218 real Chrome checks passed on own 3100 PID 26908. All eight budgets and both pinned budgets passed. Grain panel cropping verified visually. E remains pending in the working tree; G remains.

### F11b completion, 2026-10-10
Part E glyph physics shipped as 560163c. Contact now uses CONTACT.mail and shows the address once. All five WORK_META labels are wired into every project page. Physics self-check, TypeScript, copy-gate and production build passed. Full real Chrome suite: 238 checks, all eight frame configurations and both E92 pinned budgets passed on confirmed own 3100 PID 25304, no runtime or HTTP errors. Screenshots are in Temp claude/briefs; project metadata capture inspected. Initial E run failed an existing wipe timing lower bound at 628.4ms; unchanged repeat and final local run passed, thresholds unchanged. Production acceptance is pending the final push and live verify; see f11-progress.md for the final result.
