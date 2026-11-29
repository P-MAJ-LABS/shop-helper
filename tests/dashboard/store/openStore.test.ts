import { randomUUID } from 'node:crypto';
import type { RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { openOwnerStore } from '../../../src/dashboard/auth/openStore';
import { emptyStoreProfile } from '../../../src/shared/storeSchema';
import { ownerDb, startRulesEnvironment } from '../../emulator';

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
});
