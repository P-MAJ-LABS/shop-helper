/**
 * The emulator addresses a dev server, test run or build fixes into the code,
 * as a Vite `define`. `firebase emulators:exec` exports the addresses to the
 * command it runs (scripts/with-emulators.mjs picks the ports); outside it the
 * emulators' own default ports are used. The code only reads them when
 * VITE_USE_EMULATORS=true.
 *
 * @param {Record<string, string | undefined>} [processEnv]
 * @returns {Record<string, string>}
 */
export function emulatorHostsDefine(processEnv = process.env) {
	return {
		__EMULATOR_HOSTS__: JSON.stringify({
			auth: processEnv.FIREBASE_AUTH_EMULATOR_HOST || "127.0.0.1:9099",
			firestore: processEnv.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8080",
		}),
	};
}
