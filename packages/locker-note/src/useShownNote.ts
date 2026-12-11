import { useEffect, useState } from "react";
import { revealDurationMs } from "./tileState";

type Committed = { text: string; was: string };

/** The note the field is showing — what it sizes, announces and animates
 *  itself by — which is not always the note it has been given.
 *
 *  A commit goes through a mutation whose optimistic update only lands a tick
 *  later (see profile-context), so between leaving the field and the prop
 *  catching up there is a render carrying the *previous* note. That render is
 *  the first frame of the closing run, and it plays at the old note's width
 *  before snapping to the new one. Holding what was just committed covers the
 *  gap.
 *
 *  It is dropped as soon as the prop moves at all, and in any case once the
 *  run it was covering is over: a save that fails leaves the prop exactly
 *  where it was, which no amount of comparing would reveal. */
export function useShownNote(savedNote: string) {
	const [committed, setCommitted] = useState<Committed | null>(null);

	// Reconciled during render rather than in an effect, so the prop landing
	// and this being dropped are the same paint — see the same pattern for the
	// reveal toggle in LockerNoteField.
	if (committed && committed.was !== savedNote) setCommitted(null);

	useEffect(() => {
		if (!committed) return;
		const id = setTimeout(
			() => setCommitted(null),
			revealDurationMs(committed.text.length),
		);
		return () => clearTimeout(id);
	}, [committed]);

	return {
		note: committed?.text ?? savedNote,
		/** Call with the value handed to the caller's `onCommit`, trimmed as the
		 *  caller stores it — anything else and the prop would land looking like
		 *  a change and drop this early. */
		holdCommitted: (text: string) => setCommitted({ text, was: savedNote }),
	};
}
