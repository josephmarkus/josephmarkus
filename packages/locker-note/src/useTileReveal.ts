import { useEffect, useState } from "react";
import {
	paceFor,
	prefersReducedMotion,
	type TileMode,
	totalFrames,
} from "./tileState";

/** Drives the settle ramp. Returns the current frame; pair it with
 *  `tileStateForMode` to render one tile.
 *
 *  Keyed on the mode rather than on "is it animating", because `open` and
 *  `closing` are both animating: a shared flag would leave the ramp parked at
 *  the end of the opening run when the note starts closing, and every tile
 *  would compute straight to masked instead of playing shut. */
export function useTileReveal(length: number, mode: TileMode): number {
	const [run, setRun] = useState({ mode, frame: 0 });

	// Reset during render, not in the effect below: an effect only runs after
	// the commit, so a mode change would paint one frame carrying the previous
	// run's progress — for open→closing that is a finished ramp, i.e. the note
	// blinking shut before the closing run has started.
	if (run.mode !== mode) setRun({ mode, frame: 0 });

	useEffect(() => {
		if (mode === "closed") return;
		const max = totalFrames(length);
		if (prefersReducedMotion()) {
			setRun({ mode, frame: max });
			return;
		}
		// Tracked in a local rather than read back off state, so the interval
		// never has to clear itself from inside a state updater.
		let current = 0;
		const id = setInterval(() => {
			current += 1;
			setRun({ mode, frame: current });
			if (current >= max) clearInterval(id);
		}, paceFor(length).frameMs);
		return () => clearInterval(id);
	}, [length, mode]);

	return run.mode === mode ? run.frame : 0;
}
