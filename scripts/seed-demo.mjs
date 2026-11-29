/**
 * Seeds the demo shop into the local emulators: the Sunrise Nutrition store,
 * its owner's account and the 12 sample questions (product.md done-list 14).
 * Re-running it restores exactly that state: the profile and budget are
 * written whole, every other question and every usage month is removed.
 *
 * It only ever talks to an emulator: without the emulator addresses in the
 * environment it refuses to run, so it can never write to a real project.
 * It writes past the rules with the emulators' admin token ("Bearer owner").
 */
import { pathToFileURL } from "node:url";

export const PROJECT_ID = "demo-shop-helper";

/** The demo store's ID, which demo/index.html's snippet carries. Shaped like a Firestore-generated ID. */
export const DEMO_STORE_ID = "EyL3dPjuqQy0fLYD2X92";

export const DEMO_OWNER = { googleId: "sunrise-owner", email: "owner@sunrise.test", displayName: "Sunrise Owner" };

const SHIPPING = "Yes, shipping is free on orders over $50.";
const RETURNS = "Unopened items can be returned within 30 days for a full refund.";

/** The store's fields, as Firestore holds them (src/data/storeDocument.ts StoredProfile), with its budget. */
export const DEMO_STORE = {
	name: "Sunrise Nutrition",
	description: "",
	hours: "Mon–Sat 9am–7pm, Sun 11am–5pm",
	contact: { phone: "(555) 010-0199", email: "hello@sunrisenutrition.test", address: "123 Main St, Springfield" },
	products: {
		name: ["Whey Protein Vanilla", "Creatine Monohydrate", "Berry Blast Pre-Workout", "Daily Multivitamin"],
		price: ["$39.99", "$24.99", "$34.99", "$19.99"],
		description: ["", "", "", ""],
		inStock: [true, true, false, true],
	},
	faqs: {
		question: ["Do you offer free shipping?", "What is your return policy?", "Do you have a loyalty program?"],
		answer: [SHIPPING, RETURNS, "Yes, you earn 1 point per dollar and get $5 off for every 100 points."],
	},
	policies: { shipping: "Shipping is free on orders over $50.", returns: RETURNS, other: "" },
	accentColor: "#2E8B57",
	greeting: "Hi! Ask me anything about Sunrise Nutrition.",
	monthlyCloudBudget: 300,
};

const q = (question, topic, answered, engine, missingProduct = null, products = []) => ({
	question, topic, products, missingProduct, answered, engine,
});

/** The 12 sample questions, newest first. */
export const DEMO_QUESTIONS = [
	q("Do you offer free shipping?", "shipping", true, "device"),
	q("do you offer free shipping", "shipping", true, "device"),
	q("Do you offer FREE shipping??", "shipping", true, "device"),
	q("Do you sell ashwagandha?", "product", false, "device", "ashwagandha"),
	q("Do you sell ashwagandha?", "product", false, "device", "ashwagandha"),
	q("Do you sell ashwagandha?", "product", false, "cloud", "ashwagandha"),
	q("Do you carry magnesium glycinate?", "product", false, "cloud", "magnesium glycinate"),
	q("Do you offer student discounts?", "pricing", false, "device"),
	q("What are your hours?", "hours", true, "device"),
	q("How much is the whey protein?", "pricing", true, "cloud", null, ["Whey Protein Vanilla"]),
	q("What is your return policy?", "returns", true, "basic"),
	q("Is the creatine in stock?", "product", true, "device", null, ["Creatine Monohydrate"]),
];

const HOUR_MS = 60 * 60 * 1000;
const KEEP_MS = 90 * 24 * HOUR_MS;

/** A JavaScript value as a Firestore REST value. Whole numbers are integers, as the rules want the budget. */
export function toValue(value) {
	if (value === null) return { nullValue: null };
	if (value instanceof Date) return { timestampValue: value.toISOString() };
	if (Array.isArray(value)) return { arrayValue: value.length ? { values: value.map(toValue) } : {} };
	if (typeof value === "boolean") return { booleanValue: value };
	if (typeof value === "number") return Number.isInteger(value) ? { integerValue: String(value) } : { doubleValue: value };
	if (typeof value === "string") return { stringValue: value };
	return { mapValue: { fields: toFields(value) } };
}

function toFields(object) {
	return Object.fromEntries(Object.entries(object).map(([key, value]) => [key, toValue(value)]));
}

const ADMIN = { Authorization: "Bearer owner", "Content-Type": "application/json" };

async function call(url, init = {}) {
	const response = await fetch(url, { ...init, headers: ADMIN });
	if (!response.ok) throw new Error(`${init.method ?? "GET"} ${url} answered ${response.status}: ${await response.text()}`);
	return response.json();
}

/** The owner's account, signed in once with the Google provider; the same account (and uid) on every run. */
async function seedOwner(authHost) {
	const idToken = JSON.stringify({ sub: DEMO_OWNER.googleId, email: DEMO_OWNER.email, email_verified: true, name: DEMO_OWNER.displayName });
	const signIn = await call(`http://${authHost}/identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=demo-api-key`, {
		method: "POST",
		body: JSON.stringify({
			requestUri: "http://localhost",
			postBody: `providerId=google.com&id_token=${encodeURIComponent(idToken)}`,
			returnSecureToken: true,
			returnIdpCredential: true,
		}),
	});
	await call(`http://${authHost}/identitytoolkit.googleapis.com/v1/projects/${PROJECT_ID}/accounts:update`, {
		method: "POST",
		body: JSON.stringify({ localId: signIn.localId, displayName: DEMO_OWNER.displayName, email: DEMO_OWNER.email }),
	});
	return signIn.localId;
}

async function deleteAll(documents, collection) {
	// A listing can stop short of the whole collection (a page cap), so list and
	// delete again until a listing comes back empty, whatever the log's size.
	for (;;) {
		const listed = await call(`${documents}/${collection}?pageSize=300`);
		const found = listed.documents ?? [];
		if (found.length === 0) return;
		// One at a time: hundreds of parallel requests exhaust the sockets on Windows (ENOBUFS).
		for (const entry of found) {
			await call(`http://${process.env.FIRESTORE_EMULATOR_HOST}/v1/${entry.name}`, { method: "DELETE" });
		}
	}
}

/** Writes the whole demo state; `now` dates the store and the questions (an hour apart, newest first). */
export async function seedDemo(now = new Date()) {
	const firestoreHost = process.env.FIRESTORE_EMULATOR_HOST;
	const ownerUid = await seedOwner(process.env.FIREBASE_AUTH_EMULATOR_HOST);
	const documents = `http://${firestoreHost}/v1/projects/${PROJECT_ID}/databases/(default)/documents`;
	const store = `${documents}/stores/${DEMO_STORE_ID}`;
	// A PATCH with no field mask replaces the whole document.
	await call(store, {
		method: "PATCH",
		body: JSON.stringify({ fields: toFields({ ownerUid, ...DEMO_STORE, createdAt: now, updatedAt: now }) }),
	});
	// The owner's one store (firestore.rules /owners): the dashboard opens the store this names.
	await call(`${documents}/owners/${ownerUid}`, {
		method: "PATCH",
		body: JSON.stringify({ fields: toFields({ storeId: DEMO_STORE_ID }) }),
	});
	await deleteAll(store, "questions");
	await deleteAll(store, "usage");
	await deleteAll(store, "limits");
	for (const [index, entry] of DEMO_QUESTIONS.entries()) {
		const createdAt = new Date(now.getTime() - (index + 1) * HOUR_MS);
		await call(`${store}/questions`, {
			method: "POST",
			body: JSON.stringify({ fields: toFields({ ...entry, createdAt, expireAt: new Date(createdAt.getTime() + KEEP_MS) }) }),
		});
	}
	return { storeId: DEMO_STORE_ID, ownerUid };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST) {
		console.error("seed-demo: the emulators are not running. Start everything with: npm run dev:all");
		process.exit(1);
	}
	try {
		const { storeId } = await seedDemo();
		console.log(`seed-demo: Sunrise Nutrition (store ${storeId}), ${DEMO_OWNER.email} and ${DEMO_QUESTIONS.length} questions are ready. Demo shop: /demo/`);
	} catch (error) {
		console.error("seed-demo: seeding failed.", error);
		process.exit(1);
	}
}
