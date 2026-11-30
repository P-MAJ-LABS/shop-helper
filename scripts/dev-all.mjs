/**
 * The local run. `npm run dev:all` starts this with the Auth and Firestore
 * emulators up (scripts/with-emulators.mjs): seed the demo data, then serve the
 * dashboard (/) and the demo shop (/demo/) in emulator mode with the AI twin.
 */
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import { DEMO_STORE_ID } from "./seed-demo.mjs";

if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST) {
	console.error("dev-all: the emulators are not running. Start everything with: npm run dev:all");
	process.exit(1);
}

const seed = spawnSync(process.execPath, [fileURLToPath(new URL("./seed-demo.mjs", import.meta.url))], { stdio: "inherit" });
if (seed.status !== 0) {
	console.error("dev-all: the seed failed, so the dev server was not started.");
	process.exit(seed.status ?? 1);
}

process.env.VITE_USE_EMULATORS = "true";
process.env.VITE_AI_TWIN = "true";
// The demo shop's snippet points at the store the seed just wrote.
process.env.VITE_DEMO_STORE_ID = DEMO_STORE_ID;

const server = await createServer();
await server.listen();
server.printUrls();
