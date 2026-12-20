import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";

/** One file per timeline card in src/content/timeline/. Sorted newest first by `date`. */
const timeline = defineCollection({
	loader: glob({ pattern: "*.md", base: "./src/content/timeline" }),
	schema: ({ image }) =>
		z.object({
			date: z.coerce.date(),
			/** How precisely to print the date: "month" → "Nov 2026", "day" → "20 Nov 2026". */
			datePrecision: z.enum(["month", "day"]).default("month"),
			title: z.string(),
			/** Tweet-length: a longer blurb fails the build. */
			blurb: z.string().max(280),
			visual: z.discriminatedUnion("kind", [
				z.object({
					kind: z.literal("image"),
					src: image(),
					alt: z.string(),
					/** "logo": centred on a tinted panel; "document": a certificate shown as paper. */
					treatment: z.enum(["logo", "document"]),
					/** Panel colour behind a logo. */
					background: z.string().optional(),
				}),
				z.object({
					/** A logo drawn as markup (icon and set type), to match the project's own header. */
					kind: z.literal("lockup"),
					lockup: z.enum(["essential-nose"]),
					background: z.string().optional(),
				}),
				z.object({
					/** A static drawing in markup, no JavaScript. */
					kind: z.literal("figure"),
					figure: z.enum(["sad-cities"]),
				}),
				z.object({
					kind: z.literal("demo"),
					demo: z.enum(["locker-note", "dreams"]),
				}),
			]),
			links: z
				.array(z.object({ label: z.string(), href: z.string() }))
				.max(2)
				.default([]),
		}),
});

export const collections = { timeline };
