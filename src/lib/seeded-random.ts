/** mulberry32: a tiny deterministic PRNG, so the build-time star field is the same on every build. */
export function seededRandom(seed: number): () => number {
	let a = seed >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

/** A number in [min, max], rounded to `digits` decimals. */
export function between(
	rand: () => number,
	min: number,
	max: number,
	digits = 2,
): number {
	const f = 10 ** digits;
	return Math.round((min + rand() * (max - min)) * f) / f;
}
