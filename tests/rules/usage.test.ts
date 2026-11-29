import { randomUUID } from 'node:crypto';
import { assertFails, assertSucceeds, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc, updateDoc, type Firestore } from 'firebase/firestore';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { utcMonthId } from '../../src/shared/monthId';
import { ownerDb, seed, seedStore, startRulesEnvironment, visitorDb } from '../emulator';

let env: RulesTestEnvironment;
let owner: Firestore;
let visitor: Firestore;

beforeAll(async () => {
  env = await startRulesEnvironment();
  owner = ownerDb(env, 'owner-1');
  visitor = visitorDb(env);
});

afterAll(() => env.cleanup());

const now = new Date();
const thisMonth = utcMonthId(now);
const lastMonth = utcMonthId(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 15)));
const nextMonth = utcMonthId(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 15)));

const usage = (db: Firestore, storeId: string, month = thisMonth) => doc(db, 'stores', storeId, 'usage', month);

/** A store with this budget and, when given, this many cloud answers already used this month. */
async function storeWith(budget: number, used?: number): Promise<string> {
  const storeId = await seedStore(env, 'owner-1', { monthlyCloudBudget: budget });
  if (used !== undefined) await seed(env, `stores/${storeId}/usage/${thisMonth}`, { cloudAnswers: used });
  return storeId;
}

describe('reading usage', () => {
  it('is open to anyone', async () => {
    const storeId = await storeWith(300, 7);
    const read = await assertSucceeds(getDoc(usage(visitor, storeId)));
    expect(read.data()).toEqual({ cloudAnswers: 7 });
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
    await assertSucceeds(setDoc(usage(visitor, storeId), { cloudAnswers: 1 }));
  });

  it.each([0, 2, 300, -1, 1.5, '1', null])('cannot create the count at %j', async (count) => {
    const storeId = await storeWith(300);
    await assertFails(setDoc(usage(visitor, storeId), { cloudAnswers: count }));
  });

  it('cannot carry another field, or none', async () => {
    const storeId = await storeWith(300);
    await assertFails(setDoc(usage(visitor, storeId), { cloudAnswers: 1, visitor: 'abc' }));
    await assertFails(setDoc(usage(visitor, storeId), {}));
  });

  it('is refused when the budget is 0', async () => {
    const storeId = await storeWith(0);
    await assertFails(setDoc(usage(visitor, storeId), { cloudAnswers: 1 }));
  });

  it('is allowed when the budget is 1', async () => {
    const storeId = await storeWith(1);
    await assertSucceeds(setDoc(usage(visitor, storeId), { cloudAnswers: 1 }));
  });

  it('is refused for a store that does not exist', async () => {
    await assertFails(setDoc(usage(visitor, randomUUID()), { cloudAnswers: 1 }));
  });

  it.each([
    ['last month', lastMonth],
    ['next month', nextMonth],
    ['a name that is not a month', 'total'],
    ['this month without its leading zero or year', String(now.getUTCMonth() + 1)],
  ])('is refused for %s', async (_label, month) => {
    const storeId = await storeWith(300);
    await assertFails(setDoc(usage(visitor, storeId, month), { cloudAnswers: 1 }));
  });
});

describe('every later cloud answer', () => {
  it('raises the count by exactly 1', async () => {
    const storeId = await storeWith(300, 7);
    await assertSucceeds(updateDoc(usage(visitor, storeId), { cloudAnswers: 8 }));
    await assertSucceeds(updateDoc(usage(visitor, storeId), { cloudAnswers: 9 }));
  });

  it.each([9, 7, 6, 0, 1, 300, 7.5, '8', null])('cannot take the count from 7 to %j', async (count) => {
    const storeId = await storeWith(300, 7);
    await assertFails(updateDoc(usage(visitor, storeId), { cloudAnswers: count }));
  });

  it('cannot add another field', async () => {
    const storeId = await storeWith(300, 7);
    await assertFails(updateDoc(usage(visitor, storeId), { cloudAnswers: 8, visitor: 'abc' }));
  });

  it('reaches the budget and goes no further', async () => {
    const storeId = await storeWith(3, 1);
    await assertSucceeds(updateDoc(usage(visitor, storeId), { cloudAnswers: 2 }));
    await assertSucceeds(updateDoc(usage(visitor, storeId), { cloudAnswers: 3 }));
    await assertFails(updateDoc(usage(visitor, storeId), { cloudAnswers: 4 }));
    expect((await getDoc(usage(visitor, storeId))).data()).toEqual({ cloudAnswers: 3 });
  });

  it('is refused once the owner lowered the budget under what was used', async () => {
    const storeId = await storeWith(2, 7);
    await assertFails(updateDoc(usage(visitor, storeId), { cloudAnswers: 8 }));
  });

  it('is refused in a month that is not this one', async () => {
    const storeId = await storeWith(300);
    await seed(env, `stores/${storeId}/usage/${lastMonth}`, { cloudAnswers: 7 });
    await assertFails(updateDoc(usage(visitor, storeId, lastMonth), { cloudAnswers: 8 }));
  });
});

describe('what nobody may do to usage', () => {
  it('cannot be deleted or reset, by a visitor or by the owner', async () => {
    const storeId = await storeWith(300, 7);
    for (const db of [visitor, owner]) {
      await assertFails(deleteDoc(usage(db, storeId)));
      await assertFails(setDoc(usage(db, storeId), { cloudAnswers: 1 }));
      await assertFails(updateDoc(usage(db, storeId), { cloudAnswers: 0 }));
    }
  });

  it('cannot be listed', async () => {
    const storeId = await storeWith(300, 7);
    await assertFails(getDocs(collection(visitor, 'stores', storeId, 'usage')));
  });

  it('counts the same for a signed-in owner as for a visitor', async () => {
    const storeId = await storeWith(300, 7);
    await assertSucceeds(updateDoc(usage(owner, storeId), { cloudAnswers: 8 }));
    await assertFails(updateDoc(usage(owner, storeId), { cloudAnswers: 10 }));
  });
});
