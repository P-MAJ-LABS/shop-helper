/**
 * Seeds the demo shop into the local emulators. It only ever talks to an
 * emulator: without the emulator addresses in the environment it refuses to
 * run, so it can never write to a real project.
 */
if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST) {
	console.error("seed-demo: the emulators are not running. Start everything with: npm run dev:all");
	process.exit(1);
}

console.log("seed-demo: no demo data to seed yet.");
