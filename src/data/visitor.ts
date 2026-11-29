import { doc, getDoc, runTransaction, serverTimestamp, type Firestore } from 'firebase/firestore/lite';
import { utcMonthId } from '../shared/monthId';
import { questionDocument, type QuestionRecord } from './questionEntry';
import { CLOUD_ANSWERS_PER_WINDOW, nextWindow, QUESTIONS_PER_WINDOW } from './rateWindow';
import { fromStoredStore, type Store, type StoredStore } from './storeDocument';

/**
 * What a visitor's page may do, none of it signed in: read a store, take one
 * unit of its cloud budget, log a question. On the lite Firestore SDK, which
 * keeps the widget small; the owner's side is in owner.ts.
 */

/** The store with this ID, or null when there is none. */
export async function loadStore(db: Firestore, storeId: string): Promise<Store | null> {
  const snapshot = await getDoc(doc(db, 'stores', storeId));
  return snapshot.exists() ? fromStoredStore(snapshot.id, snapshot.data() as StoredStore) : null;
}

/**
 * Takes one cloud answer out of the store's budget for the UTC month `now`
 * falls in, before the cloud is called. True when the unit was taken; false
 * when the rules refused it, which is how "no budget left", "budget is 0",
 * "too many this minute" and "no such store" all arrive. Anything else that
 * goes wrong (no network) is thrown. A unit taken is never given back.
 */
export async function reserveCloudAnswer(db: Firestore, storeId: string, now: Date): Promise<boolean> {
  const usage = doc(db, 'stores', storeId, 'usage', utcMonthId(now));
  try {
    await runTransaction(db, async (transaction) => {
      const snapshot = await transaction.get(usage);
      const before = snapshot.exists() ? snapshot.data() : undefined;
      transaction.set(usage, {
        cloudAnswers: ((before?.cloudAnswers as number | undefined) ?? 0) + 1,
        ...nextWindow(before, CLOUD_ANSWERS_PER_WINDOW, serverTimestamp()),
      });
    });
    return true;
  } catch (error) {
    if (refusedByRules(error)) return false;
    throw error;
  }
}

/** Read from the error's code, not its class: the SDK's refusal is not an instance of the FirestoreError it exports. */
function refusedByRules(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: unknown }).code === 'permission-denied';
}

/**
 * Logs a question asked at `now` under the store, stamped with the server's
 * time. The rules let a store log only so many a minute: each question takes
 * the next number of the store's question count as its ID.
 */
export async function addQuestion(db: Firestore, storeId: string, record: QuestionRecord, now: Date): Promise<void> {
  const limit = doc(db, 'stores', storeId, 'limits', 'questions');
  await runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(limit);
    const before = snapshot.exists() ? snapshot.data() : undefined;
    const total = ((before?.total as number | undefined) ?? 0) + 1;
    transaction.set(limit, { total, ...nextWindow(before, QUESTIONS_PER_WINDOW, serverTimestamp()) });
    transaction.set(doc(db, 'stores', storeId, 'questions', String(total)), {
      ...questionDocument(record, now),
      createdAt: serverTimestamp(),
    });
  });
}
