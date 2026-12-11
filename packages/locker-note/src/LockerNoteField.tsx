import { useCallback, useEffect, useRef, useState } from "react";
import { LockerNoteCell } from "./LockerNoteCell";
import { LockerNoteInput } from "./LockerNoteInput";
import { LockerNoteReveal } from "./LockerNoteReveal";
import { LockerNoteTiles } from "./LockerNoteTiles";
import { isLargeNote, revealDurationMs, type TileMode } from "./tileState";
import { useShownNote } from "./useShownNote";

type Props = {
	note: string;
	revealed: boolean;
	onToggleReveal: () => void;
	/** Called on blur/Enter with the edited value — including when it is
	 *  unchanged, which the caller is expected to treat as a no-op. */
	onCommit: (next: string) => void;
};

export function LockerNoteField({
	note: savedNote,
	revealed,
	onToggleReveal,
	onCommit,
}: Props) {
	const [isEditing, setIsEditing] = useState(false);
	const [isUnlocking, setIsUnlocking] = useState(false);
	const [isLocking, setIsLocking] = useState(false);

	// Not always the note it was handed: leaving the field paints a render or
	// two before the commit comes back round through the prop.
	const { note, holdCommitted } = useShownNote(savedNote);

	const [draft, setDraft] = useState(note);

	let mode: TileMode = "closed";
	if (isLocking) mode = "closing";
	else if (revealed || isUnlocking) mode = "open";

	// The tiles play over the top of the (already focused) input while it
	// unlocks, then get out of the way.
	useEffect(() => {
		if (!isUnlocking) return;
		const id = setTimeout(
			() => setIsUnlocking(false),
			revealDurationMs(note.length),
		);
		return () => clearTimeout(id);
	}, [isUnlocking, note.length]);

	// Closing plays the mirror of the unlock — rightmost tile first — instead
	// of blanking. Driven from its own state so the run has a defined end,
	// after which the tiles rest closed.
	useEffect(() => {
		if (!isLocking) return;
		// note.length, not draft.length — the tiles playing shut render `note`,
		// and a draft that never got edited can be a stale length.
		const id = setTimeout(
			() => setIsLocking(false),
			revealDurationMs(note.length),
		);
		return () => clearTimeout(id);
	}, [isLocking, note.length]);

	// Pressing the eye to hide should play shut exactly like leaving the field
	// does. Derived during render, not in an effect: an effect only runs after
	// the commit, so there would be one painted frame where `revealed` is
	// already false but the closing run has not started — the tiles blink
	// fully masked and then replay from fully shown. Leaving the field never
	// showed this because it sets both pieces of state in one handler.
	const [wasRevealed, setWasRevealed] = useState(revealed);
	if (wasRevealed !== revealed) {
		setWasRevealed(revealed);
		if (!revealed && note) setIsLocking(true);
	}

	const startEditing = () => {
		setDraft(note);
		setIsLocking(false);
		// The input mounts and focuses now, within the tap — deferring it until
		// the reveal had finished left mobile keyboards shut, since they only
		// open for a focus that happens inside the user gesture. The tiles
		// cover it meanwhile, so the reveal still reads as playing first.
		setIsEditing(true);
		if (note && !revealed) setIsUnlocking(true);
	};

	// Editing swaps the trigger out for the textarea, so ending it from the
	// keyboard would drop focus onto the body and lose a keyboard user their
	// place. Send it back to the button they started from — but only then:
	// clicking away has already put focus somewhere they chose.
	const returnFocus = useRef(false);
	const triggerRef = useCallback((el: HTMLButtonElement | null) => {
		if (!el || !returnFocus.current) return;
		returnFocus.current = false;
		el.focus();
	}, []);

	const leaveEditing = (save: boolean, viaKeyboard = false) => {
		returnFocus.current = viaKeyboard;
		setIsEditing(false);
		setIsUnlocking(false);
		if (save) {
			holdCommitted(draft.trim());
			onCommit(draft);
		}
		if (!revealed && (save ? draft.trim() : note)) setIsLocking(true);
	};

	const commit = (viaKeyboard: boolean) => leaveEditing(true, viaKeyboard);

	// What the field is currently holding, and therefore sizing itself by — the
	// draft while it is being edited, so it keeps up as you type.
	const shown = isEditing ? draft : note;

	// While editing, the input sits over an invisible copy of the draft's tiles
	// (which size the field) and — while unlocking — the note's tiles cover it.
	// Otherwise the tiles are a button that starts editing.
	let cell = (
		<button
			type="button"
			ref={triggerRef}
			onClick={startEditing}
			aria-label={note ? "Edit locker note" : "Add locker note"}
			className="locker-note__cell locker-note__trigger"
		>
			<LockerNoteCell text={note} mode={mode} />
		</button>
	);
	if (isEditing) {
		let cover = null;
		if (isUnlocking) cover = <LockerNoteTiles note={note} mode="open" />;
		cell = (
			<div className="locker-note__cell">
				<LockerNoteCell text={draft} mode="closed" hidden />
				<LockerNoteInput
					draft={draft}
					onDraftChange={setDraft}
					onCommit={commit}
					onCancel={() => leaveEditing(false, true)}
					cover={cover}
				/>
			</div>
		);
	}

	const rootClass = `locker-note${isLargeNote(shown) ? " locker-note--large" : ""}`;
	const shellClass = `locker-note__shell${shown ? "" : " locker-note__shell--empty"}`;

	return (
		// .locker-note carries the tile metrics the tiles and the textarea both
		// size themselves from — see styles.css.
		<div className={rootClass}>
			{/* Announced on toggle, and the only place the note exists as
			    readable text — the tiles themselves are per-character spans. */}
			<span role="status" className="locker-note__status">
				{revealed ? note : ""}
			</span>

			{/* The field is as wide as what's in it: half the container while it is
			    empty, then whatever the note comes to, capped at the container —
			    where the tiles start wrapping onto further lines instead. Both
			    states measure the same `LockerNoteCell`, so the width, the wrap
			    points and the height are the same whether or not it has focus.
			    The shell is painted the border colour with the surface inset a
			    pixel inside it, because the cut corners clip a real border away. */}
			<div className={shellClass}>
				<div className="locker-note__surface">
					{cell}

					<span aria-hidden="true" className="locker-note__divider" />

					<LockerNoteReveal
						revealed={revealed}
						onToggle={onToggleReveal}
						disabled={!note}
					/>
				</div>
			</div>
		</div>
	);
}
