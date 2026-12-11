// One slide per key press of the talk: slide 0 is the moon waiting in the dark, and every press
// after it is a slide. A press either enters a new scene (beat) or plays a step inside one
// (the mask comes off and on, the clock spins back then forward, the train runs twice).

/** @type {{ beat: number, step: number }[]} */
export const SLIDES = [
	{ beat: -1, step: 0 }, // 0: before the start
	{ beat: 0, step: 0 }, // 1: the empty night
	{ beat: 1, step: 0 }, // 2: the faceless mist
	{ beat: 2, step: 0 }, // 3: watering the cactus
	{ beat: 3, step: 0 }, // 4: the exam desk
	{ beat: 4, step: 0 }, // 5: the masked stranger
	{ beat: 4, step: 1 }, // 6: the mask comes down
	{ beat: 4, step: 2 }, // 7: the mask goes back on
	{ beat: 4, step: 3 }, // 8: the mask comes down again
	{ beat: 5, step: 0 }, // 9: the rattlesnake
	{ beat: 6, step: 0 }, // 10: the red car
	{ beat: 7, step: 0 }, // 11: the untidy sister
	{ beat: 8, step: 0 }, // 12: the hanging clock
	{ beat: 8, step: 1 }, // 13: the hands spin back
	{ beat: 8, step: 2 }, // 14: the hands spin forward
	{ beat: 9, step: 0 }, // 15: the night train
	{ beat: 9, step: 1 }, // 16: the train, caught
	{ beat: 10, step: 0 }, // 17: rising into the sky
];

/** The slide a press lands on, from the engine's beat and the step within it. */
export function slideOf(beat, step) {
	const i = SLIDES.findIndex((s) => s.beat === beat && s.step === step);
	return i === -1 ? 0 : i;
}
