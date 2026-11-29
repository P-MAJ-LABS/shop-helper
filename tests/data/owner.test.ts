import { randomUUID } from 'node:crypto';
import type { RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, getDocs, type Firestore } from 'firebase/firestore';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createStore,
  deleteAllQuestions,
  listQuestions,
  loadCloudAnswersUsed,
  loadOwnerStore,
  saveMonthlyBudget,
  saveStoreProfile,
} from '../../src/data/owner';
import { addQuestion, loadStore, reserveCloudAnswer } from '../../src/data/visitor';
import { demoStoreProfile } from '../../src/shared/fixtures';
import { emptyStoreProfile } from '../../src/shared/storeSchema';
import { ownerDb, QUESTION, questionEntry, seed, seedStore, startLiteVisitor, startRulesEnvironment, type LiteVisitor } from '../emulator';

let env: RulesTestEnvironment;
let visitor: LiteVisitor;

beforeAll(async () => {
  env = await startRulesEnvironment();
  visitor = startLiteVisitor();
});

afterAll(async () => {
  await visitor.close();
  await env.cleanup();
});

const DAY_MS = 24 * 60 * 60 * 1000;
const now = new Date();

/** A fresh owner, signed in. */
function newOwner(): { uid: string; db: Firestore } {
  const uid = `owner-${randomUUID()}`;
  return { uid, db: ownerDb(env, uid) };
}

/** Puts a question asked `daysAgo` days ago in a store's log, past the rules. */
async function seedQuestion(storeId: string, question: string, daysAgo: number): Promise<void> {
  const createdAt = new Date(now.getTime() - daysAgo * DAY_MS);
  const expireAt = new Date(createdAt.getTime() + 90 * DAY_MS);
  await seed(env, `stores/${storeId}/questions/${randomUUID()}`, questionEntry({ question, createdAt, expireAt }));
}

describe('the owner\'s store', () => {
  it('is not there before the first sign-in', async () => {
    const { uid, db } = newOwner();
    expect(await loadOwnerStore(db, uid)).toBeNull();
  });

  it('is created with an empty profile and the given budget, under a generated ID', async () => {
    const { uid, db } = newOwner();
    const created = await createStore(db, uid, 300);
    expect(created).toEqual({ id: created.id, ownerUid: uid, profile: emptyStoreProfile(), monthlyCloudBudget: 300 });
    expect(created.id).not.toBe(uid);
    expect(await loadOwnerStore(db, uid)).toEqual(created);
    // And a visitor's page reads the same store by its ID.
    expect(await loadStore(visitor.db, created.id)).toEqual(created);
  });

  it('cannot be created for someone else', async () => {
    const { db } = newOwner();
    await expect(createStore(db, 'someone-else', 300)).rejects.toMatchObject({ code: 'permission-denied' });
  });

  it('is found by its owner only', async () => {
    const first = newOwner();
    const second = newOwner();
    const created = await createStore(first.db, first.uid, 300);
    expect(await loadOwnerStore(second.db, second.uid)).toBeNull();
    expect((await loadOwnerStore(first.db, first.uid))?.id).toBe(created.id);
  });
});

describe('saving', () => {
  it('saves a profile, which reads back the same', async () => {
    const { uid, db } = newOwner();
    const { id } = await createStore(db, uid, 300);
    await saveStoreProfile(db, id, demoStoreProfile());
    expect((await loadOwnerStore(db, uid))?.profile).toEqual(demoStoreProfile());
    expect((await loadStore(visitor.db, id))?.profile).toEqual(demoStoreProfile());
  });

  it('keeps the budget when the profile is saved, and the profile when the budget is', async () => {
    const { uid, db } = newOwner();
    const { id } = await createStore(db, uid, 300);
    await saveMonthlyBudget(db, id, 25);
    await saveStoreProfile(db, id, demoStoreProfile());
    await saveMonthlyBudget(db, id, 0);
    expect(await loadOwnerStore(db, uid)).toEqual({ id, ownerUid: uid, profile: demoStoreProfile(), monthlyCloudBudget: 0 });
  });

  it('is refused for a profile validation would not pass', async () => {
    const { uid, db } = newOwner();
    const { id } = await createStore(db, uid, 300);
    const profile = demoStoreProfile();
    profile.name = '';
    await expect(saveStoreProfile(db, id, profile)).rejects.toMatchObject({ code: 'permission-denied' });
    expect((await loadOwnerStore(db, uid))?.profile).toEqual(emptyStoreProfile());
  });

  it('is refused on a store that is someone else\'s', async () => {
    const storeId = await seedStore(env, 'owner-1');
    const { db } = newOwner();
    await expect(saveStoreProfile(db, storeId, demoStoreProfile())).rejects.toMatchObject({ code: 'permission-denied' });
    await expect(saveMonthlyBudget(db, storeId, 0)).rejects.toMatchObject({ code: 'permission-denied' });
  });

  it('drops the one character a product or FAQ text cannot hold', async () => {
    const { uid, db } = newOwner();
    const { id } = await createStore(db, uid, 300);
    const profile = demoStoreProfile();
    profile.products[0].name = 'Whey\u0001 Protein';
    profile.faqs[0].answer = '\u0001Yes.';
    await saveStoreProfile(db, id, profile);
    const saved = (await loadOwnerStore(db, uid))?.profile;
    expect(saved?.products[0].name).toBe('Whey Protein');
    expect(saved?.faqs[0].answer).toBe('Yes.');
  });
});

describe('loadCloudAnswersUsed', () => {
  it('is 0 before any cloud answer, then counts each one reserved', async () => {
    const { uid, db } = newOwner();
    const { id } = await createStore(db, uid, 300);
    expect(await loadCloudAnswersUsed(db, id, now)).toBe(0);
    await reserveCloudAnswer(visitor.db, id, now);
    await reserveCloudAnswer(visitor.db, id, now);
    expect(await loadCloudAnswersUsed(db, id, now)).toBe(2);
  });

  it('follows a new budget: nothing more is reserved once the owner sets it to 0', async () => {
    const { uid, db } = newOwner();
    const { id } = await createStore(db, uid, 300);
    expect(await reserveCloudAnswer(visitor.db, id, now)).toBe(true);
    await saveMonthlyBudget(db, id, 0);
    expect(await reserveCloudAnswer(visitor.db, id, now)).toBe(false);
    expect(await loadCloudAnswersUsed(db, id, now)).toBe(1);
  });
});

describe('listQuestions', () => {
  it('gives the last 90 days, newest first', async () => {
    const { uid, db } = newOwner();
    const { id } = await createStore(db, uid, 300);
    // The log takes only products from the store's own catalog.
    await saveStoreProfile(db, id, demoStoreProfile());
    await seedQuestion(id, 'Asked 89 days ago?', 89);
    await seedQuestion(id, 'Asked 91 days ago?', 91);
    await seedQuestion(id, 'Asked 200 days ago?', 200);
    await seedQuestion(id, 'Asked yesterday?', 1);
    await addQuestion(visitor.db, id, QUESTION, now);

    const listed = await listQuestions(db, id, new Date(Date.now() + 60_000));
    expect(listed.map((entry) => entry.question)).toEqual(['Do you sell ashwagandha?', 'Asked yesterday?', 'Asked 89 days ago?']);
    const { createdAt, ...newest } = listed[0];
    expect(newest).toEqual({ id: listed[0].id, ...QUESTION });
    expect(Math.abs(createdAt.getTime() - Date.now())).toBeLessThan(60_000);
  });

  it('is empty for a store nobody has asked', async () => {
    const { uid, db } = newOwner();
    const { id } = await createStore(db, uid, 300);
    expect(await listQuestions(db, id, now)).toEqual([]);
  });

  it('is refused on a store that is someone else\'s', async () => {
    const storeId = await seedStore(env, 'owner-1');
    await expect(listQuestions(newOwner().db, storeId, now)).rejects.toMatchObject({ code: 'permission-denied' });
  });
});

describe('deleteAllQuestions', () => {
  it('removes every question, old ones included, and leaves other stores alone', async () => {
    const { uid, db } = newOwner();
    const { id } = await createStore(db, uid, 300);
    const other = newOwner();
    const otherStore = await createStore(other.db, other.uid, 300);
    // More than fits in one batch.
    await Promise.all(Array.from({ length: 45 }, (_, index) => seedQuestion(id, `Question ${index}?`, index * 3)));
    await seedQuestion(otherStore.id, 'Still here?', 1);

    await deleteAllQuestions(db, id);

    expect(await listQuestions(db, id, now)).toEqual([]);
    expect((await getDocs(collection(db, 'stores', id, 'questions'))).size).toBe(0);
    expect(await listQuestions(other.db, otherStore.id, now)).toHaveLength(1);
  });

  it('does nothing on an empty log', async () => {
    const { uid, db } = newOwner();
    const { id } = await createStore(db, uid, 300);
    await expect(deleteAllQuestions(db, id)).resolves.toBeUndefined();
  });

  it('is refused on a store that is someone else\'s, and removes nothing', async () => {
    const owner = newOwner();
    const { id } = await createStore(owner.db, owner.uid, 300);
    await seedQuestion(id, 'Still here?', 1);
    await expect(deleteAllQuestions(newOwner().db, id)).rejects.toMatchObject({ code: 'permission-denied' });
    expect(await listQuestions(owner.db, id, now)).toHaveLength(1);
  });
});
