import { assertFails, assertSucceeds, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import type { Firestore } from 'firebase/firestore';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { saveMonthlyBudget, saveStoreProfile } from '../../src/data/owner';
import { demoStoreProfile, STORE_FIXTURES } from '../../src/shared/fixtures';
import { STORE_LIMITS, validateMonthlyBudget, validateStoreProfile } from '../../src/shared/storeSchema';
import type { StoreProfile } from '../../src/shared/types';
import { ownerDb, seedStore, startRulesEnvironment } from '../emulator';

/**
 * The client's validation and the rules are two copies of the same limits.
 * Each profile here is given to both, and they must say the same thing.
 */

let env: RulesTestEnvironment;
let owner: Firestore;

beforeAll(async () => {
  env = await startRulesEnvironment();
  owner = ownerDb(env, 'owner-1');
});

afterAll(() => env.cleanup());

/** Saves the profile the way the dashboard does; true when the rules took it. */
async function rulesAccept(profile: StoreProfile): Promise<boolean> {
  const storeId = await seedStore(env, 'owner-1');
  const save = saveStoreProfile(owner, storeId, profile);
  return save.then(
    () => true,
    async () => {
      // Refused by the rules, and not failed for some other reason.
      await assertFails(save);
      return false;
    },
  );
}

const clientAccepts = (profile: StoreProfile) => validateStoreProfile(profile).length === 0;

describe('the shared store fixtures', () => {
  it.each(STORE_FIXTURES.filter((fixture) => fixture.invalidField === null))(
    'client validation and the rules both accept $label',
    async ({ profile }) => {
      expect(clientAccepts(profile)).toBe(true);
      expect(await rulesAccept(profile)).toBe(true);
    },
  );

  it.each(STORE_FIXTURES.filter((fixture) => fixture.invalidField !== null))(
    'client validation and the rules both refuse $label',
    async ({ profile }) => {
      expect(clientAccepts(profile)).toBe(false);
      expect(await rulesAccept(profile)).toBe(false);
    },
  );
});

/** Text the two copies could count or read differently: characters outside the basic plane, and kinds of white space. */
const L = STORE_LIMITS;
const emoji = (length: number) => '😀'.repeat(length / 2);
const JS_WHITE_SPACE = '\t\n\u000b\u000c\r \u00a0\u1680\u2000\u200a\u2028\u2029\u202f\u205f\u3000\ufeff';
const edges: [string, boolean, (profile: StoreProfile) => void][] = [
  ['a store name of emoji at its limit', true, (p) => void (p.name = emoji(L.name))],
  ['a store name of emoji one pair over its limit', false, (p) => void (p.name = emoji(L.name + 2))],
  ['a product name of emoji at its limit', true, (p) => void (p.products[1].name = emoji(L.productName))],
  ['a product name of emoji one pair over its limit', false, (p) => void (p.products[1].name = emoji(L.productName + 2))],
  ['a FAQ answer of emoji at its limit', true, (p) => void (p.faqs[2].answer = emoji(L.faqAnswer))],
  ['a FAQ answer of emoji one pair over its limit', false, (p) => void (p.faqs[2].answer = emoji(L.faqAnswer + 2))],
  ['accented and dashed text at its limit', true, (p) => void (p.products[0].price = 'é–'.repeat(L.productPrice / 2))],
  ['accented text over its limit', false, (p) => void (p.products[0].price = 'é'.repeat(L.productPrice + 1))],
  ['a FAQ answer over several lines', true, (p) => void (p.faqs[0].answer = 'Yes.\nOver $50.\r\n\nAlways.')],
  ['a product description of line breaks at its limit', true, (p) => void (p.products[2].description = '\n'.repeat(L.productDescription))],
  ['a product description of line breaks over its limit', false, (p) => void (p.products[2].description = '\n'.repeat(L.productDescription + 1))],
  ['blank rows in both lists', true, (p) => {
    p.products = [{ name: '', price: '', description: '', inStock: false }, ...p.products, { name: '', price: '', description: '', inStock: true }];
    p.faqs = [{ question: '', answer: '' }, { question: '', answer: '' }];
  }],
  ['a store name of every kind of white space', false, (p) => void (p.name = JS_WHITE_SPACE)],
  ['a store name with white space around it', true, (p) => void (p.name = ` \u00a0Sunrise\u3000`)],
  ['contact methods of every kind of white space', false, (p) => void (p.contact = { phone: JS_WHITE_SPACE, email: '\u00a0', address: '\ufeff' })],
  ['a zero-width space as the store name', true, (p) => void (p.name = '\u200b')],
  ['an accent colour followed by a line break', false, (p) => void (p.accentColor = '#2E8B57\n')],
  ['an accent colour in mixed case', true, (p) => void (p.accentColor = '#aB12eF')],
];

describe('text the two copies could read differently', () => {
  it.each(edges)('client validation and the rules agree on %s', async (_label, valid, change) => {
    const profile = demoStoreProfile();
    change(profile);
    expect(clientAccepts(profile)).toBe(valid);
    expect(await rulesAccept(profile)).toBe(valid);
  });
});

describe('the monthly budget', () => {
  it.each([0, 1, 300, 100_000, -1, 1.5, 100_001, Number.NaN, Number.POSITIVE_INFINITY])(
    'client validation and the rules agree on %j',
    async (budget) => {
      const storeId = await seedStore(env, 'owner-1');
      const save = saveMonthlyBudget(owner, storeId, budget);
      if (validateMonthlyBudget(budget).length === 0) await assertSucceeds(save);
      else await assertFails(save);
    },
  );
});
