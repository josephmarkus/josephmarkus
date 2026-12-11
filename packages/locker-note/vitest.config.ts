import { defineConfig } from "vitest/config";

export default defineConfig({
	test: {
		name: "locker-note",
		environment: "jsdom",
		setupFiles: ["./vitest.setup.ts"],
	},
});
