import { randomUUID } from 'node:crypto';
import { assertFails, assertSucceeds, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  type Firestore,
} from 'firebase/firestore';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { demoStoreProfile } from '../../src/shared/fixtures';
import { TOPICS } from '../../src/shared/types';
import { logQuestion, ownerDb, questionEntry, seed, seedStore, startRulesEnvironment, visitorDb } from '../emulator';

/** The product names of the store every test logs under (the demo shop). */
const CATALOG = demoStoreProfile().products.map((product) => product.name);

let env: RulesTestEnvironment;
let owner: Firestore;
let stranger: Firestore;
let visitor: Firestore;
let storeId: string;

beforeAll(async () => {
  env = await startRulesEnvironment();
  owner = ownerDb(env, 'owner-1');
  stranger = ownerDb(env, 'owner-2');
  visitor = visitorDb(env);
  storeId = await seedStore(env, 'owner-1');
});

afterAll(() => env.cleanup());

const DAY_MS = 24 * 60 * 60 * 1000;
const questions = (db: Firestore, store = storeId) => collection(db, 'stores', store, 'questions');

/** Logs `changes` over a valid entry the way the widget does, under a fresh store so no rate limit is near. */
async function add(changes: Record<string, unknown> = {}, db: Firestore = visitor): Promise<string> {
  return logQuestion(db, await seedStore(env, 'owner-1'), questionEntry(changes));
}

/** A question already in the log, and its path. */
async function logged(): Promise<string> {
  const path = `stores/${storeId}/questions/${randomUUID()}`;
  await seed(env, path, questionEntry({ createdAt: new Date() }));
  return path;
}

/** An entry that expires `days` days from now. */
const expiring = (days: number) => ({ expireAt: new Date(Date.now() + days * DAY_MS) });

describe('adding a question', () => {
  it('is open to a visitor', async () => {
    await assertSucceeds(add());
  });

  it('is open to anyone signed in too', async () => {
    await assertSucceeds(add({}, stranger));
  });

  it('is refused under a store that does not exist', async () => {
    await assertFails(logQuestion(visitor, randomUUID(), questionEntry()));
  });

  it('is refused without the step of the store\'s question limit, under any ID', async () => {
    const store = await seedStore(env, 'owner-1');
    await assertFails(addDoc(questions(visitor, store), questionEntry()));
    await assertFails(setDoc(doc(questions(visitor, store), '1'), questionEntry()));
  });

  it('is refused under an ID that is not the step it was logged with', async () => {
    const store = await seedStore(env, 'owner-1');
    const limit = doc(visitor, 'stores', store, 'limits', 'questions');
    for (const id of ['2', '0', 'abc', randomUUID()]) {
      await assertFails(
        runTransaction(visitor, async (transaction) => {
          transaction.set(limit, { total: 1, windowStart: serverTimestamp(), windowCount: 1 });
          transaction.set(doc(questions(visitor, store), id), questionEntry());
        }),
      );
    }
  });

  it.each(['question', 'topic', 'products', 'missingProduct', 'answered', 'engine', 'createdAt', 'expireAt'])(
    'is refused without %s',
    async (field) => {
      const entry = questionEntry();
      delete entry[field];
      await assertFails(logQuestion(visitor, await seedStore(env, 'owner-1'), entry));
    },
  );

  it.each(['visitorId', 'ip', 'userAgent', 'cookie', 'conversationId', 'answer', 'note'])(
    'is refused with the extra field %s',
    async (field) => {
      await assertFails(add({ [field]: 'abc' }));
    },
  );
});

describe('how fast questions can be logged', () => {
  it('takes 20 a minute for a store, refuses the next, and leaves other stores alone', async () => {
    const store = await seedStore(env, 'owner-1');
    for (let index = 0; index < 20; index++) await assertSucceeds(logQuestion(visitor, store, questionEntry()));
    await assertFails(logQuestion(visitor, store, questionEntry()));
    // Opening a new window before the minute is up, by anyone, is refused too.
    const fresh = { windowStart: serverTimestamp(), windowCount: 1 };
    await assertFails(logQuestion(visitor, store, questionEntry(), fresh));
    await assertFails(logQuestion(stranger, store, questionEntry(), fresh));
    await assertFails(logQuestion(owner, store, questionEntry(), fresh));
    await assertSucceeds(add());
    expect((await getDocs(questions(owner, store))).size).toBe(20);
  });

  it('lets no more than 20 in when they all arrive at once', async () => {
    const store = await seedStore(env, 'owner-1');
    const attempts = await Promise.allSettled(Array.from({ length: 50 }, () => logQuestion(visitor, store, questionEntry())));
    expect(attempts.filter((attempt) => attempt.status === 'fulfilled').length).toBeLessThanOrEqual(20);
    expect((await getDocs(questions(owner, store))).size).toBeLessThanOrEqual(20);
  });

  it.each([
    ['a count reset to 1 in the same window', (start: unknown) => ({ windowStart: start, windowCount: 1 })],
    ['a count that skips one', (start: unknown) => ({ windowStart: start, windowCount: 3 })],
    ['a window started in the past', () => ({ windowStart: new Date(Date.now() - 120_000), windowCount: 1 })],
    ['a window started in the future', () => ({ windowStart: new Date(Date.now() + 120_000), windowCount: 1 })],
    ['a count of 0', () => ({ windowStart: serverTimestamp(), windowCount: 0 })],
  ])('refuses %s', async (_label, window) => {
    const store = await seedStore(env, 'owner-1');
    await logQuestion(visitor, store, questionEntry());
    const limit = await getDoc(doc(visitor, 'stores', store, 'limits', 'questions'));
    await assertFails(logQuestion(visitor, store, questionEntry(), window(limit.data()?.windowStart)));
  });

  it('opens a new window once the last one is a minute old', async () => {
    const store = await seedStore(env, 'owner-1');
    await seed(env, `stores/${store}/limits/questions`, { total: 20, windowStart: new Date(Date.now() - 61_000), windowCount: 20 });
    await assertSucceeds(logQuestion(visitor, store, questionEntry()));
  });

  // Stepping the counter with no question beside it used up the window, so
  // a script could keep every real visitor's question out of the log.
  it('refuses a step of the counter with no question written beside it', async () => {
    const store = await seedStore(env, 'owner-1');
    const limit = doc(visitor, 'stores', store, 'limits', 'questions');
    await assertFails(setDoc(limit, { total: 1, windowStart: serverTimestamp(), windowCount: 1 }));
    await logQuestion(visitor, store, questionEntry());
    await assertFails(updateDoc(limit, { total: 2, windowCount: 2 }));
    await assertSucceeds(logQuestion(visitor, store, questionEntry()));
  });

  it('refuses a step of the counter on a store that does not exist', async () => {
    const missing = `missing-${randomUUID()}`;
    await seed(env, `stores/${missing}/limits/questions`, { total: 1, windowStart: new Date(Date.now() - 61_000), windowCount: 1 });
    const limit = doc(visitor, 'stores', missing, 'limits', 'questions');
    await assertFails(updateDoc(limit, { total: 2, windowStart: serverTimestamp(), windowCount: 1 }));
  });

  it('never lets the count go backwards, so an ID is never taken twice', async () => {
    const store = await seedStore(env, 'owner-1');
    await logQuestion(visitor, store, questionEntry());
    const limit = doc(visitor, 'stores', store, 'limits', 'questions');
    await assertFails(setDoc(limit, { total: 1, windowStart: serverTimestamp(), windowCount: 1 }));
    await assertFails(deleteDoc(limit));
    await assertFails(deleteDoc(doc(owner, 'stores', store, 'limits', 'questions')));
  });
});

describe('the limits of a question entry', () => {
  const allowed: [string, Record<string, unknown>][] = [
    ['a question of 500 characters', { question: 'x'.repeat(500) }],
    ['a question of 250 emoji, which is 500 characters', { question: '😀'.repeat(250) }],
    ['a question over several lines', { question: 'Do you ship?\nAnd how fast?' }],
    ...TOPICS.map((topic): [string, Record<string, unknown>] => [`the topic ${topic}`, { topic }]),
    ['no products mentioned', { products: [] }],
    ['every catalog product', { products: CATALOG }],
    ['catalog products in another order', { products: [...CATALOG].reverse() }],
    ['no missing product', { missingProduct: null }],
    ['a missing product of 60 characters', { missingProduct: 'x'.repeat(60) }],
    ['a missing product that only contains a catalog name', { missingProduct: 'Whey Protein Vanilla bars' }],
    ['answered', { answered: true }],
    ['the engine device', { engine: 'device' }],
    ['the engine cloud', { engine: 'cloud' }],
    ['the engine basic', { engine: 'basic' }],
    ['an expiry worked out on a clock an hour behind', expiring(90 - 1 / 24)],
    ['an expiry worked out on a clock an hour ahead', expiring(90 + 1 / 24)],
  ];

  const refused: [string, Record<string, unknown>][] = [
    ['a question of 501 characters', { question: 'x'.repeat(501) }],
    ['a question of 251 emoji', { question: '😀'.repeat(251) }],
    ['an empty question', { question: '' }],
    ['a question that is not text', { question: 42 }],
    ['a question that is a list', { question: ['Do you ship?'] }],
    ['a topic outside the list', { topic: 'gossip' }],
    ['a topic in capitals', { topic: 'Hours' }],
    ['a topic that is a list', { topic: ['hours'] }],
    ['31 products', { products: Array.from({ length: 31 }, () => CATALOG[0]) }],
    ['a product that is not in the catalog', { products: ['NOT A CATALOG PRODUCT'] }],
    ['a catalog product next to one that is not', { products: [CATALOG[0], 'evil.example'] }],
    ['a catalog name in other capitals', { products: [CATALOG[0].toUpperCase()] }],
    ['a catalog name with spaces around it', { products: [` ${CATALOG[0]} `] }],
    ['part of a catalog name', { products: ['Whey Protein'] }],
    ['an empty product name', { products: [''] }],
    ['a product of 61 characters', { products: [CATALOG[0], 'x'.repeat(61)] }],
    ['a product that is not text', { products: [CATALOG[0], 7] }],
    ['a product that is a map', { products: [{ name: CATALOG[0] }] }],
    ['products as one text', { products: CATALOG[0] }],
    ['products as a map', { products: { 0: CATALOG[0] } }],
    ['a missing product of 61 characters', { missingProduct: 'x'.repeat(61) }],
    ['an empty missing product', { missingProduct: '' }],
    ['a missing product of white space only', { missingProduct: ' \n\t' }],
    ['a missing product that is a catalog product', { missingProduct: CATALOG[1] }],
    ['a catalog product as missing, in capitals', { missingProduct: CATALOG[1].toUpperCase() }],
    ['a catalog product as missing, in lower case', { missingProduct: CATALOG[1].toLowerCase() }],
    ['a catalog product as missing, spaced out', { missingProduct: `  ${CATALOG[1].replace(' ', '   ')} ` }],
    ['a catalog product as missing, across a line break', { missingProduct: CATALOG[1].replace(' ', '\n') }],
    ['a missing product that is not text', { missingProduct: 7 }],
    ['an answered mark that is not yes or no', { answered: 'yes' }],
    ['an engine outside the list', { engine: 'gpu' }],
    ['a time that is text', { createdAt: new Date().toISOString() }],
    ['a time that is a number', { createdAt: Date.now() }],
    ['a time from the visitor\'s clock, now', { createdAt: new Date() }],
    ['a time backdated 23 hours', { createdAt: new Date(Date.now() - 23 * 60 * 60 * 1000) }],
    ['a time a minute ago', { createdAt: new Date(Date.now() - 60_000) }],
    ['a time an hour ahead', { createdAt: new Date(Date.now() + 60 * 60 * 1000) }],
    ['an expiry 89 days on', expiring(89 - 1 / 24)],
    ['an expiry 91 days on', expiring(91 + 1 / 24)],
    ['an expiry a year on', expiring(365)],
    ['an expiry in the past', expiring(-1)],
    ['an expiry that is text', { expireAt: 'never' }],
    ['no expiry', { expireAt: null }],
  ];

  it.each(allowed)('accepts %s', async (_label, changes) => {
    await assertSucceeds(add(changes));
  });

  it.each(refused)('refuses %s', async (_label, changes) => {
    await assertFails(add(changes));
  });
});

describe('the log belongs to the store owner', () => {
  it('cannot be read by a visitor or by another owner', async () => {
    const path = await logged();
    for (const db of [visitor, stranger]) {
      await assertFails(getDoc(doc(db, path)));
      await assertFails(getDocs(questions(db)));
    }
  });

  it('can be read by the owner, one entry or all of them', async () => {
    const path = await logged();
    const one = await assertSucceeds(getDoc(doc(owner, path)));
    expect(one.data()?.question).toBe('Do you sell ashwagandha?');
    const all = await assertSucceeds(getDocs(questions(owner)));
    expect(all.docs.map((snapshot) => snapshot.ref.path)).toContain(path);
  });

  it('cannot be deleted by a visitor or by another owner', async () => {
    const path = await logged();
    await assertFails(deleteDoc(doc(visitor, path)));
    await assertFails(deleteDoc(doc(stranger, path)));
  });

  it('can be deleted by the owner', async () => {
    const path = await logged();
    await assertSucceeds(deleteDoc(doc(owner, path)));
    expect((await getDoc(doc(owner, path))).exists()).toBe(false);
  });

  it('cannot be changed by anyone, the owner included', async () => {
    const path = await logged();
    for (const db of [visitor, stranger, owner]) {
      await assertFails(updateDoc(doc(db, path), { answered: true }));
      await assertFails(setDoc(doc(db, path), questionEntry({ question: 'Something else?' })));
    }
  });
});
