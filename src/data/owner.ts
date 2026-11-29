import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getDocsFromServer,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type Firestore,
  type Timestamp,
} from 'firebase/firestore';
import { utcMonthId } from '../shared/monthId';
import { emptyStoreProfile } from '../shared/storeSchema';
import type { StoreProfile } from '../shared/types';
import { fromStoredQuestion, oldestKeptQuestionTime, type LoggedQuestion, type StoredQuestion } from './questionEntry';
import { fromStoredStore, toStoredProfile, type Store, type StoredStore } from './storeDocument';

/**
 * What a signed-in owner may do with their own store, on the full Firestore
 * SDK the dashboard runs. The visitor's side is in visitor.ts.
 */

/**
 * A batched write may look up 20 documents in the rules, and each delete
 * looks up the store to check its owner, so 20 deletes go in one batch.
 */
const DELETES_PER_BATCH = 20;

/**
 * The owner's store, or null before their first sign-in has created one. It
 * is the one `owners/{uid}` names, which the rules let be written only once.
 * Read from the server only: offline, the cache answers "no store", and that
 * null would queue a second, empty store to sync later. Offline it throws.
 */
export async function loadOwnerStore(db: Firestore, ownerUid: string): Promise<Store | null> {
  const record = await getDocFromServer(doc(db, 'owners', ownerUid));
  if (!record.exists()) return claimEarlierStore(db, ownerUid);
  const snapshot = await getDocFromServer(doc(db, 'stores', record.data().storeId as string));
  return snapshot.exists() ? fromStoredStore(snapshot.id, snapshot.data() as StoredStore) : null;
}

/**
 * A store created before `owners/{uid}` existed has no record naming it.
 * The owner's oldest store becomes theirs for good (the one they have been
 * editing longest), so they open the same store on every sign-in after.
 */
async function claimEarlierStore(db: Firestore, ownerUid: string): Promise<Store | null> {
  const { docs } = await getDocsFromServer(query(collection(db, 'stores'), where('ownerUid', '==', ownerUid)));
  if (docs.length === 0) return null;
  const createdMs = (data: DocumentData) => (data.createdAt as Timestamp | null)?.toMillis() ?? 0;
  const [oldest] = [...docs].sort((a, b) => createdMs(a.data()) - createdMs(b.data()) || a.id.localeCompare(b.id));
  await setDoc(doc(db, 'owners', ownerUid), { storeId: oldest.id });
  return fromStoredStore(oldest.id, oldest.data() as StoredStore);
}

/**
 * Creates the owner's store with an empty profile, under a generated ID, in
 * one batch with `owners/{uid}` naming it. The rules refuse it when the owner
 * already has a store, so of two sign-ins at once (two tabs) only one creates.
 */
export async function createStore(db: Firestore, ownerUid: string, monthlyCloudBudget: number): Promise<Store> {
  const profile = emptyStoreProfile();
  const store = doc(collection(db, 'stores'));
  const batch = writeBatch(db);
  batch.set(store, {
    ownerUid,
    ...toStoredProfile(profile),
    monthlyCloudBudget,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'owners', ownerUid), { storeId: store.id });
  await batch.commit();
  return { id: store.id, ownerUid, profile, monthlyCloudBudget };
}

/** Saves the profile. The rules refuse one that `validateStoreProfile` finds a problem with. */
export async function saveStoreProfile(db: Firestore, storeId: string, profile: StoreProfile): Promise<void> {
  await updateDoc(doc(db, 'stores', storeId), { ...toStoredProfile(profile), updatedAt: serverTimestamp() });
}

/** Saves the monthly cloud budget: a whole number from 0 to 100000. */
export async function saveMonthlyBudget(db: Firestore, storeId: string, monthlyCloudBudget: number): Promise<void> {
  await updateDoc(doc(db, 'stores', storeId), { monthlyCloudBudget, updatedAt: serverTimestamp() });
}

/** How many cloud answers the store has used in the UTC month `now` falls in. */
export async function loadCloudAnswersUsed(db: Firestore, storeId: string, now: Date): Promise<number> {
  const snapshot = await getDoc(doc(db, 'stores', storeId, 'usage', utcMonthId(now)));
  return snapshot.exists() ? (snapshot.data().cloudAnswers as number) : 0;
}

/** The store's questions of the last 90 days, newest first. */
export async function listQuestions(db: Firestore, storeId: string, now: Date): Promise<LoggedQuestion[]> {
  const found = await getDocs(
    query(
      collection(db, 'stores', storeId, 'questions'),
      where('createdAt', '>=', oldestKeptQuestionTime(now)),
      orderBy('createdAt', 'desc'),
    ),
  );
  return found.docs.map((snapshot) => fromStoredQuestion(snapshot.id, snapshot.data() as StoredQuestion<{ toDate(): Date }>));
}

/** Removes every question logged for the store, however old. The caller has confirmed. */
export async function deleteAllQuestions(db: Firestore, storeId: string): Promise<void> {
  const { docs } = await getDocs(collection(db, 'stores', storeId, 'questions'));
  const commits: Promise<void>[] = [];
  for (let start = 0; start < docs.length; start += DELETES_PER_BATCH) {
    const batch = writeBatch(db);
    for (const snapshot of docs.slice(start, start + DELETES_PER_BATCH)) batch.delete(snapshot.ref);
    commits.push(batch.commit());
  }
  await Promise.all(commits);
}
