# @josephmarkus/locker-note

A note field for a locker code, PIN or cue. The note hides behind fixed-width tiles (so only its length shows) and settles like a combination lock when revealed. Tapping the tiles turns them into a mono textarea laid exactly over them, so the field never reflows.

Extracted from [SetSweat](https://www.setsweat.com/) (`src/components/LockerNote` at `20fed4f`). Not published yet.

## Use

```tsx
import { LockerNoteField } from "@josephmarkus/locker-note";
import "@josephmarkus/locker-note/styles.css";

<LockerNoteField
	note={note}
	revealed={revealed}
	onToggleReveal={() => setRevealed((r) => !r)}
	onCommit={(next) => save(next.trim())}
/>;
```

The component is controlled: you own where the note is stored. `onCommit` fires on blur and Enter, including when nothing changed, so treat an unchanged value as a no-op.

## Theme

Plain CSS in `@layer locker-note`, themed with custom properties on `.locker-note` (see the top of `src/styles.css`): surface, border, focus, text, muted, tile, mask, scramble, hover and the two font stacks.

## Dependencies

React 19 as a peer dependency. Nothing else: the eye icons are inlined from Lucide.
