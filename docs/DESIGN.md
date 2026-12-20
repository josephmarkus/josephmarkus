# Design

The site is a night sky with a timeline of cards on it. Tokens come from the previous single-page site; the sky comes from the `/dreams` scene.

## Tokens (`src/styles/global.css`)

| Token | Light scheme | Dark scheme |
|---|---|---|
| `--clr-bg` | `#4e3524` (warm brown) | `#1e1a17` (near black) |
| `--clr-text` | `#f7f3ee` | `#f5f0eb` |
| `--clr-muted` | `#d4c8be` | `#b8afa6` |
| `--clr-line` | `#6b4f3a` | `#3a342f` |
| `--clr-accent` | `#e76ba3` | `#e76ba3` |
| `--clr-surface` | bg mixed toward black | bg mixed toward line |

Both schemes are dark enough for stars. Colours switch with `light-dark()`; `color-scheme: light dark` follows the system.

- **Type:** Instrument Serif for headings (`--fs-hero`, `--fs-title`), Inter for text (`--fs-base`, `--fs-sm`). Fluid sizes with `clamp()`.
- **Radii:** cards `1.25rem`, visuals inside cards `0.875rem`, pills `999px`.
- **Layout:** one column, `46rem` max, `--pad` gutters.

## Cascade layers

`reset, tokens, locker-note, base, components, utilities`, declared inline at the top of `<head>` (in `Base.astro`) so bundling order can't change it. Package layers sit below the site's, so the site can theme them.

## Sky (`src/components/StarField.astro`)

Fixed behind everything: a haze gradient, 90 coloured stars (a quarter of them glint), 110 still tiny stars and one shooting star, styled like the `/dreams` pens.

1. **Every browser:** positions, sizes and timings are generated at build time with a seeded PRNG and passed as inline custom properties. No runtime JavaScript.
2. **CSS `random()`** (now in Safari and Chrome): an `@supports` block overrides them with `random()`, so the sky changes on every load.

Only a quarter of the stars glint, with opacity-only keyframes named `sky-*`. They must not clash with the dreams scene's global keyframe names. An always-on background has to cost close to nothing.

Reduced motion: no twinkle, no shooting star.

## Timeline

- A spine line with an accent marker per entry; the date sits above each card.
- **Card anatomy:** visual → title (serif) → blurb (at most 280 characters, enforced by the content schema) → up to two pill links.
- **Visual treatments:**
  - `logo`: centred on a tinted panel (`background` in frontmatter).
  - `lockup` (Essential Nose): the logo on a blend of three oils. Drawings from Essential Nose's oil pages (`src/assets/timeline/oils/`) frame the name: the lemon nearly whole in the top left, rosemary leaning back at 45° off the top right, the top third of an upright eucalyptus rising from the bottom centre, its tips fading out (a mask) well below the name. Each oil's colour spreads from its drawing in a blurred radial gradient wide enough to run into the others, so no cream shows between them. Nothing is drawn around the name: a glow there looked odd.
  - `document`: a certificate as paper, tilted 2°, straightening on hover.
  - `demo`: a React island hydrated `client:visible`.
  - `figure`: a static drawing in markup, no JavaScript (SAD Cities: London vs New York on 31 December, in the app's own night/daylight/sun colours).
- On wide entries (container query `≥ 42rem`), logo and document cards put text beside the visual.
- Cards fade and rise in with a scroll-driven animation (`animation-timeline: view()`), only with no reduced-motion preference.

## Dreams player

- **Inline:** a 16:10 screen, then subtitle, controls (◀, "Slide n / 18", ▶ or Start, a "Full screen" button) and one pill per slide. The current pill fills over that slide's animation time. Until Start is pressed, only the poster, Start, the language pill and Full screen show: the subtitles, counter and pills are folded away (and inert). Start unfolds them and fades them in. The screen shows the talk's YouTube thumbnail ("Freud vs Jung on dreams", re-rendered at 16:10 from `../dreams/youtube/thumbnail.html` into `src/assets/dreams-poster.jpg`) and no pill is selected. Start loads the engine, fades the poster out and selects slide 1. While it downloads, the poster dims under "Loading..." (the dots glint in turn, like the stars; still under reduced motion) and the first pill fills pink, easing most of the way until the scene arrives. The poster is stored at 1280×800, the largest it's drawn at, and served as WebP at 640, 960 and 1280 wide. The scene pauses while it's off-screen.
- **Full screen and `/dreams`:** the same controls move inside the scene, docked at the bottom over a dark scrim, and fade out after 3 s without input. They come back on pointer, touch or key, and stay while hovered or focused.
- **Subtitle language:** a globe pill ("EN", "LT"…) beside the right-hand buttons, a native `<select>` laid invisibly over it. Nine languages (`packages/dreams-scene/src/translations.js`). The choice is saved in `localStorage`; without one, the browser's own language is used if it's on the list. Only the subtitles change language, not the controls.
- The stage has `view-transition-name: dreams-stage`; cross-document view transitions are on for `/` ↔ `/dreams`.

## Motion rules

- Ease-out for entrances (`--ease-out`), nothing longer than about 0.6 s outside the dreams scene.
- `prefers-reduced-motion: reduce` turns off view transitions, scroll entrances, the twinkle and the shooting star.

## Corners

Cards, their visual panels, the Dreams screen, the locker panel and the portrait share the radius tokens (`--radius-card`, `--radius-visual`). Where `corner-shape` is supported they become squircles, and the tokens grow (1.25 → 2.25 rem, 0.875 → 1.6 rem), because a squircle with the same radius reads squarer. Other browsers keep ordinary rounded corners.
