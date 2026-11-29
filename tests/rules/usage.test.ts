import { randomUUID } from 'node:crypto';
import { assertFails, assertSucceeds, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc, updateDoc, type Firestore } from 'firebase/firestore';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { utcMonthId } from '../../src/shared/monthId';
import { countCloudAnswer, ownerDb, seed, seedStore, startRulesEnvironment, visitorDb } from '../emulator';

let env: RulesTestEnvironment;
let owner: Firestore;
let stranger: Firestore;
let visitor: Firestore;

beforeAll(async () => {
  env = await startRulesEnvironment();
  owner = ownerDb(env, 'owner-1');
  stranger = ownerDb(env, 'owner-2');
  visitor = visitorDb(env);
});

afterAll(() => env.cleanup());

const now = new Date();
const thisMonth = utcMonthId(now);
const lastMonth = utcMonthId(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 15)));
const nextMonth = utcMonthId(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 15)));

const usage = (db: Firestore, storeId: string, month = thisMonth) => doc(db, 'stores', storeId, 'usage', month);

/** A window that opened over a minute ago, so the next answer may open a new one. */
const oldWindow = () => ({ windowStart: new Date(Date.now() - 61_000), windowCount: 10 });
/** The fields a first answer, or the first of a new window, writes. */
const opening = (cloudAnswers: number) => ({ cloudAnswers, windowStart: serverTimestamp(), windowCount: 1 });

/** A store with this budget and, when given, this many cloud answers already used this month in a window long over. */
async function storeWith(budget: number, used?: number): Promise<string> {
  const storeId = await seedStore(env, 'owner-1', { monthlyCloudBudget: budget });
  if (used !== undefined) await seed(env, `stores/${storeId}/usage/${thisMonth}`, { cloudAnswers: used, ...oldWindow() });
  return storeId;
}

async function used(storeId: string): Promise<number> {
  const snapshot = await getDoc(usage(visitor, storeId));
  return snapshot.exists() ? snapshot.data().cloudAnswers : 0;
}

describe('reading usage', () => {
  it('is open to anyone', async () => {
    const storeId = await storeWith(300, 7);
    const read = await assertSucceeds(getDoc(usage(visitor, storeId)));
    expect(read.data()?.cloudAnswers).toBe(7);
  });

  it('is open before anything was used', async () => {
    const storeId = await storeWith(300);
    const read = await assertSucceeds(getDoc(usage(visitor, storeId)));
    expect(read.exists()).toBe(false);
  });
});

describe('the first cloud answer of a month', () => {
  it('creates the count at 1', async () => {
    const storeId = await storeWith(300);
    await assertSucceeds(setDoc(usage(visitor, storeId), opening(1)));
  });

  it.each([0, 2, 300, -1, 1.5, '1', null])('cannot create the count at %j', async (count) => {
    const storeId = await storeWith(300);
    await assertFails(setDoc(usage(visitor, storeId), opening(count as number)));
  });

  it('cannot carry another field, or leave one out', async () => {
    const storeId = await storeWith(300);
    await assertFails(setDoc(usage(visitor, storeId), { ...opening(1), visitor: 'abc' }));
    await assertFails(setDoc(usage(visitor, storeId), { cloudAnswers: 1 }));
    await assertFails(setDoc(usage(visitor, storeId), {}));
  });

  it.each([
    ['a window started in the past', { windowStart: new Date(Date.now() - 120_000), windowCount: 1 }],
    ['a window started in the future', { windowStart: new Date(Date.now() + 120_000), windowCount: 1 }],
    ['a window count of 0', { windowStart: serverTimestamp(), windowCount: 0 }],
    ['a window count of 2', { windowStart: serverTimestamp(), windowCount: 2 }],
  ])('cannot open with %s', async (_label, window) => {
    const storeId = await storeWith(300);
    await assertFails(setDoc(usage(visitor, storeId), { cloudAnswers: 1, ...window }));
  });

  it('is refused when the budget is 0', async () => {
    const storeId = await storeWith(0);
    await assertFails(setDoc(usage(visitor, storeId), opening(1)));
  });

  it('is allowed when the budget is 1', async () => {
    const storeId = await storeWith(1);
    await assertSucceeds(setDoc(usage(visitor, storeId), opening(1)));
  });

  it('is refused for a store that does not exist', async () => {
    await assertFails(setDoc(usage(visitor, randomUUID()), opening(1)));
  });

  it.each([
    ['last month', lastMonth],
    ['next month', nextMonth],
    ['a name that is not a month', 'total'],
    ['this month without its leading zero or year', String(now.getUTCMonth() + 1)],
  ])('is refused for %s', async (_label, month) => {
    const storeId = await storeWith(300);
    await assertFails(setDoc(usage(visitor, storeId, month), opening(1)));
  });
});

describe('every later cloud answer', () => {
  it('raises the count by exactly 1', async () => {
    const storeId = await storeWith(300, 7);
    await assertSucceeds(countCloudAnswer(visitor, storeId, thisMonth));
    await assertSucceeds(countCloudAnswer(visitor, storeId, thisMonth));
    expect(await used(storeId)).toBe(9);
  });

  it.each([9, 7, 6, 0, 1, 300, 7.5, '8', null])('cannot take the count from 7 to %j', async (count) => {
    const storeId = await storeWith(300, 7);
    await assertFails(countCloudAnswer(visitor, storeId, thisMonth, { cloudAnswers: count }));
  });

  it('cannot add another field', async () => {
    const storeId = await storeWith(300, 7);
    await assertFails(countCloudAnswer(visitor, storeId, thisMonth, { visitor: 'abc' }));
  });

  it('reaches the budget and goes no further', async () => {
    const storeId = await storeWith(3, 1);
    await assertSucceeds(countCloudAnswer(visitor, storeId, thisMonth));
    await assertSucceeds(countCloudAnswer(visitor, storeId, thisMonth));
    await assertFails(countCloudAnswer(visitor, storeId, thisMonth));
    expect(await used(storeId)).toBe(3);
  });

  it('is refused once the owner lowered the budget under what was used', async () => {
    const storeId = await storeWith(2, 7);
    await assertFails(countCloudAnswer(visitor, storeId, thisMonth));
  });

  it('is refused in a month that is not this one', async () => {
    const storeId = await storeWith(300);
    await seed(env, `stores/${storeId}/usage/${lastMonth}`, { cloudAnswers: 7, ...oldWindow() });
    await assertFails(countCloudAnswer(visitor, storeId, lastMonth));
  });
});

describe('how fast a budget can be spent', () => {
  it('takes 10 a minute, then refuses more from anyone, however the window is written', async () => {
    const storeId = await storeWith(100_000);
    for (let index = 0; index < 10; index++) await assertSucceeds(countCloudAnswer(visitor, storeId, thisMonth));
    await assertFails(countCloudAnswer(visitor, storeId, thisMonth));
    const before = (await getDoc(usage(visitor, storeId))).data() ?? {};
    for (const db of [visitor, stranger, owner]) {
      await assertFails(updateDoc(usage(db, storeId), { cloudAnswers: 11, windowStart: serverTimestamp(), windowCount: 1 }));
      await assertFails(updateDoc(usage(db, storeId), { cloudAnswers: 11, windowStart: before.windowStart, windowCount: 1 }));
      await assertFails(updateDoc(usage(db, storeId), { cloudAnswers: 11, windowStart: before.windowStart, windowCount: 11 }));
      await assertFails(updateDoc(usage(db, storeId), { cloudAnswers: 11, windowStart: new Date(Date.now() - 120_000), windowCount: 1 }));
    }
    expect(await used(storeId)).toBe(10);
  });

  it('cannot drain a small budget in one burst, even from many visitors at once', async () => {
    const storeId = await storeWith(25);
    const attempts = await Promise.allSettled(Array.from({ length: 25 }, () => countCloudAnswer(visitor, storeId, thisMonth)));
    expect(attempts.filter((attempt) => attempt.status === 'fulfilled').length).toBeLessThanOrEqual(10);
    expect(await used(storeId)).toBeLessThanOrEqual(10);
  });

  it('opens a new window once the last one is a minute old', async () => {
    const storeId = await storeWith(300, 40);
    await assertSucceeds(countCloudAnswer(visitor, storeId, thisMonth));
    expect((await getDoc(usage(visitor, storeId))).data()?.windowCount).toBe(1);
  });
});

describe('what nobody may do to usage', () => {
  it('cannot be deleted or reset, by a visitor or by the owner', async () => {
    const storeId = await storeWith(300, 7);
    for (const db of [visitor, owner]) {
      await assertFails(deleteDoc(usage(db, storeId)));
      await assertFails(setDoc(usage(db, storeId), opening(1)));
      await assertFails(updateDoc(usage(db, storeId), { cloudAnswers: 0 }));
    }
  });

  it('cannot be listed', async () => {
    const storeId = await storeWith(300, 7);
    await assertFails(getDocs(collection(visitor, 'stores', storeId, 'usage')));
  });

  it('counts the same for a signed-in owner as for a visitor', async () => {
    const storeId = await storeWith(300, 7);
    await assertSucceeds(countCloudAnswer(owner, storeId, thisMonth));
    await assertFails(countCloudAnswer(owner, storeId, thisMonth, { cloudAnswers: 10 }));
  });
});
