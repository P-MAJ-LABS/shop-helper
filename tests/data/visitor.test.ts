import { randomUUID } from 'node:crypto';
import type { RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, getDocs, type Firestore } from 'firebase/firestore';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { addQuestion, loadStore, reserveCloudAnswer } from '../../src/data/visitor';
import { demoStoreProfile } from '../../src/shared/fixtures';
import { utcMonthId } from '../../src/shared/monthId';
import { ownerDb, QUESTION, seedStore, startLiteVisitor, startRulesEnvironment, type LiteVisitor } from '../emulator';

let env: RulesTestEnvironment;
let visitor: LiteVisitor;
let owner: Firestore;

beforeAll(async () => {
  env = await startRulesEnvironment();
  visitor = startLiteVisitor();
  owner = ownerDb(env, 'owner-1');
});

afterAll(async () => {
  await visitor.close();
  await env.cleanup();
});

const now = new Date();

async function used(storeId: string): Promise<number> {
  const snapshot = await getDoc(doc(owner, 'stores', storeId, 'usage', utcMonthId(now)));
  return snapshot.exists() ? snapshot.data().cloudAnswers : 0;
}

describe('loadStore', () => {
  it('reads a store without signing in, products and FAQs back as rows', async () => {
    const storeId = await seedStore(env, 'owner-1', { monthlyCloudBudget: 42 });
    expect(await loadStore(visitor.db, storeId)).toEqual({
      id: storeId,
      ownerUid: 'owner-1',
      profile: demoStoreProfile(),
      monthlyCloudBudget: 42,
    });
  });

  it('gives null for an ID no store has', async () => {
    expect(await loadStore(visitor.db, randomUUID())).toBeNull();
  });
});

describe('reserveCloudAnswer', () => {
  it('takes one unit each time, until the budget is used up', async () => {
    const storeId = await seedStore(env, 'owner-1', { monthlyCloudBudget: 3 });
    for (const count of [1, 2, 3]) {
      expect(await reserveCloudAnswer(visitor.db, storeId, now)).toBe(true);
      expect(await used(storeId)).toBe(count);
    }
    expect(await reserveCloudAnswer(visitor.db, storeId, now)).toBe(false);
    expect(await reserveCloudAnswer(visitor.db, storeId, now)).toBe(false);
    expect(await used(storeId)).toBe(3);
  });

  it('takes nothing when the budget is 0', async () => {
    const storeId = await seedStore(env, 'owner-1', { monthlyCloudBudget: 0 });
    expect(await reserveCloudAnswer(visitor.db, storeId, now)).toBe(false);
    expect(await used(storeId)).toBe(0);
  });

  it('takes nothing for a store that does not exist', async () => {
    expect(await reserveCloudAnswer(visitor.db, randomUUID(), now)).toBe(false);
  });

  it('takes nothing when the visitor clock is in another month', async () => {
    const storeId = await seedStore(env, 'owner-1', { monthlyCloudBudget: 3 });
    const lastMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 15));
    expect(await reserveCloudAnswer(visitor.db, storeId, lastMonth)).toBe(false);
    expect(await used(storeId)).toBe(0);
  });

  it('never goes over the budget when visitors ask at the same moment', async () => {
    const budget = 4;
    const storeId = await seedStore(env, 'owner-1', { monthlyCloudBudget: budget });
    const others = [startLiteVisitor(), startLiteVisitor(), startLiteVisitor()];
    try {
      const everyone = [visitor, ...others];
      const attempts = await Promise.allSettled(
        Array.from({ length: 12 }, (_, index) => reserveCloudAnswer(everyone[index % everyone.length].db, storeId, now)),
      );
      const taken = attempts.filter((attempt) => attempt.status === 'fulfilled' && attempt.value).length;
      expect(taken).toBeLessThanOrEqual(budget);
      expect(taken).toBeGreaterThan(0);
      // Every unit a visitor was told they have is counted, and nothing else is.
      expect(await used(storeId)).toBe(taken);
    } finally {
      await Promise.all(others.map((other) => other.close()));
    }
  });
});

describe('addQuestion', () => {
  it('logs exactly the eight fields, expiring 90 days after it was asked', async () => {
    const storeId = await seedStore(env, 'owner-1');
    await addQuestion(visitor.db, storeId, QUESTION, now);
    const { docs } = await getDocs(collection(owner, 'stores', storeId, 'questions'));
    expect(docs).toHaveLength(1);
    const entry = docs[0].data();
    expect(Object.keys(entry).sort()).toEqual(
      ['answered', 'createdAt', 'engine', 'expireAt', 'missingProduct', 'products', 'question', 'topic'],
    );
    expect(entry).toMatchObject({
      question: 'Do you sell ashwagandha?',
      topic: 'product',
      products: ['Whey Protein Vanilla'],
      missingProduct: 'ashwagandha',
      answered: false,
      engine: 'device',
    });
    // Stamped with the server's time, not the visitor's clock; the expiry is 90 days on the visitor's clock.
    expect(Math.abs(entry.createdAt.toMillis() - Date.now())).toBeLessThan(60_000);
    expect(entry.expireAt.toMillis() - now.getTime()).toBe(90 * 24 * 60 * 60 * 1000);
  });

  it('logs up to 20 a minute for a store, then refuses the rest so the caller can warn', async () => {
    const storeId = await seedStore(env, 'owner-1');
    for (let index = 0; index < 20; index++) await addQuestion(visitor.db, storeId, QUESTION, now);
    await expect(addQuestion(visitor.db, storeId, QUESTION, now)).rejects.toMatchObject({ code: 'permission-denied' });
    expect((await getDocs(collection(owner, 'stores', storeId, 'questions'))).size).toBe(20);
  });

  it('is refused for tags that are not this store\'s catalog', async () => {
    const storeId = await seedStore(env, 'owner-1');
    const tagged = (tags: Partial<typeof QUESTION.tags>) => ({ ...QUESTION, tags: { ...QUESTION.tags, ...tags } });
    for (const record of [
      tagged({ products: ['NOT A CATALOG PRODUCT', 'evil.example'] }),
      tagged({ missingProduct: 'whey protein vanilla' }),
    ]) {
      await expect(addQuestion(visitor.db, storeId, record, now)).rejects.toMatchObject({ code: 'permission-denied' });
    }
  });

  it('fails when the rules refuse the entry, so the caller can warn', async () => {
    const storeId = await seedStore(env, 'owner-1');
    await expect(addQuestion(visitor.db, storeId, { ...QUESTION, question: 'x'.repeat(501) }, now)).rejects.toMatchObject({
      code: 'permission-denied',
    });
    await expect(addQuestion(visitor.db, randomUUID(), QUESTION, now)).rejects.toMatchObject({ code: 'permission-denied' });
  });
});
