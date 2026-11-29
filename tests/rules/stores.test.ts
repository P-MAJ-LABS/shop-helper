import { randomUUID } from 'node:crypto';
import { assertFails, assertSucceeds, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { toStoredProfile } from '../../src/data/storeDocument';
import { emptyStoreProfile } from '../../src/shared/storeSchema';
import { ownerDb, seedStore, startRulesEnvironment, storeDocument, visitorDb } from '../emulator';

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

const newStore = (db: Firestore) => doc(db, 'stores', randomUUID());
const columns: Record<string, unknown> = { ...toStoredProfile(emptyStoreProfile()) };

/** A new owner, signed in, who has no store yet. */
function freshOwner(): { uid: string; db: Firestore } {
  const uid = `owner-${randomUUID()}`;
  return { uid, db: ownerDb(env, uid) };
}

/** Creates a store the way the dashboard does: in one batch with `owners/{recordUid}` naming `storeId`. */
function create(db: Firestore, data: Record<string, unknown>, recordUid: string, storeId = randomUUID(), recordStoreId = storeId) {
  const batch = writeBatch(db);
  batch.set(doc(db, 'stores', storeId), data);
  batch.set(doc(db, 'owners', recordUid), { storeId: recordStoreId });
  return batch.commit();
}

describe('creating a store', () => {
  it('is allowed with ownerUid equal to the caller', async () => {
    const { uid, db } = freshOwner();
    await assertSucceeds(create(db, storeDocument(uid), uid));
  });

  it('is allowed with the empty profile a first sign-in starts from', async () => {
    const { uid, db } = freshOwner();
    await assertSucceeds(create(db, storeDocument(uid, columns), uid));
  });

  it('is refused with someone else as ownerUid', async () => {
    const { uid, db } = freshOwner();
    await assertFails(create(db, storeDocument('owner-2'), uid));
    await assertFails(create(db, storeDocument('owner-2'), 'owner-2'));
  });

  it('is refused when not signed in', async () => {
    await assertFails(create(visitor, storeDocument('owner-1'), 'owner-1'));
    await assertFails(setDoc(newStore(visitor), storeDocument('')));
  });

  it('is refused without an ownerUid', async () => {
    const { uid, db } = freshOwner();
    const withoutOwner = storeDocument(uid);
    delete withoutOwner.ownerUid;
    await assertFails(create(db, withoutOwner, uid));
  });

  it('is refused with a field the store does not have', async () => {
    const { uid, db } = freshOwner();
    await assertFails(create(db, storeDocument(uid, { ownerEmail: 'owner@sunrise.test' }), uid));
  });

  it.each([-1, 1.5, 100_001, '300', null])('is refused with the budget %j', async (budget) => {
    const { uid, db } = freshOwner();
    await assertFails(create(db, storeDocument(uid, { monthlyCloudBudget: budget }), uid));
  });

  it.each([0, 100_000])('is allowed with the budget %j', async (budget) => {
    const { uid, db } = freshOwner();
    await assertSucceeds(create(db, storeDocument(uid, { monthlyCloudBudget: budget }), uid));
  });

  it('is refused with times that are not the server time', async () => {
    const { uid, db } = freshOwner();
    await assertFails(create(db, storeDocument(uid, { createdAt: new Date(0) }), uid));
    await assertFails(create(db, storeDocument(uid, { updatedAt: new Date(0) }), uid));
  });
});

describe('one store per owner', () => {
  it('refuses a store on its own, without the owner record naming it', async () => {
    const { uid, db } = freshOwner();
    await assertFails(setDoc(newStore(db), storeDocument(uid)));
  });

  it('refuses an owner record that names a different store', async () => {
    const { uid, db } = freshOwner();
    await assertFails(create(db, storeDocument(uid), uid, randomUUID(), randomUUID()));
  });

  it('refuses a second store, however it is asked for', async () => {
    const { uid, db } = freshOwner();
    const first = randomUUID();
    await assertSucceeds(create(db, storeDocument(uid), uid, first));
    // A second batch, the same budget or the largest one, an empty profile, or the record pointed at the new store.
    await assertFails(create(db, storeDocument(uid), uid));
    await assertFails(create(db, storeDocument(uid, { monthlyCloudBudget: 100_000 }), uid));
    await assertFails(create(db, storeDocument(uid, columns), uid));
    await assertFails(setDoc(newStore(db), storeDocument(uid)));
    await assertFails(setDoc(doc(db, 'owners', uid), { storeId: randomUUID() }));
    const owned = await getDocs(query(collection(db, 'stores'), where('ownerUid', '==', uid)));
    expect(owned.docs.map((snapshot) => snapshot.id)).toEqual([first]);
  });

  it('lets only one of many stores created at the same moment in', async () => {
    const { uid } = freshOwner();
    const tabs = Array.from({ length: 6 }, () => ownerDb(env, uid));
    const attempts = await Promise.allSettled(tabs.map((db) => create(db, storeDocument(uid), uid)));
    expect(attempts.filter((attempt) => attempt.status === 'fulfilled')).toHaveLength(1);
    const owned = await getDocs(query(collection(tabs[0], 'stores'), where('ownerUid', '==', uid)));
    expect(owned.size).toBe(1);
  });

  it('keeps the owner record: it cannot be changed, deleted, or read by anyone else', async () => {
    const { uid, db } = freshOwner();
    const storeId = randomUUID();
    await create(db, storeDocument(uid), uid, storeId);
    await assertFails(updateDoc(doc(db, 'owners', uid), { storeId: randomUUID() }));
    await assertFails(deleteDoc(doc(db, 'owners', uid)));
    await assertFails(getDoc(doc(visitor, 'owners', uid)));
    await assertFails(getDoc(doc(stranger, 'owners', uid)));
    expect((await assertSucceeds(getDoc(doc(db, 'owners', uid)))).data()).toEqual({ storeId });
  });

  it('refuses an owner record for someone else, or for a store that is not the caller\'s', async () => {
    const { uid, db } = freshOwner();
    const theirs = await seedStore(env, 'owner-2');
    await assertFails(setDoc(doc(db, 'owners', uid), { storeId: theirs }));
    await assertFails(setDoc(doc(db, 'owners', `owner-${randomUUID()}`), { storeId: theirs }));
    await assertFails(setDoc(doc(db, 'owners', uid), { storeId: randomUUID() }));
  });

  it('lets an owner whose store came before the record claim that store, once', async () => {
    const { uid, db } = freshOwner();
    const storeId = await seedStore(env, uid);
    await assertSucceeds(setDoc(doc(db, 'owners', uid), { storeId }));
    await assertFails(create(db, storeDocument(uid), uid));
  });
});

describe('reading a store', () => {
  it('is open to anyone who has its ID', async () => {
    const storeId = await seedStore(env, 'owner-1');
    const read = await assertSucceeds(getDoc(doc(visitor, 'stores', storeId)));
    expect(read.data()?.name).toBe('Sunrise Nutrition');
    await assertSucceeds(getDoc(doc(stranger, 'stores', storeId)));
  });

  it('lets an owner look up their own store', async () => {
    const uid = `owner-${randomUUID()}`;
    const storeId = await seedStore(env, uid);
    const found = await assertSucceeds(getDocs(query(collection(ownerDb(env, uid), 'stores'), where('ownerUid', '==', uid))));
    expect(found.docs.map((snapshot) => snapshot.id)).toEqual([storeId]);
  });

  it('does not let anyone list stores that are not theirs', async () => {
    await seedStore(env, 'owner-1');
    await assertFails(getDocs(collection(visitor, 'stores')));
    await assertFails(getDocs(collection(owner, 'stores')));
    await assertFails(getDocs(query(collection(stranger, 'stores'), where('ownerUid', '==', 'owner-1'))));
    await assertFails(getDocs(query(collection(visitor, 'stores'), where('ownerUid', '==', 'owner-1'))));
  });
});

describe('editing a store', () => {
  const edit = { greeting: 'Hello!', updatedAt: serverTimestamp() };

  it('is allowed for its owner', async () => {
    const storeId = await seedStore(env, 'owner-1');
    await assertSucceeds(updateDoc(doc(owner, 'stores', storeId), edit));
  });

  it('is refused for another owner and for a visitor', async () => {
    const storeId = await seedStore(env, 'owner-1');
    await assertFails(updateDoc(doc(stranger, 'stores', storeId), edit));
    await assertFails(updateDoc(doc(visitor, 'stores', storeId), edit));
    await assertFails(setDoc(doc(stranger, 'stores', storeId), storeDocument('owner-2')));
  });

  it('cannot hand the store to someone else', async () => {
    const storeId = await seedStore(env, 'owner-1');
    await assertFails(updateDoc(doc(owner, 'stores', storeId), { ...edit, ownerUid: 'owner-2' }));
  });

  it('cannot change when the store was created, and must stamp the edit with the server time', async () => {
    const storeId = await seedStore(env, 'owner-1');
    await assertFails(updateDoc(doc(owner, 'stores', storeId), { ...edit, createdAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(owner, 'stores', storeId), { greeting: 'Hello!' }));
    await assertFails(updateDoc(doc(owner, 'stores', storeId), { greeting: 'Hello!', updatedAt: new Date(0) }));
  });

  it('cannot add a field the store does not have', async () => {
    const storeId = await seedStore(env, 'owner-1');
    await assertFails(updateDoc(doc(owner, 'stores', storeId), { ...edit, plan: 'pro' }));
    await assertFails(updateDoc(doc(owner, 'stores', storeId), { ...edit, 'contact.fax': '555' }));
    await assertFails(updateDoc(doc(owner, 'stores', storeId), { ...edit, 'products.sku': [] }));
  });

  it.each([-1, 1.5, 100_001, '300', Number.NaN, Number.POSITIVE_INFINITY])('cannot set the budget to %j', async (budget) => {
    const storeId = await seedStore(env, 'owner-1');
    await assertFails(updateDoc(doc(owner, 'stores', storeId), { monthlyCloudBudget: budget, updatedAt: serverTimestamp() }));
  });

  it.each([0, 1, 300, 100_000])('can set the budget to %j', async (budget) => {
    const storeId = await seedStore(env, 'owner-1');
    await assertSucceeds(updateDoc(doc(owner, 'stores', storeId), { monthlyCloudBudget: budget, updatedAt: serverTimestamp() }));
  });

  it('can set the budget of a new store that has no name or contact method yet', async () => {
    const storeId = await seedStore(env, 'owner-1', columns);
    await assertSucceeds(updateDoc(doc(owner, 'stores', storeId), { monthlyCloudBudget: 5, updatedAt: serverTimestamp() }));
  });

  it('cannot save a profile that still has no name or contact method', async () => {
    const storeId = await seedStore(env, 'owner-1', columns);
    await assertFails(updateDoc(doc(owner, 'stores', storeId), edit));
  });

  it('cannot delete the store', async () => {
    const storeId = await seedStore(env, 'owner-1');
    await assertFails(deleteDoc(doc(owner, 'stores', storeId)));
    await assertFails(deleteDoc(doc(visitor, 'stores', storeId)));
  });
});

describe('the shape of products and FAQs', () => {
  const stamp = { updatedAt: serverTimestamp() };
  const row = { name: ['Tea'], price: ['$4'], description: [''], inStock: [true] };
  const refused: [string, Record<string, unknown>][] = [
    ['products as a list of rows', { products: [{ name: 'Tea', price: '$4', description: '', inStock: true }] }],
    ['products without one of its lists', { products: { name: ['Tea'], price: ['$4'], description: [''] } }],
    ['product lists of different lengths', { products: { ...row, price: ['$4', '$5'] } }],
    ['a product name that is a number', { products: { ...row, name: [4] } }],
    ['a product name that is missing', { products: { ...row, name: [null] } }],
    ['a product name that is a map', { products: { ...row, name: [{ text: 'Tea' }] } }],
    ['a product name with the separator the rules join on', { products: { ...row, name: ['Te\u0001a'] } }],
    ['product names that are one text, not a list', { products: { ...row, name: 'T' } }],
    ['an in-stock mark that is not yes or no', { products: { ...row, inStock: ['yes'] } }],
    ['FAQs as a list of rows', { faqs: [{ question: 'Why?', answer: 'Because.' }] }],
    ['FAQ lists of different lengths', { faqs: { question: ['Why?'], answer: [] } }],
    ['a FAQ answer that is a number', { faqs: { question: ['Why?'], answer: [42] } }],
    ['contact as one text', { contact: '(555) 010-0199' }],
    ['a contact method that is a number', { contact: { phone: 5550100199, email: '', address: '' } }],
    ['policies without one of the three', { policies: { shipping: '', returns: '' } }],
    ['a store name that is a number', { name: 42 }],
    ['an accent colour that is a number', { accentColor: 0x2e8b57 }],
  ];

  it.each(refused)('refuses %s', async (_label, change) => {
    const storeId = await seedStore(env, 'owner-1');
    await assertFails(updateDoc(doc(owner, 'stores', storeId), { ...change, ...stamp }));
  });

  it('accepts one product and one FAQ', async () => {
    const storeId = await seedStore(env, 'owner-1');
    const change = { products: row, faqs: { question: ['Why?'], answer: ['Because.\nReally.'] } };
    await assertSucceeds(updateDoc(doc(owner, 'stores', storeId), { ...change, ...stamp }));
  });
});
