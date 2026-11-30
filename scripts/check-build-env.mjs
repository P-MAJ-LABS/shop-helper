/**
 * Build check: a build with the AI twin switched on fails, whatever its mode.
 * The twin stands in for Firebase AI Logic on the dev server and in tests
 * only, and a build is what gets deployed, so it never ships enabled.
 *
 * A build that is not for the emulators also fails when a setting the app
 * cannot start without is missing (the list src/firebase/env.ts checks at
 * start-up), so a broken deploy is caught at build time, not by visitors.
 * A production build may not be an emulator build at all: it would point
 * every shop's widget at 127.0.0.1.
 *
 * A build accepts VITE_AI_TWIN unset, empty or "false" and nothing else: the
 * app reads "true" in any letter case as on and refuses to start on any other
 * value (src/firebase/env.ts), so neither may reach a build.
 */

/** What a build that talks to a real project cannot start without (src/firebase/env.ts). */
export const REQUIRED_OUTSIDE_EMULATORS = [
	"VITE_FIREBASE_API_KEY",
	"VITE_FIREBASE_AUTH_DOMAIN",
	"VITE_FIREBASE_PROJECT_ID",
	"VITE_FIREBASE_APP_ID",
	"VITE_RECAPTCHA_ENTERPRISE_SITE_KEY",
	"VITE_APP_CHECK_MODE",
];

/** @param {unknown} value */
function blank(value) {
	return value === undefined || value === null || String(value).trim() === "";
}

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
	const emulators = String(env.VITE_USE_EMULATORS ?? "").trim().toLowerCase() === "true";
	if (command === "build" && emulators && mode === "production") {
		throw new Error(
			'VITE_USE_EMULATORS is "true" in a production build, which would point every widget at 127.0.0.1. ' +
				"Set it to false in .env.production, or build for the emulators with --mode development.",
		);
	}
	if (command !== "build" || emulators) return;
	const missing = REQUIRED_OUTSIDE_EMULATORS.filter((name) => blank(env[name]));
	if (missing.length > 0) {
		throw new Error(
			`This build (mode "${mode}") is missing settings the app cannot start without: ${missing.join(", ")}. ` +
				"Add them to .env.production (see .env.example), or set VITE_USE_EMULATORS=true for a local build.",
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
