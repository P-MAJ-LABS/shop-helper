import type { Firestore } from 'firebase/firestore';
import { createStore, loadOwnerStore } from '../../data/owner';
import type { Store } from '../../data/storeDocument';

/**
 * The owner's one store: the one they have, or on their first sign-in a new
 * one with an empty profile and the default monthly budget (asked for only
 * then, since it may wait on Remote Config).
 */
export async function openOwnerStore(
  db: Firestore,
  ownerUid: string,
  defaultBudget: () => Promise<number>,
): Promise<Store> {
  const existing = await loadOwnerStore(db, ownerUid);
  if (existing) return existing;
  return createStore(db, ownerUid, await defaultBudget());
}
