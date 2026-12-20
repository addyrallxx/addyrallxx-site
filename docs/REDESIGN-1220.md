# REDESIGN 2026-12-20: sections below the room hero (decisions of record)

Inputs: Adnan's verdicts (MISSION.md 06:03), Astra audit (codex done/q804 result), Gemini Neon audit
(raw-assets/audit-1220/gem-audit.md), captures raw-assets/audit-1220/d-*.jpg. Claude decided where they differed.

## Site-wide
- Palette Ash Form #18 everywhere: charcoal #242329, raised #2D2C33, mist ink #BECFD4, bright text #F3F4F2,
  copper #DF855D at about 4 percent of a viewport (active states, one CTA, the thread). Product media, brand icons
  and real photos are the only exceptions. No navy, cobalt, lime, burgundy floods, purple blobs, glows.
- Eyebrows: delete every small label above a heading, site-wide. Keep data labels inside definition lists (hero facts).
- Section seams: the I01 curved seam (vault web-patterns/interactions.md) ONLY at a real light/dark change: a 6svh
  curve flattening over 320 px of scroll (phone 3svh over 160 px). Same-ground neighbours share the background with
  96 px of space. Delete the fixed white bottom fog. Clock and availability pills become frosted charcoal
  rgba(36,35,41,.78), blur 12px, 1px border rgba(190,207,212,.16).
- Floors (vault ui-rules-mobile-and-motion.md): 44 px taps, 4.5:1, reduced motion = settled compositions.

## Work carousel (order: puzzled, handled, totaltex-web, totaltex-ops, sadman, meridian, fittrack)
- ONE transition, the expanding window (Astra; vault web-patterns T03 CoffeeTech, H10 Roam): pinned 100svh charcoal
  stage, 90svh of scroll per project (55 settled, 35 transition). Outgoing composition scales 1 to .965, rises 24px and
  dims to brightness .55; a window centred at 50% x, 62% y opens from 36% x 18% to the full stage with
  cubic-bezier(.65,0,.35,1), scrub .35. Old type fades over the first 25%, new type rises 20px over the last 35%.
  Release when FitTrack settles. A 01/07 rail at the right edge (44 px targets) jumps to a project in 680 ms.
- Copy: name plus WORK[].hook only. Puzzled is its big heading plus the existing video player, nothing under it.
  The heading is the link (small diagonal arrow). No years, kinds, stack pills, buttons, duplicate names.
- Layout projects 2 to 7: 28% left column (heading clamp(56px,7vw,108px), hook 20px, max 48ch), 68% media.
- Live panels (media from lib/work-media.ts): Puzzled existing player; Handled the class pitch deck (iframe
  /handled-deck/index.html) plus a phone playing a device capture; TotalTex web, TotalTex Ops, Sadman, Meridian,
  FitTrack each a real capture video that starts when the window passes 85% coverage, replays on re-entry, pauses
  when the next project opens. Only the next project's media preloads.
- Phone (<768): no long pin, vertical sequence, same window reveal over 160 px, heading 44 to 60 px, media full width.

## Card fan ("So / far", OTHER in lib/content.ts)
Four equal cards 232x304 (phone 148x194), 12px radius, #2D2C33, duotone photo (charcoal/mist) with the copper stat
top-left (tabular, 56px) and name plus line bottom. Stacked at -3/-1/1/3 deg, spreading over 420 px of scroll to
x -291/-97/97/291, rotate -12/-4/4/12, outer cards 28px lower, power3.out. Hover or focus lifts 18px in 220 ms.
Paper grain 3%. Phone: tap brings a card forward; each card is its own link.

## Journey zipper
Keep the idea and the scrub. Re-render frames in Ash Form: charcoal woven tape #34343A on #242329, brushed mist
metal teeth #BECFD4, copper stitching and slider pull #DF855D, graphite grain 4%, no bloom. Dhaka upper left,
Calgary lower right, clamp(96px,13vw,188px), revealed by their own side of the fabric, slider never covered.
Pin 165svh: hold 18%, close 64%, hold 18%. Phone 58 deg diagonal, 16vw names, 105svh.

## Skill sphere and tools list
Sphere: icons in full brand colour (drop the ink fallback), a small backing disc only for marks that vanish.
Background: stationary grainy diagonal gradient #EDF1F0 -> #D9E3E4 -> #BECFD4, 2.5% noise (ai-background-styles #9).
Sphere 470px, front icons 40px, rear 26px, idle 4 deg/s, drag release inherits velocity, settles 500 ms, no bounce.
Spotify list: layout untouched; ground gradient #38383F -> #2B2A31 -> #242329, text #F3F4F2, group labels #BECFD4,
active copper.

## Services
One fixed evidence viewer: charcoal section, left 42% heading plus the four services (active title 36px #F3F4F2,
inactive 28px #BECFD4, only the active description at 18px, a 2px copper rule beside the active row), right 54% a
4:3 media window, 16px radius. Pin 210svh, three changes of 70svh; media changes by a bottom-up mask over 24svh
(480 ms equivalent, cubic-bezier(.65,0,.35,1)), incoming media settles 1.04 to 1. Nothing else moves. Click or focus
selects. Delete the colour floods and svc-mark bars. Evidence: Websites = TotalTex web capture (no scrollbar),
Internal tools = TotalTex Ops capture, Automation = Meridian capture, Dealership operations = Adnan's photo (pending;
keep the current image until it arrives). Phone: four stacked entries, image under each, no pin.

## E92 section: untouched.
