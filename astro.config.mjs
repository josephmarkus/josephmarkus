// @ts-check
import react from "@astrojs/react";
import { defineConfig } from "astro/config";

export default defineConfig({
	site: "https://www.josephmarkus.co.uk",
	output: "static",
	integrations: [react()],
	// The dev toolbar sits over the page's footer in `npm run dev`; it isn't wanted here.
	devToolbar: { enabled: false },
});
