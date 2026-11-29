/**
 * Runs a command with the Auth and Firestore emulators up:
 *
 *   node scripts/with-emulators.mjs <command...>
 *
 * The Firebase CLI gives these two emulators fixed ports, so a second run on
 * the same machine (tests beside a dev server, or two checkouts) would fail
 * with "port taken". This picks free ports for each run, hands them to the CLI
 * in a per-run copy of firebase.json, and the CLI exports the addresses to the
 * command (FIRESTORE_EMULATOR_HOST, FIREBASE_AUTH_EMULATOR_HOST).
 */
import { spawn } from "node:child_process";
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { fileURLToPath } from "node:url";

const HOST = "127.0.0.1";
const root = fileURLToPath(new URL("..", import.meta.url));
const command = process.argv.slice(2).join(" ");
if (!command) {
	console.error("Usage: node scripts/with-emulators.mjs <command...>");
	process.exit(1);
}

/** Free ports, all held open until every one is found so no two are the same. */
async function freePorts(count) {
	const servers = [];
	for (let i = 0; i < count; i++) {
		const server = createServer();
		await new Promise((resolve, reject) => server.once("error", reject).listen(0, HOST, resolve));
		servers.push(server);
	}
	const ports = servers.map((server) => server.address().port);
	await Promise.all(servers.map((server) => new Promise((resolve) => server.close(resolve))));
	return ports;
}

const [auth, firestore, firestoreWebsocket] = await freePorts(3);
const config = JSON.parse(readFileSync(`${root}firebase.json`, "utf8"));
config.emulators = {
	...config.emulators,
	auth: { host: HOST, port: auth },
	firestore: { host: HOST, port: firestore, websocketPort: firestoreWebsocket },
};
// The CLI only reads a config file that sits beside firebase.json.
const configName = `.firebase-emulators.${process.pid}.json`;
writeFileSync(root + configName, JSON.stringify(config, null, 2));

const firebaseCli = `${root}node_modules/firebase-tools/lib/bin/firebase.js`;
const child = spawn(
	process.execPath,
	[firebaseCli, "emulators:exec", "--config", configName, "--only", "auth,firestore", command],
	{ cwd: root, stdio: "inherit" },
);
// Ctrl+C reaches the CLI directly from the terminal; it stops the emulators and exits, and this follows.
process.on("SIGINT", () => {});
process.on("SIGTERM", () => child.kill("SIGTERM"));
child.on("exit", (code) => {
	rmSync(root + configName, { force: true });
	process.exit(code ?? 1);
});
