import { randomUUID } from 'node:crypto';
import type { RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { openOwnerStore } from '../../../src/dashboard/auth/openStore';
import { emptyStoreProfile } from '../../../src/shared/storeSchema';
import { ownerDb, seed, startRulesEnvironment, storeDocument } from '../../emulator';

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await startRulesEnvironment();
});

afterAll(async () => {
  await env.cleanup();
});

describe('opening the owner\'s store on sign-in', () => {
  it('creates one store with an empty profile and the default budget on the first sign-in, and finds it after', async () => {
    const uid = `owner-${randomUUID()}`;
    const db = ownerDb(env, uid);
    const defaultBudget = vi.fn(async () => 300);

    const first = await openOwnerStore(db, uid, defaultBudget);
    expect(first).toEqual({ id: first.id, ownerUid: uid, profile: emptyStoreProfile(), monthlyCloudBudget: 300 });

    const second = await openOwnerStore(db, uid, defaultBudget);
    expect(second).toEqual(first);
    expect(defaultBudget).toHaveBeenCalledTimes(1);

    const owned = await getDocs(query(collection(db, 'stores'), where('ownerUid', '==', uid)));
    expect(owned.size).toBe(1);
  });

  it.each([2, 5])('gives %i tabs signing in for the first time at once the same one store', async (tabCount) => {
    const uid = `owner-${randomUUID()}`;
    const tabs = Array.from({ length: tabCount }, () => ownerDb(env, uid));
    const opened = await Promise.all(tabs.map((db) => openOwnerStore(db, uid, async () => 300)));

    expect(new Set(opened.map((store) => store.id)).size).toBe(1);
    const owned = await getDocs(query(collection(tabs[0], 'stores'), where('ownerUid', '==', uid)));
    expect(owned.docs.map((snapshot) => snapshot.id)).toEqual([opened[0].id]);
    // Every later sign-in, from any tab, opens that same store.
    for (const db of tabs) expect((await openOwnerStore(db, uid, async () => 300)).id).toBe(opened[0].id);
  });

  it('opens the oldest of the stores an owner had before one store per owner was enforced, every time', async () => {
    const uid = `owner-${randomUUID()}`;
    const db = ownerDb(env, uid);
    await seed(env, 'stores/b-newer', storeDocument(uid, { createdAt: new Date(2026, 1, 2), updatedAt: new Date(2026, 1, 2) }));
    await seed(env, 'stores/a-older', storeDocument(uid, { createdAt: new Date(2026, 1, 1), updatedAt: new Date(2026, 1, 1) }));
    const defaultBudget = vi.fn(async () => 300);

    expect((await openOwnerStore(db, uid, defaultBudget)).id).toBe('a-older');
    expect((await openOwnerStore(db, uid, defaultBudget)).id).toBe('a-older');
    expect(defaultBudget).not.toHaveBeenCalled();
  });
});
