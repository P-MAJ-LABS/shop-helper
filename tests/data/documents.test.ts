import { describe, expect, it } from 'vitest';
import { fromStoredQuestion, oldestKeptQuestionTime, questionDocument, QUESTION_KEEP_DAYS } from '../../src/data/questionEntry';
import { fromStoredStore, toStoredProfile } from '../../src/data/storeDocument';
import { demoStoreProfile, STORE_FIXTURES } from '../../src/shared/fixtures';
import { emptyStoreProfile } from '../../src/shared/storeSchema';
import { QUESTION } from '../emulator';

const DAY_MS = 24 * 60 * 60 * 1000;

describe('a store profile as Firestore holds it', () => {
  it('holds products and FAQs as one list per field, in row order', () => {
    const stored = toStoredProfile(demoStoreProfile());
    expect(stored.products).toEqual({
      name: ['Whey Protein Vanilla', 'Creatine Monohydrate', 'Berry Blast Pre-Workout', 'Daily Multivitamin'],
      price: ['$39.99', '$24.99', '$34.99', '$19.99'],
      description: ['', '', '', ''],
      inStock: [true, true, false, true],
    });
    expect(stored.faqs.question).toEqual(['Do you offer free shipping?', 'What is your return policy?', 'Do you have a loyalty program?']);
    expect(stored.faqs.answer).toHaveLength(3);
  });

  it('has exactly the profile fields, whatever else the object it was given carries', () => {
    const profile = { ...demoStoreProfile(), ownerUid: 'someone', extra: 1 };
    profile.products[0] = { ...profile.products[0], sku: 'W-1' } as (typeof profile.products)[number];
    const stored = toStoredProfile(profile);
    expect(Object.keys(stored).sort()).toEqual(
      ['accentColor', 'contact', 'description', 'faqs', 'greeting', 'hours', 'name', 'policies', 'products'],
    );
    expect(Object.keys(stored.products).sort()).toEqual(['description', 'inStock', 'name', 'price']);
  });

  it.each(STORE_FIXTURES)('reads $label back as it was', ({ profile }) => {
    const store = fromStoredStore('store-1', { ...toStoredProfile(profile), ownerUid: 'owner-1', monthlyCloudBudget: 7 });
    expect(store).toEqual({ id: 'store-1', ownerUid: 'owner-1', profile, monthlyCloudBudget: 7 });
  });

  it('reads the empty profile back as it was', () => {
    const store = fromStoredStore('store-1', { ...toStoredProfile(emptyStoreProfile()), ownerUid: 'owner-1', monthlyCloudBudget: 300 });
    expect(store.profile).toEqual(emptyStoreProfile());
  });
});

describe('a question log entry', () => {
  const now = new Date('2026-11-28T12:00:00.000Z');

  it('has exactly the eight fields and expires 90 days after it was asked', () => {
    const entry = questionDocument({ ...QUESTION, visitorId: 'abc' } as typeof QUESTION, now);
    expect(entry).toEqual({
      question: 'Do you sell ashwagandha?',
      topic: 'product',
      products: ['Whey Protein Vanilla'],
      missingProduct: 'ashwagandha',
      answered: false,
      engine: 'device',
      createdAt: now,
      expireAt: new Date('2027-02-26T12:00:00.000Z'),
    });
  });

  it('reads back as the record it was made from', () => {
    const { createdAt, ...fields } = questionDocument(QUESTION, now);
    const time = { toDate: () => createdAt };
    expect(fromStoredQuestion('q-1', { ...fields, createdAt: time, expireAt: time })).toEqual({ id: 'q-1', ...QUESTION, createdAt: now });
  });

  it('is shown for 90 days', () => {
    expect(QUESTION_KEEP_DAYS).toBe(90);
    expect(oldestKeptQuestionTime(now).getTime()).toBe(now.getTime() - 90 * DAY_MS);
  });
});
