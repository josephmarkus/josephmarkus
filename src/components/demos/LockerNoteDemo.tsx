import { LockerNoteField } from "@josephmarkus/locker-note";
import "@josephmarkus/locker-note/styles.css";
import { useEffect, useState } from "react";
import "./LockerNoteDemo.css";

const STORAGE_KEY = "locker-note-demo";
const SAMPLE = "247";

/** The site's stand-in for SetSweat's profile storage: the note lives in
 *  localStorage, so a visitor's own code survives a reload. */
export default function LockerNoteDemo() {
	const [note, setNote] = useState(SAMPLE);
	const [revealed, setRevealed] = useState(false);

	useEffect(() => {
		const saved = localStorage.getItem(STORAGE_KEY);
		if (saved !== null) setNote(saved);
	}, []);

	const commit = (next: string) => {
		const trimmed = next.trim();
		if (trimmed === note) return;
		setNote(trimmed);
		localStorage.setItem(STORAGE_KEY, trimmed);
	};

	return (
		<div className="locker-demo">
			<p className="locker-demo__label">Locker note</p>
			<LockerNoteField
				note={note}
				revealed={revealed}
				onToggleReveal={() => setRevealed((r) => !r)}
				onCommit={commit}
			/>
			<p className="locker-demo__hint">
				Tap the eye to reveal it, or tap the tiles to type your own.
			</p>
		</div>
	);
}
