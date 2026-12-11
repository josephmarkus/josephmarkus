import {
	breakGroups,
	scrambleGlyph,
	type TileMode,
	tileStateForMode,
} from "./tileState";
import { useTileReveal } from "./useTileReveal";

type Props = {
	note: string;
	mode: TileMode;
	/** Kept in flow but out of sight — the tiles go on holding the cell's shape
	 *  while the textarea sits over them. */
	hidden?: boolean;
};

/** Every tile is one fixed width, so a masked note gives away its length and
 *  nothing else. Width, height, type size and gap all come from the
 *  `--locker-note-*` metrics in styles.css, shared with the textarea. */
export function LockerNoteTiles({ note, mode, hidden }: Props) {
	const frame = useTileReveal(note.length, mode);

	// Index belongs in the key here: tiles are positional, and the same
	// character recurs within one note.
	const renderTile = (char: string, index: number) => {
		// A space gets no tile but still takes a full slot — in the textarea it
		// is a character like any other, and a narrower gap here would resize the
		// field on focus.
		if (char === " ")
			return (
				<span
					key={index}
					className="locker-note__tile locker-note__tile--space"
				/>
			);

		const state = tileStateForMode(mode, index, frame, note.length);
		// A masked tile shows nothing; a scrambling one a passing glyph.
		let glyph = char;
		if (state === "masked") glyph = "";
		else if (state === "scrambling") glyph = scrambleGlyph(index, frame);
		return (
			<span key={index} className="locker-note__tile" data-state={state}>
				{glyph}
			</span>
		);
	};

	let index = 0;
	const groups = breakGroups(note).map((chars) => {
		const start = index;
		index += chars.length;
		return { chars, start };
	});

	return (
		<span
			aria-hidden="true"
			className={`locker-note__tiles${hidden ? " is-hidden" : ""}`}
		>
			{groups.map(({ chars, start }) => (
				// The group is what wraps; inside it the tiles sit on the same gap
				// as everywhere else, so the run reads as one unbroken rhythm.
				<span key={start} className="locker-note__group">
					{[...chars].map((char, offset) => renderTile(char, start + offset))}
				</span>
			))}
		</span>
	);
}
