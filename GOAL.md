# GOAL: the smoothest, most immersive cinematic portfolio we can build

Standing objective, set by Adnan on 2026-12-21. Read this, then NEXT-SESSION.md (state), CLAUDE.md (rules), and PLAN.md sections 1 to 7 (story and confidentiality).

"make the smoothest 60fps feeling immersive cinematic experience site possible. We can always keep making it better and more optimized."

## What good means
1. **Smooth.** Every scroll, dive and transition runs at the display's refresh rate with no visible hitch, up and down, on the first visit too.
2. **Immersive.** One world: the blue hour room, copper thread, embroidery, zipper. Slow, Apple-calm motion. Nothing snaps.
3. **Sharp.** Asset quality is never the price of speed. Send the right size to each screen instead.
4. **Phone is first class.** Same story, designed for a thumb: readable, well spaced, light to download.
5. **Nothing twice.** No repeated image, section or line. No eyebrows, no numbers beside headings.

## Budgets (production build, quiet machine)
| | Desktop 1440 | Phone 390 |
|---|---:|---:|
| Scroll p95 frame | 9 ms at 240 Hz | 17 ms with 4x CPU slowdown |
| Worst single frame | 34 ms | 50 ms |
| Page height change while scrolling | 0 | 0 |
| Backward scroll jumps | 0 | 0 |
| Downloaded before the opening ends | 22 MB | 9 MB |
| Opening ends | 8.5 to 11 s | 7 to 10 s |
| Body text | 16 px or more | 16 px or more |
| Tap targets | | 44 px or more |

Gate: `node scripts/smooth-check.mjs <url>` (add `--w 390 --h 844 --cpu 4` for the phone).

## How to work on it
Measure, fix the worst number, measure again, look at real frames, ship. Zero dollars. Adnan's words win over every doc here.
