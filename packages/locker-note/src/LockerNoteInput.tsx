import { type KeyboardEvent, type ReactNode, useCallback } from "react";
import { NOTE_PLACEHOLDER } from "./LockerNoteCell";

type Props = {
	draft: string;
	onDraftChange: (next: string) => void;
	/** Called on blur, and on Enter — which passes `viaKeyboard`, because the
	 *  field is about to unmount with focus still inside it and the caller has
	 *  to put focus somewhere. */
	onCommit: (viaKeyboard: boolean) => void;
	/** Escape, which is keyboard by definition. */
	onCancel: () => void;
	/** Tiles playing the unlock over the top of the (already focused) field. */
	cover?: ReactNode;
	placeholder?: string;
	label?: string;
};

/** The editing half of the locker note: a mono textarea laid over the cell,
 *  wrapping onto further lines exactly where the tiles it replaces do.
 *
 *  The textarea only has to *fit* the box the tiles behind it already define:
 *  `.locker-note__text` shifts its run half a slot to sit where the tiles
 *  centre their characters, `.locker-note__line` puts a line of text on a row
 *  of tiles, and per-character wrapping (spaces included) lands the line
 *  breaks in the same places. */
export function LockerNoteInput({
	draft,
	onDraftChange,
	onCommit,
	onCancel,
	cover,
	placeholder = NOTE_PLACEHOLDER,
	label = "Locker note",
}: Props) {
	// Stable, so React only runs it when the field mounts. An inline ref
	// callback is re-attached on every render, which would drag the caret back
	// to the end of the note after every keystroke.
	const takeFocus = useCallback((el: HTMLTextAreaElement | null) => {
		if (!el) return;
		// Focus has to land inside the tap for mobile keyboards to open.
		el.focus();
		// A programmatic focus leaves the caret in front of the note; carry on
		// from the end of it, which is where tapping a note to edit implies.
		el.setSelectionRange(el.value.length, el.value.length);
	}, []);

	const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
		if (e.key === "Enter") {
			// A note is one value that happens to wrap, not several lines, so
			// Enter still means "done" here rather than inserting a break.
			e.preventDefault();
			onCommit(true);
		}
		if (e.key === "Escape") onCancel();
	};

	return (
		<>
			<textarea
				value={draft}
				// Pasted line breaks would land in the note as characters with no
				// tile to show them; a note is a single line's worth of value.
				onChange={(e) => onDraftChange(e.target.value.replace(/[\r\n]+/g, " "))}
				onBlur={() => onCommit(false)}
				onKeyDown={handleKeyDown}
				ref={takeFocus}
				maxLength={255}
				rows={1}
				placeholder={placeholder}
				aria-label={label}
				className="locker-note__input locker-note__text locker-note__line"
			/>
			{cover && (
				// pointer-events: none — a second tap during the reveal should reach
				// the field, not bounce off the cover. aria-hidden because it is
				// scenery over a textarea that already carries the note. Painted the
				// field's own surface, since it has to hide the textarea under it.
				<span aria-hidden="true" className="locker-note__cover">
					{cover}
				</span>
			)}
		</>
	);
}
