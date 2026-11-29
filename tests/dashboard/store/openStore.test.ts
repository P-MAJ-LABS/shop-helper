import { randomUUID } from 'node:crypto';
import type { RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, disableNetwork, enableNetwork, getDocs, query, where } from 'firebase/firestore';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { openOwnerStore } from '../../../src/dashboard/auth/openStore';
import { loadOwnerStore } from '../../../src/data/owner';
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

  // Offline, the cache answered "no store" and a second, empty store was
  // queued to sync when the connection came back.
  it.each(['a first sign-in', 'an owner who already has a store'])('fails, creating nothing, when opened offline for %s', async (who) => {
    const uid = `owner-${randomUUID()}`;
    const db = ownerDb(env, uid);
    const existing = who === 'a first sign-in' ? null : await openOwnerStore(db, uid, async () => 300);
    const offline = ownerDb(env, uid);
    await disableNetwork(offline);
    const defaultBudget = vi.fn(async () => 300);

    await expect(openOwnerStore(offline, uid, defaultBudget)).rejects.toThrow();
    expect(defaultBudget).not.toHaveBeenCalled();

    await enableNetwork(offline);
    const owned = await getDocs(query(collection(db, 'stores'), where('ownerUid', '==', uid)));
    expect(owned.docs.map((snapshot) => snapshot.id)).toEqual(existing ? [existing.id] : []);
  });

  // The tab already looked once and its cache remembers "no store"; offline,
  // that cached answer led to a second store being queued.
  it('creates nothing when a tab that already found no store goes offline', async () => {
    const uid = `owner-${randomUUID()}`;
    const db = ownerDb(env, uid);
    expect(await loadOwnerStore(db, uid)).toBeNull();
    await disableNetwork(db);
    const defaultBudget = vi.fn(async () => 300);

    const outcome = await Promise.race([
      openOwnerStore(db, uid, defaultBudget).then(() => 'opened', () => 'refused'),
      new Promise((resolve) => setTimeout(() => resolve('stuck creating'), 3000)),
    ]);
    expect(outcome).toBe('refused');
    expect(defaultBudget).not.toHaveBeenCalled();

    await enableNetwork(db);
    const owned = await getDocs(query(collection(db, 'stores'), where('ownerUid', '==', uid)));
    expect(owned.size).toBe(0);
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
