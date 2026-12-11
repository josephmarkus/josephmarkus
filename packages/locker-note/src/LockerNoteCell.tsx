import { LockerNoteTiles } from "./LockerNoteTiles";
import type { TileMode } from "./tileState";

export const NOTE_PLACEHOLDER = "ID, PIN, cue";

type Props = {
	/** What the cell has to hold: the draft while it is being edited, the note
	 *  otherwise. */
	text: string;
	mode: TileMode;
	/** Kept in flow but out of sight, standing in for the textarea on top. */
	hidden?: boolean;
	/** Overrides the hint shown while there is no note. */
	placeholder?: string;
};

/** The one thing the field measures itself by, in both states: the tiles, or
 *  the hint when there is nothing to show yet.
 *
 *  While the note is being edited the same tiles stay in flow behind the
 *  textarea, invisible — so the cell's width, height and wrap points come from
 *  the same box whether or not the field has focus, and tapping in can't resize
 *  it. */
export function LockerNoteCell({
	text,
	mode,
	hidden,
	placeholder = NOTE_PLACEHOLDER,
}: Props) {
	if (text) return <LockerNoteTiles note={text} mode={mode} hidden={hidden} />;

	return (
		<span
			className={`locker-note__placeholder locker-note__text locker-note__line${hidden ? " is-hidden" : ""}`}
		>
			{placeholder}
		</span>
	);
}
