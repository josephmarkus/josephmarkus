# Site redesign plan

Reimagine josephmarkus.co.uk as a chronological timeline of visual, interactive cards ("this is what I'm working on"), built with Astro + React islands and modern CSS. The site, LinkedIn and the CV each get a distinct job:

- **Site**: what I'm making and learning now, shown, not told.
- **LinkedIn**: the career story.
- **CV**: the formal document.

Each section below is self-contained: pick one up, build it, preview locally, commit to the `redesign` branch. Nothing is pushed until section 9.

## Decisions (from the grilling session, 2026-12-11)

| # | Topic | Decision |
|---|---|---|
| 1 | Build output | Normal Astro static build (HTML per route + `_astro/` assets). Astro pages, React islands only where interactive. |
| 2 | Hosting | GitHub Pages via GitHub Actions (free: public repo). Custom domain `www.josephmarkus.co.uk` kept. |
| 3 | Styling | Hand-written modern CSS: nesting, `@layer`, `@property`, container queries, `light-dark()`, `oklch()`, scroll-driven animations, view transitions, `random()`. No Tailwind. |
| 4 | Gym locker | `packages/locker-note/`: npm workspace package, React peer dep only, plain CSS, inline SVG icons, tests ported. SetSweat keeps its own copy for now. |
| 5 | Dreams engine | Stays vanilla JS (`// @ts-check` + JSDoc), wrapped behind a `mount()` API in `packages/dreams-scene/`. Not ported to React. |
| 6 | Dreams slides | One slide = one beat (key press): 18 slides (initial state + 17 presses; the estimate of 19 was off by one). Counter "Slide 9 / 18" only, no scene title. |
| 7 | Dreams subtitles | Hand-written, one per beat, stored as data next to the engine. `SCRIPT.md` / `practice.html` are never published. |
| 8 | Timeline order | Newest first, dated by start month. |
| 9 | Homepage | Minimal hero (photo, name, LinkedIn, email) + timeline. About, What drives me, Connect sections removed. |
| 10 | Visual theme | Reuse current tokens (Instrument Serif + Inter, `#4E3524` / `#1E1A17` backgrounds, `#E76BA3` accent, light/dark). Background inspired by the `/dreams` stars. One prototype for approval, no multi-direction spike. |
| 11 | `random()` | Progressive enhancement: build-time seeded star positions for all browsers (zero runtime JS), overridden by `random()` inside `@supports`. Safari 26.2+ only at time of writing; Chrome unconfirmed, Firefox no. Small easter egg where supported. |
| 12 | Cards | Content collection, one markdown file per card; blurb ≤ 280 chars enforced by schema. Interactive visuals hydrate `client:visible`. |
| 13 | Dreams fullscreen | Card button uses the Fullscreen API on the inline player (keeps slide); falls back to linking `/dreams#n` where unsupported (iPhone). `/dreams` is keyboard-first, hash-tracked, auto-hiding controls. |
| 13a | Dreams controls | Always clickable (◀ ▶, slide dots, fullscreen toggle), never keyboard-only. Inline in the card they sit underneath the stage with the subtitle; in fullscreen (and on `/dreams`) the same controls and subtitle move inside the animation as an overlay at the bottom of the stage, auto-hiding after inactivity and reappearing on pointer move, tap or key press. |
| 14 | Dreams source of truth | One-off copy from `../dreams` at commit `f69678a`; the site's package is canonical afterwards. |
| 15 | Workflow | Local `redesign` branch, one commit per section, preview with `astro dev` / `astro preview`. Merge + push to `main` only at cutover. |
| 16 | Tooling | npm workspaces, TypeScript strict, Biome, Vitest (matching SetSweat). |
| 17 | Defaults | `prefers-reduced-motion` respected; alt text on all visuals; full keyboard support; locker demo pre-filled, state in `localStorage`. |

## Timeline cards

| Date | Card | Visual | Source asset |
|---|---|---|---|
| Dec 2026 | Dreams and the Psychodynamic | Inline 18-slide player + fullscreen | `../dreams` @ `f69678a` |
| 20 Nov 2026 | Introducing Gestalt: Theory and Practice (Gestalt Centre) | Certificate render, cropped to exclude tutor/manager signatures | `~/Downloads/Markus, J.pdf` |
| Oct 2026 | CPCAB Level 2 Certificate in Counselling Skills (London School of Counselling) | CPCAB logo | Downloaded from cpcab.co.uk, stored locally |
| Aug 2026 | Gym locker note | Live `locker-note` demo | `../setsweat/src/components/LockerNote/` |
| Apr 2026 | Counselling: An Introduction (City Lit, 29 Apr – 8 Jul 2026) | Certificate photo, perspective-corrected and trimmed | `~/Downloads/IMG_0403.HEIC` |
| Nov 2025 | Essential Nose | Logo | `../essentialnose/diffuser-icon.svg` |
| Sep 2025 | SetSweat | Logo | `../setsweat/public/logo-150.svg` |

Hero portrait: `~/Downloads/IMG_6129.heic` (3088×2316), square crop around the face, light unsharp mask, AVIF + WebP at 2× display size via `<picture>`. Replaces `assets/me-square.jpeg` and `assets/me-wide.jpeg`.

## Sections

### 0. Scaffold

- Create Astro project at repo root with `@astrojs/react`; `output: 'static'`.
- `package.json` with npm workspaces `packages/*`; TS strict; Biome; Vitest.
- Move current `index.html` to `legacy/index.html` (reference only, not built). Keep `CNAME` at root until cutover.
- `.gitignore`: `node_modules`, `dist`, `.astro`.
- **Done when:** `npm run dev` serves a placeholder page; `npm run build`, `npm run lint`, `npm test` all pass.

### 1. Design prototype

- Build hero + star background (simple version) + 3 placeholder cards (Dreams, Locker, City Lit) using current tokens.
- Publish as a private artifact for review; iterate until approved.
- Record the result in `docs/DESIGN.md`: tokens (colour, type scale, spacing, radii), card anatomy, timeline spine, motion rules, reduced-motion behaviour.
- **Done when:** design approved and `DESIGN.md` written. All later sections build against it.

### 2. Star background

- Astro component generating N stars at build time with a seeded PRNG, each with inline custom properties (`--x`, `--y`, `--size`, `--delay`, `--duration`), styled like the `/dreams` twinkle + tiny layers (and optionally the shooting star).
- `@supports (top: random(0%, 100%))` block overriding positions/timings with `random()`; comment explaining the two layers.
- Easter egg line visible only when `random()` is supported.
- `prefers-reduced-motion`: static stars, no twinkle or shooting star.
- **Done when:** identical-looking sky in Chrome/Firefox (static) and Safari 26.2+ (random each load); no runtime JS.

### 3. Assets

- Portrait: crop, sharpen, resize, AVIF + WebP.
- City Lit certificate: HEIC → perspective-correct → trim to the white page → AVIF + WebP (~1200px wide).
- Gestalt certificate: render PDF page → crop to header/name/workshop/date (exclude signatures) → AVIF + WebP.
- Logos: copy SetSweat and Essential Nose SVGs; download CPCAB logo from cpcab.co.uk.
- Store under `src/assets/` so Astro's image pipeline handles sizes/formats where possible; delete `assets/me-*.jpeg`.
- **Done when:** all visuals present, optimised, and previewed.

### 4. Timeline

- Content collection `src/content/timeline/*.md` with zod schema: `date`, `title`, `blurb` (`max(280)`), `visual` (component name or image), `links` (≤ 2).
- Timeline layout: spine with date markers, cards newest first.
- Card component: date → visual → title (Instrument Serif) → blurb → links.
- Hero: photo, name, LinkedIn, email. Short footer.
- Draft all 7 blurbs (first person, full stops, sentence case) for Joseph to edit.
- Static visuals for all cards (logos, certificates); placeholders for Locker and Dreams until sections 5–7.
- **Done when:** homepage renders all 7 cards in order; an over-long blurb fails the build.

### 5. `locker-note` package (independent of 1–4 and 6)

- Copy `../setsweat/src/components/LockerNote/` into `packages/locker-note/src/`.
- Remove SetSweat dependencies: `useProfile`, `UnboxedHeaderRow`, `formatRelativeTime` (the `index.tsx` wrapper is replaced); inline `CutBox` and the surface class styles; drop `cn`; replace `lucide-react` Eye/EyeOff with inline SVGs.
- Convert Tailwind classes to plain CSS shipped with the package.
- Port `tileState.test.ts`, `LockerNote.test.tsx`, `index.test.tsx` to the new CSS/DOM.
- Package `package.json`: React as peer dependency only; exports `LockerNoteField` and types.
- Site demo island: wrapper with state in `localStorage`, pre-filled sample code, `client:visible`.
- **Done when:** package tests pass; demo works in the Locker card.

### 6. `dreams-scene` package (independent of 1–5)

- Copy `index.html` stage markup, `css/scene.css`, `js/scene.js` from `../dreams` @ `f69678a` into `packages/dreams-scene/`.
- Convert to an ES module with `// @ts-check` + JSDoc; scope element lookups to the stage element passed in (no global IDs).
- API: `mount(stageEl, { keyboard?: boolean }) → { next(), prev(), goTo(n), beatCount, beat, on('beat', fn), destroy() }`. Global key listener only when `keyboard: true`.
- `prev()` / `goTo(n)` may need the engine to rebuild state up to beat `n`; investigate `BEATS` / `nextBeat` and choose the simplest correct approach (e.g. replay from 0 with transitions disabled).
- `subtitles.ts`: 18 hand-written subtitles (drafted from `SCRIPT.md`, for Joseph to edit).
- **Done when:** a test page can step forwards/backwards and jump to any beat without visual glitches; `destroy()` cleans up listeners, timers and RAF loops.

### 7. Dreams player and `/dreams`

- React island `DreamsPlayer`: renders the stage, mounts the engine, clickable controls (◀ ▶ buttons, one dot per slide to jump, "Slide n / 18" counter, fullscreen toggle) and subtitle text.
- Two layouts for the same controls, switched by the player's state (`:fullscreen` / a `data-mode` attribute), not duplicated markup:
  - **Inline (card):** controls and subtitle sit underneath the stage.
  - **Fullscreen and `/dreams`:** controls and subtitle are overlaid inside the animation, docked to the bottom of the stage over a subtle gradient scrim; auto-hide after ~3 s of inactivity, reappear on pointer move, tap or key press; stay visible while focused or hovered. Exit-fullscreen button in the overlay.
- Fullscreen API on the player element when supported; otherwise link to `/dreams#n`.
- Controls are real `<button>`s with labels, so mouse, touch and keyboard all work in both layouts.
- Lazy: `client:visible`, and the engine only mounts when in view; pause animation when out of view.
- `/dreams` route: full viewport, `keyboard: true` (← → Space), hash tracks slide (`/dreams#9`), controls and subtitles auto-hide after inactivity, reappear on input.
- **Done when:** card player and `/dreams` both work by mouse, touch and keyboard; deep links work.

### 8. Polish

- View transitions between `/` and `/dreams` (the Dreams card visual morphs into the full stage).
- Scroll-driven entrance animations for cards (`animation-timeline: view()`), disabled under reduced motion.
- Accessibility pass: focus order, visible focus, alt text, `aria-live` for subtitles, contrast.
- Lighthouse pass (performance, accessibility, best practices, SEO).
- Meta: title, description, Open Graph image, favicon.
- **Done when:** Lighthouse ≥ 95 across the board locally; keyboard-only walkthrough works.

### 9. Cutover

- `.github/workflows/deploy.yml`: build with Astro, deploy with `actions/upload-pages-artifact` + `actions/deploy-pages`.
- Move `CNAME` to `public/CNAME`; delete `legacy/`.
- Merge `redesign` into `main` and push.
- In repo settings, switch Pages → Source to "GitHub Actions".
- Verify `https://www.josephmarkus.co.uk` and `/dreams`.
- **Rollback:** switch Pages source back to "Deploy from branch" and revert the merge commit.

## Status (2026-12-11)

Sections 0–8 are built on the local `redesign` branch, and section 9 is prepared. What's left is merging to `main`, pushing, and switching Pages to GitHub Actions.

Changes from the plan, found while building:

- **18 slides, not 19.** The talk has 17 key presses.
- **Dreams engine:** stays plain JS without `// @ts-check`, because checking 1,600 untyped lines would bury `astro check`. Types come from a hand-written `index.d.ts` instead. `engine.js` is excluded from Biome so it stays close to the original.
- **Going back or jumping:** the player destroys and remounts the engine, then `jumpTo(n)` builds slide `n`'s state with transitions off. Going forward one press plays the real animation.
- **Opening lock:** Next is held while a scene is still arriving (13.5 s for the opening). The button pulses and has `aria-disabled` set while it waits.
- **Locker tests:** `index.test.tsx` was not ported, because the SetSweat wrapper it tested (`useProfile`) was replaced by the site's demo. Tests that only asserted Tailwind classes now assert the plain CSS classes, or were dropped where they tested styling alone.
- **Certificates:** both shown as whole pages at the same height (City Lit and Gestalt), as requested later.
- **CPCAB card:** uses the London School of Counselling logo.
- **Essential Nose and SetSweat cards:** full logos. The Essential Nose lockup is rebuilt from its header (icon plus Cormorant Garamond Bold).
- **Performance (Safari freeze):** the sky's keyframes clashed with the dreams scene's global `twinkle` and `shooting` keyframes, which animate `box-shadow`, so the background repainted every frame. Fixed by renaming the sky's keyframes to `sky-*`. Most stars are now static. All animations use only opacity or transform. The inline scene stays paused until it's used and while it's off-screen, and canvases are freed when the scene is destroyed. Idle WebKit CPU fell from about 70% to about 3%.
- **Dreams pills:** one pill per slide. The current pill fills over that slide's animation time.
- **Biome:** excludes Markdown, because its Markdown formatter flattens YAML frontmatter.
- **Design spike:** no separate artifact. The design was checked through local screenshots, and `docs/DESIGN.md` records it.

## Out of scope

- Publishing `locker-note` to npm.
- Updating SetSweat to consume the package.
- LinkedIn and CV content changes.
- Publishing `SCRIPT.md`, `practice.html` or the script PDF.
