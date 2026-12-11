import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
	breakGroups,
	FRAME_MS,
	isLargeNote,
	paceFor,
	revealDurationMs,
	SCRAMBLE_FRAMES,
	scrambleGlyph,
	type TileMode,
	tileState,
	tileStateForMode,
	totalFrames,
} from "./tileState";
import { useTileReveal } from "./useTileReveal";

describe("tileState.test.ts", () => {
	describe("isLargeNote", () => {
		it("scales up a note of a few characters", () => {
			expect(isLargeNote("4417")).toBe(true);
			expect(isLargeNote("7")).toBe(true);
		});

		it("leaves a longer note at its normal size", () => {
			expect(isLargeNote("44175")).toBe(false);
			expect(isLargeNote("twenty something here")).toBe(false);
		});

		it("leaves an empty field alone — there are no tiles to make dramatic", () => {
			expect(isLargeNote("")).toBe(false);
		});
	});

	describe("breakGroups", () => {
		it("keeps a space with the character it follows", () => {
			// Text never breaks before a space, so "twenty something here" can't put
			// the space at the start of a line: the 'g' comes down with it.
			expect(breakGroups("ab cd")).toEqual(["a", "b ", "c", "d"]);
		});

		it("keeps a whole run of spaces with that character", () => {
			expect(breakGroups("a  b")).toEqual(["a  ", "b"]);
		});

		it("lets a leading space start its own run, having nothing to attach to", () => {
			expect(breakGroups(" ab")).toEqual([" ", "a", "b"]);
		});

		it("breaks between every other character, as break-all does", () => {
			expect(breakGroups("4417")).toEqual(["4", "4", "1", "7"]);
			expect(breakGroups("")).toEqual([]);
		});
	});

	describe("tileState", () => {
		it("is masked before its frame arrives", () => {
			expect(tileState(3, 0)).toBe("masked");
			expect(tileState(3, 3)).toBe("masked");
		});

		it("scrambles for SCRAMBLE_FRAMES once its frame arrives", () => {
			expect(tileState(3, 4)).toBe("scrambling");
			expect(tileState(3, 3 + SCRAMBLE_FRAMES)).toBe("scrambling");
		});

		it("is shown once scrambling is over", () => {
			expect(tileState(3, 4 + SCRAMBLE_FRAMES)).toBe("shown");
		});

		it("settles tiles left to right", () => {
			// One frame apart at the same frame number: earlier tiles are further along.
			expect(tileState(0, 3)).toBe("shown");
			expect(tileState(2, 3)).toBe("scrambling");
			expect(tileState(5, 3)).toBe("masked");
		});
	});

	describe("scrambleGlyph", () => {
		it("is deterministic for a given tile and frame", () => {
			expect(scrambleGlyph(4, 7)).toBe(scrambleGlyph(4, 7));
		});

		it("changes between frames of the same tile", () => {
			expect(scrambleGlyph(4, 7)).not.toBe(scrambleGlyph(4, 8));
		});

		it("returns a single character", () => {
			for (let i = 0; i < 40; i++) {
				expect(scrambleGlyph(i, i * 3)).toHaveLength(1);
			}
		});
	});

	describe("totalFrames", () => {
		it("covers the stagger plus the last tile's scramble", () => {
			expect(totalFrames(10)).toBe(10 + SCRAMBLE_FRAMES);
			expect(tileState(9, totalFrames(10))).toBe("shown");
		});
	});

	describe("tileStateForMode", () => {
		it("holds every tile masked while closed", () => {
			expect(tileStateForMode("closed", 0, 99, 4)).toBe("masked");
			expect(tileStateForMode("closed", 3, 99, 4)).toBe("masked");
		});

		it("settles left to right while opening", () => {
			// Eight characters: a short note runs on the slower pace, where every
			// tile is still mid-scramble at frame 3 (see paceFor).
			expect(tileStateForMode("open", 0, 3, 8)).toBe("shown");
			expect(tileStateForMode("open", 7, 3, 8)).toBe("masked");
		});

		it("starts closing from a fully shown note", () => {
			for (let i = 0; i < 4; i++) {
				expect(tileStateForMode("closing", i, 0, 4)).toBe("shown");
			}
		});

		it("closes right to left — the mirror of opening", () => {
			expect(tileStateForMode("closing", 7, 3, 8)).toBe("masked");
			expect(tileStateForMode("closing", 0, 3, 8)).toBe("shown");
		});

		it("ends with every tile masked", () => {
			const frame = totalFrames(4);
			for (let i = 0; i < 4; i++) {
				expect(tileStateForMode("closing", i, frame, 4)).toBe("masked");
			}
		});

		it("scrambles on the way out too", () => {
			expect(tileStateForMode("closing", 3, 1, 4)).toBe("scrambling");
		});
	});

	describe("revealDurationMs", () => {
		it("covers the whole settle, so callers sequenced behind it aren't early", () => {
			expect(revealDurationMs(10)).toBe(totalFrames(10) * FRAME_MS);
		});

		it("grows with the note", () => {
			expect(revealDurationMs(20)).toBeGreaterThan(revealDurationMs(4));
		});

		it("is zero under reduced motion, where the reveal is instant", () => {
			vi.stubGlobal(
				"matchMedia",
				vi
					.fn()
					.mockReturnValue({ matches: true }) as unknown as typeof matchMedia,
			);
			expect(revealDurationMs(10)).toBe(0);
			vi.unstubAllGlobals();
		});
	});

	describe("paceFor", () => {
		it("slows a short note down, so its reveal doesn't blink past", () => {
			// Four tiles at the normal pace settle in about 200ms: the drama a long
			// note gets is entirely down to having more tiles to stagger through.
			expect(paceFor(4).frameMs).toBeGreaterThan(FRAME_MS);
			expect(paceFor(4).scrambleFrames).toBeGreaterThan(SCRAMBLE_FRAMES);
		});

		it("lands a short note in the same ballpark as one that fills the field", () => {
			const full = revealDurationMs(21);
			expect(revealDurationMs(4)).toBeGreaterThan(full / 2);
			expect(revealDurationMs(4)).toBeLessThan(full);
		});

		it("leaves a longer note, and an empty one, at the normal pace", () => {
			const normal = { frameMs: FRAME_MS, scrambleFrames: SCRAMBLE_FRAMES };
			expect(paceFor(21)).toEqual(normal);
			expect(paceFor(0)).toEqual(normal);
		});
	});
});

describe("useTileReveal.test.ts", () => {
	describe("useTileReveal", () => {
		beforeEach(() => vi.useFakeTimers());
		afterEach(() => vi.useRealTimers());

		it("stays at frame 0 while closed", () => {
			const { result } = renderHook(() => useTileReveal(6, "closed"));
			act(() => vi.advanceTimersByTime(FRAME_MS * 20));
			expect(result.current).toBe(0);
		});

		it("advances one frame per FRAME_MS while opening", () => {
			const { result } = renderHook(() => useTileReveal(6, "open"));
			expect(result.current).toBe(0);
			act(() => vi.advanceTimersByTime(FRAME_MS * 3));
			expect(result.current).toBe(3);
		});

		it("stops advancing once every tile has settled", () => {
			const { result } = renderHook(() => useTileReveal(6, "open"));
			act(() => vi.advanceTimersByTime(FRAME_MS * 100));
			expect(result.current).toBe(totalFrames(6));
		});

		it("resets to 0 the moment it closes", () => {
			const { result, rerender } = renderHook(
				({ mode }: { mode: TileMode }) => useTileReveal(6, mode),
				{ initialProps: { mode: "open" as TileMode } },
			);
			act(() => vi.advanceTimersByTime(FRAME_MS * 4));
			expect(result.current).toBeGreaterThan(0);
			rerender({ mode: "closed" });
			expect(result.current).toBe(0);
		});

		it("restarts the ramp when a settled open run turns into a closing one", () => {
			// The regression: `open` and `closing` are both animating, so a shared
			// "is it active" flag left the ramp parked at the end of the opening
			// run and every tile computed straight to masked — no play-out at all.
			const { result, rerender } = renderHook(
				({ mode }: { mode: TileMode }) => useTileReveal(6, mode),
				{ initialProps: { mode: "open" as TileMode } },
			);
			act(() => vi.advanceTimersByTime(FRAME_MS * 100));
			expect(result.current).toBe(totalFrames(6));

			rerender({ mode: "closing" });
			// Back to the start on the very first render of the new run, so nothing
			// paints with the finished ramp behind it.
			expect(result.current).toBe(0);
			act(() => vi.advanceTimersByTime(FRAME_MS * 3));
			expect(result.current).toBe(3);
			act(() => vi.advanceTimersByTime(FRAME_MS * 100));
			expect(result.current).toBe(totalFrames(6));
		});

		it("restarts the stagger when the note length changes", () => {
			const { result, rerender } = renderHook(
				({ length }) => useTileReveal(length, "open"),
				{ initialProps: { length: 6 } },
			);
			act(() => vi.advanceTimersByTime(FRAME_MS * 4));
			rerender({ length: 12 });
			act(() => vi.advanceTimersByTime(FRAME_MS * 100));
			expect(result.current).toBe(totalFrames(12));
		});

		it("jumps straight to the end when reduced motion is preferred", () => {
			vi.stubGlobal(
				"matchMedia",
				vi
					.fn()
					.mockReturnValue({ matches: true }) as unknown as typeof matchMedia,
			);
			const { result } = renderHook(() => useTileReveal(6, "open"));
			expect(result.current).toBe(totalFrames(6));
			vi.unstubAllGlobals();
		});
	});
});
