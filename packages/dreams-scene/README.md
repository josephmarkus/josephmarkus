# @josephmarkus/dreams-scene

The moonlit desert scene from the talk *Dreams and the Psychodynamic*, as a mountable module. Copied from the `dreams` repo at `f69678a`; this package is now the canonical copy.

The drawing code in `src/engine.js` is kept as close to the original as possible (plain JS, excluded from Biome). The changes: it mounts into a root element, tracks its timers so `destroy()` stops everything, makes the keyboard opt-in, reports presses through `onSlide`, and can build any slide's state instantly with `jumpTo()`.

```js
import { mount } from "@josephmarkus/dreams-scene";
import "@josephmarkus/dreams-scene/scene.css";

const scene = mount(element, { keyboard: true, onSlide: (n) => console.log(n) });
scene.next();       // plays the next press; false while an animation still has to finish
scene.jumpTo(8);    // on a fresh mount: builds slide 8 instantly
scene.destroy();
```

Slides: one per key press of the talk, 18 in all (`src/slides.js`), each with a subtitle (`src/subtitles.js`). The engine only animates forwards, so going back means destroying, remounting and calling `jumpTo()`.

The subtitles also come in eight more languages (`src/translations.js`: Lithuanian, French, German, Spanish, Polish, Portuguese, Italian, Japanese), built from the talk video's translated captions in the `dreams` repo: `node scripts/subtitles-from-captions.mjs ../../../dreams`.
