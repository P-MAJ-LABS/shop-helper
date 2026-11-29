/**
 * Build check: a build with the AI twin switched on fails, whatever its mode.
 * The twin stands in for Firebase AI Logic on the dev server and in tests
 * only, and a build is what gets deployed, so it never ships enabled.
 *
 * A build accepts VITE_AI_TWIN unset, empty or "false" and nothing else: the
 * app reads "true" in any letter case as on and refuses to start on any other
 * value (src/firebase/env.ts), so neither may reach a build.
 */

/** @param {unknown} value */
function twinIsOff(value) {
	return value === undefined || value === null || ["", "false"].includes(String(value).trim().toLowerCase());
}

/**
 * @param {{ command: string, mode: string, env: Record<string, unknown> }} build
 */
export function checkBuildEnv({ command, mode, env }) {
	if (command === "build" && !twinIsOff(env.VITE_AI_TWIN)) {
		throw new Error(
			`VITE_AI_TWIN is "${env.VITE_AI_TWIN}" in a build (mode "${mode}"). The AI twin is for development and tests only ` +
				"and never ships: unset VITE_AI_TWIN or set it to false (check the shell and the .env files), then build again.",
		);
	}
}

/** The check as a Vite plugin, used by every build config. @returns {import("vite").Plugin} */
export function buildEnvCheck() {
	return {
		name: "shop-helper-build-env-check",
		configResolved(config) {
			checkBuildEnv({ command: config.command, mode: config.mode, env: config.env });
		},
	};
}
