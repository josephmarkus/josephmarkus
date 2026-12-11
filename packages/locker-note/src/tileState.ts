/** Junk-glyph frames a tile flickers through before landing on its real
 *  character — the beat that reads as a combination lock settling. */
export const SCRAMBLE_FRAMES = 2;

/** Milliseconds per frame. Doubles as the per-tile stagger, so tile N starts
 *  settling N frames after tile 0 and the note resolves left to right. */
export const FRAME_MS = 35;

const SCRAMBLE_GLYPHS = "ABCDEFGHJKLMNPQRSTUVWXYZ0123456789#%&*";

type TileState = "masked" | "scrambling" | "shown";

export function tileState(
	index: number,
	frame: number,
	scrambleFrames = SCRAMBLE_FRAMES,
): TileState {
	const local = frame - index;
	if (local <= 0) return "masked";
	if (local <= scrambleFrames) return "scrambling";
	return "shown";
}

/** Derived from the tile and frame rather than `Math.random` — the flicker
 *  looks arbitrary but stays identical across re-renders of the same frame
 *  (and is assertable in tests). */
export function scrambleGlyph(index: number, frame: number): string {
	return SCRAMBLE_GLYPHS[(index * 7 + frame * 13) % SCRAMBLE_GLYPHS.length];
}

/** How a run is paced. A short note has only a few tiles to stagger through,
 *  so at the normal pace the whole reveal is over before it registers — the
 *  drama a long note gets for free is entirely down to having more tiles. It
 *  gets a slower frame and a longer flicker per tile instead, which lands it
 *  in the same ballpark. Everything derives the pace from the note's length,
 *  so nothing has to be told which one is in play. */
type TilePace = { frameMs: number; scrambleFrames: number };

const NORMAL_PACE: TilePace = {
	frameMs: FRAME_MS,
	scrambleFrames: SCRAMBLE_FRAMES,
};
const LARGE_PACE: TilePace = { frameMs: 70, scrambleFrames: 4 };

export function paceFor(length: number): TilePace {
	return isLargeLength(length) ? LARGE_PACE : NORMAL_PACE;
}

/** Frames needed for every tile of a `length`-character note to settle. */
export function totalFrames(length: number): number {
	return length + paceFor(length).scrambleFrames;
}

/** What the tile row is doing. `open` settles in and then stays legible;
 *  `closing` runs until every tile is masked, at which point the caller is
 *  expected to drop back to `closed`. */
export type TileMode = "closed" | "open" | "closing";

export function tileStateForMode(
	mode: TileMode,
	index: number,
	frame: number,
	length: number,
): TileState {
	const { scrambleFrames } = paceFor(length);
	if (mode === "closed") return "masked";
	if (mode === "open") return tileState(index, frame, scrambleFrames);
	// Closing is the mirror image of opening — the rightmost tile goes first,
	// and each one runs shown → scrambling → masked. Reusing the same ramp
	// against a mirrored index keeps one notion of "how far along" for both.
	const mirrored = tileState(length - 1 - index, frame, scrambleFrames);
	if (mirrored === "masked") return "shown";
	if (mirrored === "shown") return "masked";
	return "scrambling";
}

/** Up to this many characters, a note is shown on bigger tiles. */
const LARGE_NOTE_MAX = 4;

function isLargeLength(length: number): boolean {
	return length > 0 && length <= LARGE_NOTE_MAX;
}

/** Whether a note is short enough for the bigger tiles. At a few characters
 *  the row reads as a keypad code rather than as a line of text, and the extra
 *  size makes that. Everything the field is built from scales off one custom
 *  property, so the text metrics follow the tiles up — see styles.css. */
export function isLargeNote(text: string): boolean {
	return isLargeLength(text.length);
}

/** Splits a note into the runs that have to wrap as one.
 *
 *  Text never breaks *before* a space: the space belongs to the line its
 *  character is on, and if it won't fit there they move to the next line
 *  together. Tiles wrap as independent boxes and have no such rule, so a row
 *  could start with a blank slot while the textarea laying out the same note
 *  had already pulled that character down — the two disagreeing about where
 *  the line ends. Grouping each character with the spaces that follow it gives
 *  the tiles the same break opportunities the text has. */
export function breakGroups(note: string): string[] {
	const groups: string[] = [];
	for (const char of note) {
		const last = groups.length - 1;
		// A leading space has no character to attach to and starts its own run.
		if (char === " " && last >= 0) groups[last] += char;
		else groups.push(char);
	}
	return groups;
}

export function prefersReducedMotion(): boolean {
	// matchMedia is absent in the test DOM and during SSR — treat it as "no
	// preference expressed" rather than guessing.
	return (
		typeof window !== "undefined" &&
		window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true
	);
}

/** Wall-clock length of a full settle, and therefore how long a caller must
 *  wait before the note is readable. Zero under reduced motion, where the
 *  reveal is instant — kept here so the animation and anything sequenced
 *  behind it can't disagree about when it ends. */
export function revealDurationMs(length: number): number {
	return prefersReducedMotion()
		? 0
		: totalFrames(length) * paceFor(length).frameMs;
}
