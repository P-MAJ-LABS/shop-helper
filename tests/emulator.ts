import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { deleteApp, initializeApp, type FirebaseApp } from 'firebase/app';
import { doc, runTransaction, serverTimestamp, setDoc, setLogLevel, type Firestore } from 'firebase/firestore';
import { CLOUD_ANSWERS_PER_WINDOW, nextWindow, QUESTIONS_PER_WINDOW } from '../src/data/rateWindow';
import { connectFirestoreEmulator, getFirestore, type Firestore as LiteFirestore } from 'firebase/firestore/lite';
import { questionDocument, type QuestionRecord, type StoredQuestion } from '../src/data/questionEntry';
import { toStoredProfile } from '../src/data/storeDocument';
import { demoStoreProfile } from '../src/shared/fixtures';

/**
 * What the tests that talk to the Firestore emulator share. `npm test` starts
 * the emulator (scripts/with-emulators.mjs). Every file uses the one
 * emulator and nothing clears it between them, so each test makes its own
 * store under a fresh ID.
 */

const PROJECT_ID = 'demo-shop-helper';

/** The emulator with the project's real rules loaded. Call `cleanup()` on it when the file is done. */
export async function startRulesEnvironment(): Promise<RulesTestEnvironment> {
  // A refused write is what half of these tests ask for; the SDK would log each one.
  setLogLevel('silent');
  // Loaded here, not left to the emulator's own start-up: rules that do not compile then fail the file with the compiler's message.
  return initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8') },
  });
}

/** Firestore as a signed-in owner sees it. */
export function ownerDb(env: RulesTestEnvironment, uid: string): Firestore {
  return env.authenticatedContext(uid).firestore() as unknown as Firestore;
}

/** Firestore as someone who is not signed in sees it. */
export function visitorDb(env: RulesTestEnvironment): Firestore {
  return env.unauthenticatedContext().firestore() as unknown as Firestore;
}

export interface LiteVisitor {
  db: LiteFirestore;
  app: FirebaseApp;
  close(): Promise<void>;
}

/** The lite Firestore SDK the widget runs, not signed in, on the emulator. */
export function startLiteVisitor(): LiteVisitor {
  const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST ?? '').split(':');
  const app = initializeApp({ projectId: PROJECT_ID }, `visitor-${randomUUID()}`);
  const db = getFirestore(app);
  connectFirestoreEmulator(db, host, Number(port));
  return { db, app, close: () => deleteApp(app) };
}

/** A store document the rules accept from `ownerUid`: the demo shop, changed by `changes`. */
export function storeDocument(ownerUid: string, changes: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    ownerUid,
    ...toStoredProfile(demoStoreProfile()),
    monthlyCloudBudget: 300,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...changes,
  };
}

/** Puts a store in the database past the rules, and gives its ID. */
export async function seedStore(env: RulesTestEnvironment, ownerUid: string, changes: Record<string, unknown> = {}): Promise<string> {
  const storeId = randomUUID();
  await seed(env, `stores/${storeId}`, storeDocument(ownerUid, changes));
  return storeId;
}

/** Puts a document in the database past the rules. */
export async function seed(env: RulesTestEnvironment, path: string, data: Record<string, unknown>): Promise<void> {
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore() as unknown as Firestore, path), data);
  });
}

export const QUESTION: QuestionRecord = {
  question: 'Do you sell ashwagandha?',
  tags: { topic: 'product', products: ['Whey Protein Vanilla'], missingProduct: 'ashwagandha' },
  answered: false,
  engine: 'device',
};

/** A question log entry the rules accept, asked now: built the way the app builds it, then changed by `changes`. */
export function questionEntry(changes: Record<string, unknown> = {}): Record<string, unknown> {
  const entry: StoredQuestion<Date> = questionDocument(QUESTION, new Date());
  return { ...entry, createdAt: serverTimestamp(), ...changes };
}

/**
 * Writes `entry` to the store's log the way the widget does: in one
 * transaction with the next step of the store's question limit, under the ID
 * that step gives. `window` replaces the window fields the step would write.
 */
export async function logQuestion(
  db: Firestore,
  storeId: string,
  entry: Record<string, unknown>,
  window?: Record<string, unknown>,
): Promise<string> {
  const limit = doc(db, 'stores', storeId, 'limits', 'questions');
  return runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(limit);
    const before = snapshot.exists() ? snapshot.data() : undefined;
    const total = ((before?.total as number | undefined) ?? 0) + 1;
    transaction.set(limit, { total, ...(window ?? nextWindow(before, QUESTIONS_PER_WINDOW, serverTimestamp())) });
    transaction.set(doc(db, 'stores', storeId, 'questions', String(total)), entry);
    return String(total);
  });
}

/** Takes the next cloud answer of the month the way the widget does, with `changes` over what it would write. */
export async function countCloudAnswer(db: Firestore, storeId: string, month: string, changes: Record<string, unknown> = {}): Promise<void> {
  const usage = doc(db, 'stores', storeId, 'usage', month);
  await runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(usage);
    const before = snapshot.exists() ? snapshot.data() : undefined;
    transaction.set(usage, {
      cloudAnswers: ((before?.cloudAnswers as number | undefined) ?? 0) + 1,
      ...nextWindow(before, CLOUD_ANSWERS_PER_WINDOW, serverTimestamp()),
      ...changes,
    });
  });
}
