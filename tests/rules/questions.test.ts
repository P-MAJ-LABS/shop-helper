import { randomUUID } from 'node:crypto';
import { assertFails, assertSucceeds, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { addDoc, collection, deleteDoc, doc, getDoc, getDocs, setDoc, updateDoc, type Firestore } from 'firebase/firestore';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { TOPICS } from '../../src/shared/types';
import { ownerDb, questionEntry, seed, seedStore, startRulesEnvironment, visitorDb } from '../emulator';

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
const add = (changes: Record<string, unknown> = {}) => addDoc(questions(visitor), questionEntry(changes));

/** A question already in the log, and its path. */
async function logged(): Promise<string> {
  const path = `stores/${storeId}/questions/${randomUUID()}`;
  await seed(env, path, questionEntry());
  return path;
}

/** An entry asked at `createdAt`, expiring 90 days later unless `expireAt` says otherwise. */
function asked(createdAt: Date, expireAt = new Date(createdAt.getTime() + 90 * DAY_MS)) {
  return { createdAt, expireAt };
}

describe('adding a question', () => {
  it('is open to a visitor', async () => {
    await assertSucceeds(add());
  });

  it('is open to anyone signed in too', async () => {
    await assertSucceeds(addDoc(questions(stranger), questionEntry()));
  });

  it('is refused under a store that does not exist', async () => {
    await assertFails(addDoc(questions(visitor, randomUUID()), questionEntry()));
  });

  it.each(['question', 'topic', 'products', 'missingProduct', 'answered', 'engine', 'createdAt', 'expireAt'])(
    'is refused without %s',
    async (field) => {
      const entry = questionEntry();
      delete entry[field];
      await assertFails(addDoc(questions(visitor), entry));
    },
  );

  it.each(['visitorId', 'ip', 'userAgent', 'cookie', 'conversationId', 'answer', 'note'])(
    'is refused with the extra field %s',
    async (field) => {
      await assertFails(add({ [field]: 'abc' }));
    },
  );
});

describe('the limits of a question entry', () => {
  const allowed: [string, Record<string, unknown>][] = [
    ['a question of 500 characters', { question: 'x'.repeat(500) }],
    ['a question of 250 emoji, which is 500 characters', { question: '😀'.repeat(250) }],
    ['a question over several lines', { question: 'Do you ship?\nAnd how fast?' }],
    ...TOPICS.map((topic): [string, Record<string, unknown>] => [`the topic ${topic}`, { topic }]),
    ['no products mentioned', { products: [] }],
    ['30 products of 60 characters', { products: Array.from({ length: 30 }, () => 'x'.repeat(60)) }],
    ['no missing product', { missingProduct: null }],
    ['a missing product of 60 characters', { missingProduct: 'x'.repeat(60) }],
    ['answered', { answered: true }],
    ['the engine device', { engine: 'device' }],
    ['the engine cloud', { engine: 'cloud' }],
    ['the engine basic', { engine: 'basic' }],
    ['a visitor clock an hour behind', asked(new Date(Date.now() - DAY_MS / 24))],
    ['a visitor clock an hour ahead', asked(new Date(Date.now() + DAY_MS / 24))],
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
    ['31 products', { products: Array.from({ length: 31 }, () => 'x') }],
    ['a product of 61 characters', { products: ['Whey', 'x'.repeat(61)] }],
    ['a product of 31 emoji, which is 62 characters', { products: ['😀'.repeat(31)] }],
    ['a product that is not text', { products: ['Whey', 7] }],
    ['a product that is a map', { products: [{ name: 'Whey' }] }],
    ['products as one text', { products: 'Whey' }],
    ['products as a map', { products: { 0: 'Whey' } }],
    ['a missing product of 61 characters', { missingProduct: 'x'.repeat(61) }],
    ['an empty missing product', { missingProduct: '' }],
    ['a missing product that is not text', { missingProduct: 7 }],
    ['an answered mark that is not yes or no', { answered: 'yes' }],
    ['an engine outside the list', { engine: 'gpu' }],
    ['a time that is text', { createdAt: new Date().toISOString() }],
    ['a time that is a number', { createdAt: Date.now() }],
    ['a time two days ago', asked(new Date(Date.now() - 2 * DAY_MS))],
    ['a time two days ahead', asked(new Date(Date.now() + 2 * DAY_MS))],
    ['an expiry that is not 90 days on', asked(new Date(), new Date(Date.now() + 91 * DAY_MS))],
    ['an expiry a year on', asked(new Date(), new Date(Date.now() + 365 * DAY_MS))],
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
