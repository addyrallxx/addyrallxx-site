# Portfolio rebuild

Adnan Shakib's personal portfolio site. **Plan of record is `PLAN.md`. Read it
first, every session, before changing anything.** This file holds the
operating rules that apply while building. `NEXT-SESSION.md` holds current
state and the handoff.

## What this is

Dhaka to Calgary, chapters as places not sections, replacing the old
create-next-app-flavoured site at `addyrallxx-site.vercel.app`. The build was
originally a continuous scrolled Three.js particle world; that build was
rejected by Adnan on 2026-09-02 (bizarre, generic AI copy, assistant chatter
reached the published page) and its code deleted. It was rebuilt as a dark
editorial spine, then, per Adnan's own stated acceptance bar ("a cinematic
experience that is visually pleasing and addictive to scroll thru," see
`GOAL.md`), pushed through Levels 2 and 3 (a deep space piece with a procedural
galaxy). **Current direction is Level 4, "Two skies" (2026-10-09, branch
`level4`): a warm day sky in front, a real shader night sky behind, a fluid
cursor trail that opens one into the other. Design of record is
`docs/REDESIGN.md`**; it supersedes `docs/DESIGN.md` and retires the galaxy.
Read `GOAL.md` first now, every session: it is the cold-start plan of record
and carries the current "level" (Adnan grades progress as Level 1/2/3/4, not
chunk numbers). See `NEXT-SESSION.md` for exactly what has shipped. `PLAN.md`
sections 1 to 6 still carry the narrative spine and content reasoning (Dhaka
to Calgary, confidentiality rules, chapter content); its Three.js-specific
technical sections are superseded.

## Stack, scaffolded and building

Next.js 16, React 19, TypeScript, Tailwind 4. Same versions as the old repo
and as `totaltex-web`.

Lenis is installed and mounted in `app/layout.tsx`. gsap is installed and
loaded only by `components/smooth-scroll.tsx`, which drives Lenis.
**`framer-motion` was uninstalled in commit `31ffdc4` (2026-09-20).** It had
zero imports left anywhere in `components/`, `app/`, `lib/` or `scripts/`
once the Level 3 galaxy work rewrote its last user, the preloader, to share
the Galaxy WebGL canvas instead. `package.json` dependencies are now exactly
`gsap`, `lenis`, `next`, `react`, `react-dom`, `three`, confirmed by reading
the file directly. Reveals are plain CSS
(`animation-timeline: view()`) with an IntersectionObserver fallback in
`components/reveal.tsx`, deliberately not a motion library, because they run
on dozens of elements per page and must not block paint.

Copy lives in `lib/content.ts` and no component holds a user facing string
of its own. Section components are in `components/sections/`. Two
verification gates live in the repo: `npm run copy-gate` and
`npm run verify <url>` (scripts/smooth-check.mjs). See `NEXT-SESSION.md` for exactly what has shipped.

## Hard constraints

- **Zero dollars.** No paid API, no paid asset, no paid hosting tier.
- **No Higgsfield credits.** Free tier only has 5 credits and Adnan's standing
  rule is no top-ups without his explicit permission in the moment, every
  time. Do not spend them on this project without asking first.
- **No Monid.** Ruled out in `PLAN.md` section 4.1, roughly $27 per 6-scene
  chain for the asset pipeline `scroll-world` would otherwise use.
- **No other paid image or video API of any kind.** If a chapter needs an
  asset and no free path exists, flag it to Adnan rather than reaching for a
  paid one. Codex (bills the ChatGPT subscription, not dollars) can help with
  image generation, but only after asking Adnan first, per `PLAN.md`
  section 9 Phase 5.

## No em dashes

Adnan's standing global rule, applies to every file in this repo: code
comments, commit messages, copy, docs. Periods, commas, colons, parentheses
instead. No en dashes used as punctuation either.

## Copy ownership

Claude writes all copy on this project. Codex reviews it. Gemini is
excluded from copy here; its role stays image colour grading and
adversarial review of non-copy specs (see the machine CLAUDE.md's Gemini
section).

## Confidentiality, summarised from PLAN.md section 7

Read section 7 in full before writing any copy or capturing any asset. The
rules that bite hardest:

- Never publish TotalTex revenue, growth rate, CapEx, debt, ownership split,
  street addresses, or Adnan's father's contact details.
- Anonymise Puzzled's dealership clients. A count is fine and a city is fine
  ("more than seven Calgary dealerships and dealer families"), a name never
  is. The count was "four" until 2026-09-02, when Adnan corrected it: four
  was the active client list, more than seven is the number worked with.
- Visa and immigration mechanics stay at "Bangladeshi citizen studying in
  Canada." No permit type, no bond amounts.
- **`totaltex-ops/samples/` is real, unredacted third-party business data**
  (buyer and factory names, real job and challan numbers, a cost and profit
  spreadsheet). It is committed to a private repo, which is not currently
  leaking, but **no visual on this portfolio may come from it, ever.**
- **Every TotalTex Ops screenshot must come from `npm run seed:demo` or
  `seed:play` in that repo, never from real data.** No screenshots of that
  app exist on disk today, so every one used here has to be captured fresh
  against seeded demo data, not pulled from a real session.
- Family emotional content from the vault stays out entirely.

## Verification protocol, from PLAN.md section 10

**The Browser pane cannot verify this site.** Automation browsers on this
machine (both the in-app Browser pane and subagent automation tabs) report
`document.hidden = true`, which throttles `requestAnimationFrame`, so any
scroll choreography, Lenis smoothing or framer-motion animation never
visibly runs there. `loading="lazy"` images also come back `naturalWidth: 0`
with zero network requests in that environment, which looks exactly like a
broken build when it is not.

**Drive real Chrome with `puppeteer-core`** for every motion or asset check,
against `C:\Program Files\Google\Chrome\Application\chrome.exe`. This is
already proven working in `totaltex-web` and `totaltex-ops`.

Prefer asserting numerically (`getBoundingClientRect`, `getComputedStyle`)
over eyeballing a screenshot. Screenshots cost roughly 3,600 tokens each at
2160px: shoot at `deviceScaleFactor: 1`, crop to the element, resize to
1000px or less, read one confirming frame.

**A run completing is not a task succeeding.** Re-run the actual claim
yourself (the demo, the diff, the number) rather than trusting an agent's own
summary of what it did.

**Lenis hijacks programmatic scrolling.** `scrollIntoView` and
`window.scrollTo` are both reverted on Lenis's next frame. Drive
`window.__lenis.scrollTo(y, { immediate: true })` and then assert
`window.scrollY` actually landed where you asked, rather than trusting the
call resolved.

**`page.screenshot({ clip })` captures DOCUMENT coordinates, not the
viewport.** A scrolled screenshot taken with `clip` comes back identical to
the top of the page every time. Omit `clip` to capture the viewport. The
tell in chunk 3 was three screenshots with identical byte sizes.

**Identity assertion in any browser harness must ABORT the run, not just
record a failure.** A Vercel share token minted before a deployment finishes
returns the login page. If identity is only logged as one failed check among
many, every downstream check in that run reports meaningless numbers about a
login page instead of the site.

## Parallel agent rules, from PLAN.md section 9

- Partition agents by **file ownership**. Name in every brief the files that
  agent owns and the files another agent is holding right now.
- **Pin the interface before starting parallel agents.** Exact function
  signature, exact payload shape. File ownership stops one agent overwriting
  another's file, it does not stop two agents building incompatible
  contracts against each other on schedule.
- **Never `git stash` in any agent brief.** Use `git diff` to inspect state
  instead. An agent has previously swallowed another's in-flight edits with
  a stash on a different project; forbid it every time.
- **Pass `model: 'sonnet'` and `effort` on every fan-out `agent()` call.** A
  Workflow `agent()` call silently inherits Opus otherwise, and an
  un-overridden fan-out has previously eaten most of a session's budget in
  one prompt.
- **Serialise anything that builds or measures. Parallelise anything that
  only reads and writes source.**

## Reuse before writing, from PLAN.md section 4.4

Design work: follow the Design protocol section in docs/DESIGN.md (Jack Roberts blueprint, 2026-10-09) before any UI change.

`totaltex-web` already contains battle-tested, accessibility-hardened
primitives Adnan owns outright. Copy these into this repo rather than
reinventing them: `lib/motion.ts`, `lib/scroll.ts`, `lib/magnetic.ts`,
`components/reveal.tsx`, `components/smooth-scroll.tsx`,
`components/story/word-reveal.tsx`, `components/home/marquee-pause.tsx`,
`components/home/thread-divider.tsx`. See `PLAN.md` section 4.4 for what each
one gives and why.

**Do not copy `totaltex-web/app/globals.css` design tokens.** That warm-paper
palette is TotalTex's client-locked brand. This site needs its own design
system, built fresh.

## Known traps

- **Check the 21st.dev stash before building any UI component from
  scratch.** Index at
  `C:\Users\adnan\second-brain\wiki\resources\21st-components\`. The chunk 0
  reset found that Adnan's own bookmarked, already-pulled components matched
  the reference sites he pointed to and had simply gone unused. Check the
  stash first.
- **Unlayered CSS element rules beat Tailwind 4 utilities regardless of
  specificity.** Tailwind 4 puts its own utilities inside a cascade layer; a
  bare `h1 { ... }` outside any `@layer` outranks every Tailwind utility
  class no matter how specific that class is. Base type defaults belong
  inside `@layer base` in `app/globals.css`, never left unlayered. This has
  now bitten twice in the same file: chunk 0 pinned the hero heading to
  76px, chunk 1 silently dropped `hover:text-ink` on the header link via
  unlayered `.label`/`.data` rules. Any new element or component level CSS
  rule in this file must go in `@layer base` or `@layer components`, never
  left bare.
- **A hidden state must never be applied from server rendered markup that
  only client JavaScript can undo.** Chunk 1's `Reveal` component rendered a
  `js` class on the server before any script had proven it could run, so a
  dropped chunk or failed hydration left every section at `opacity: 0` over
  otherwise-correct markup: it failed closed. The fix is to arm the hidden
  state from inside the component's own client effect (a `reveal-armed`
  class added only on the IntersectionObserver branch), never from
  server-rendered output. Any reveal-on-scroll or hydration-gated visual
  state in this repo must follow the same rule.
- **A React key built from a field that can be null or shared collapses
  distinct items onto one key.** The skill sphere keyed its items as
  `${group.title}-${item.slug}`; three skills share a group and all carry
  `slug: null`, so all three collapsed onto one key. The sphere re-renders
  every animation frame, and React inserts rather than reconciles across a
  duplicate key, so this leaked roughly 100 DOM nodes a second (558 to 817
  in 2.5 seconds) with every prior verification agent reporting it passing.
  Key list items on a field guaranteed unique per item (an id), never on a
  field that can repeat or be absent.
- **A fix applied to one instance of a pattern does not travel to instances
  built later.** The hero button's white-on-accent contrast failure
  (3.91:1, below WCAG AA) was fixed in an earlier chunk. The contact
  section's email button used the identical pattern, was built after that
  fix, and shipped with the same failure because nobody grepped for the
  pattern elsewhere. When fixing a contrast, sizing, or colour bug tied to a
  reusable class or token, grep every other place that class or token is
  used before calling the fix done.
- **`git add -A` while a subagent is mid-write stages a half-finished
  state.** Level 3 (2026-09-20) had a commit sweep up an in-progress
  `scripts/capture-fittrack.mjs` run and delete screenshots mid-flight,
  leaving `work.tsx` pointing at two image paths that no longer existed on
  disk. Caught before push only by manually diffing every referenced image
  path against what actually exists in `public/`. Never `git add -A` while
  any agent, background or foreground, still has files open.
- **A 404ing image is invisible to every other check.** `next/image` takes a
  string and never validates it, TypeScript passes because a path is just a
  string, and a visual check passes if it happens to look elsewhere on the
  page. `scripts/verify.mjs` now listens for every network response and
  fails on any status >= 400. Any new verification harness in this repo
  needs the same check.
- **A check placed before the thing it verifies has happened will pass by
  construction, not by correctness.** The 404 check above was first placed
  near the top of `verify.mjs`, before the harness scrolls the page; every
  project image on this site is lazy loaded, so it observed zero requests
  and passed trivially. Moved to the end of the run, where it now observes
  real traffic. A green check that cannot fail is worse than no check.
- **Contrast against a design token is not contrast against what actually
  gets painted.** A 390x844 capture showed the hero galaxy sitting directly
  behind the lead paragraph; `--ink-muted` measures a clean ratio against
  the flat canvas colour but far less against a bright star rendered behind
  a letter. Only a real screenshot caught it, not the numeric contrast
  check. When a background layer moves (a galaxy, a starfield, a bloom
  layer) and text sits over it, check a real capture, not just the token
  pair.
- **A verification threshold can be miscalibrated and fail a correct
  build.** The starfield paint check in `scripts/verify.mjs` originally
  capped ANY non-zero alpha at 5 percent and failed a correct, working
  build at 5.121 percent, because a dense glow field spreads faint alpha
  over a lot of pixels without that being a fill bug. It now checks two
  things: at least one lit pixel exists, and coverage at 50 percent alpha or
  higher stays under a 25 percent ceiling. If a new visual check starts
  failing a build that looks correct, suspect the threshold before the
  build.
- **A CSS override fighting a Tailwind utility via `:has()` is a
  silent-failure trap.** `hero-object.css` used to match a compound
  `:has()` selector to defeat a `hidden md:block` utility on a parent
  element; any change to that parent's nesting would have silently stopped
  the selector matching, with the overridden element just vanishing on
  phones and nothing failing anywhere. Fix this class of bug at the cause
  (give the parent a class or attribute the child can target directly), not
  by hardening the `:has()` selector.
- **A stale `next start` from an earlier session can own port 3000 and
  silently invalidate an entire verification run.** This happened again in
  the Level 3 shape-morph session (2026-09-20). A backgrounded `npm run
  start` failed with `EADDRINUSE`, died, and the harness then measured a
  server left over from a previous session that was serving a `.next`
  directory which had just been rebuilt underneath it. The run reported 14
  failures that all looked like real regressions: fonts reading "Times New
  Roman" instead of Archivo and Manrope, `h1` at 32px instead of 90px, body
  copy at 16px, the accent appearing 90 times in one viewport, and a 500 on
  a CSS chunk. Every one of those was the stale server, not the code. The
  tell was that the failing chunk hash belonged to the previous build. What
  to do: after starting a server, confirm with `netstat -ano | grep ":3000"`
  that the listening PID is the process you just started, or read the
  server log for `EADDRINUSE`, BEFORE trusting any measurement. A curl
  returning 200 proves only that something is listening, not that it is
  yours.
- **A verification sweep can sample too coarsely and report a false
  failure.** The first pass at probing the two shape morphs (2026-09-20)
  walked the whole page in 13 scroll steps. Both morphs run over short
  ranges (`entry 0% entry 18%` and `entry 0% cover 24%`), so a whole-page
  sweep stepped straight over them and observed only the two keyframe
  endpoints, which reads identically to "the animation is not attached".
  The fix was to sweep each element's own entry window (from one viewport
  height above the element to its settled position) in fine steps, which
  then read 6 and 11 distinct intermediate shapes. This is the mirror image
  of the trap already documented about a check placed where it cannot
  fail: one cannot fail, this one cannot pass. When a new visual check
  fails, confirm the sampling resolution can actually resolve the thing
  being measured before changing the code.
- **Two rules that both set the `animation` shorthand on one element
  silently drop one of them.** `.media-carousel-frame` already had
  `animation: carousel-frame-travel`. Adding the morph as a separate
  utility class would have set `animation` again, and whichever rule the
  cascade put second would have won, dropping the other with no error
  anywhere. The morph was written as a second comma separated entry inside
  the existing rule instead, with matching comma separated
  `animation-timeline` and `animation-range`. When an element needs two
  scroll driven animations, they belong in one declaration, not in two
  rules.
- **A full page overlay that unmounts on a timer will be measured instead of
  the page, and only over a real network.** The intro is
  `position: fixed; inset: 0` across the whole viewport and only unmounts
  once it has played. Locally it was gone inside the harness's existing
  600ms settle, so every visual check passed. Against the live deployment it
  was not, so the harness screenshotted the overlay and reported "above the
  fold is not blank" at 6,091 lit pixels of 1,296,000 while the deployed
  hero was rendering perfectly. `scripts/verify.mjs` now waits for
  `.galaxy-intro` to leave the DOM before anything visual is measured, and
  reports that wait as its own check, so a stuck intro says so rather than
  producing a spread of blank page failures with no obvious cause. With the
  wait in place the same check on the same deployment reads 174,280 lit
  pixels. This is the same family as the identity assertion: measure nothing
  until the thing under test is actually on screen. **A check that passes
  locally and fails live is more often a race than a regression.**
- **A sky or animation that pauses on window blur freezes whenever focus
  moves to another window on a visible screen.** It also froze the off screen
  verification Chrome whenever Adnan used his desktop, which failed "paper
  grain paints" with the whole sky stuck in night. Pause on
  `document.hidden` only; blur should only drop pointer state.
- **Vercel previews for this project sit behind Vercel SSO** (a 302 to
  `vercel.com/sso-api`), so a curl or harness against a preview URL measures
  a login redirect unless a share token is used. The identity abort rule
  applies: assert the page is the site before measuring anything.

<!-- claude-reflect: learned rules (saved from the band; edit freely) -->
- **Set-up during a scroll is the jank (2026-12-21).** Anything that creates a
  ScrollTrigger, changes page height, imports a chunk or draws something for
  the first time goes through `onWarm()` in `lib/warm.ts`, which the opening
  runs. Gate with `node scripts/smooth-check.mjs <url>` on a production build,
  with no other agent using the GPU: contention alone added 100 ms spikes.
- **No glTF transmission materials in the room.** One small glass prop makes
  three.js render the whole scene twice a frame and compile every shader
  twice. Use clear-coated alpha glass. The engine converts strays on load.
- **Never clip a playing video with border-radius.** Each new mix of rounded
  clip, video, opacity and scale makes Chrome build a GPU program mid-scroll.
  Paint the corners with a ring in the background colour (work-carousel.css).
- **Never animate a variable font axis on scroll.** It re-lays out the text every
  frame and took the skills section to 24 fps on a slowed phone.
- **Check references before a delete, in a separate step.** A grep and a `git rm`
  in one command removed an image /school still used.
- **An unquoted `#id` in a shell command starts a comment** and silently drops
  every later argument. It hid the last four captures of a run twice.

## Learned rules
- When delegating research, ground it in our references, knowledge base, and playbook, and use our tools and assets.
<!-- end claude-reflect -->
