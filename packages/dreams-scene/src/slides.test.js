import { describe, expect, it } from "vitest";
import { SLIDES, slideOf } from "./slides.js";
import { SUBTITLES } from "./subtitles.js";

describe("slides", () => {
	it("has one subtitle per slide", () => {
		expect(SUBTITLES).toHaveLength(SLIDES.length);
	});

	it("maps every beat and step back to its own slide", () => {
		SLIDES.forEach(({ beat, step }, i) => {
			expect(slideOf(beat, step)).toBe(i);
		});
	});

	it("counts one slide per key press of the talk, plus the opening", () => {
		expect(SLIDES).toHaveLength(18);
	});
});
