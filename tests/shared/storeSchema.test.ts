import { describe, expect, it } from 'vitest';
import { demoStoreProfile, STORE_FIXTURES } from '../../src/shared/fixtures';
import {
  DEFAULT_ACCENT_COLOR,
  emptyStoreProfile,
  isHexColor,
  STORE_LIMITS,
  validateMonthlyBudget,
  validateStoreProfile,
} from '../../src/shared/storeSchema';

const valid = STORE_FIXTURES.filter((fixture) => fixture.invalidField === null);
const invalid = STORE_FIXTURES.filter((fixture) => fixture.invalidField !== null);

describe('validateStoreProfile on the shared fixtures', () => {
  it('has fixtures of both kinds', () => {
    expect(valid.length).toBeGreaterThan(0);
    expect(invalid.length).toBeGreaterThan(0);
  });

  it.each(valid)('accepts $label', ({ profile }) => {
    expect(validateStoreProfile(profile)).toEqual([]);
  });

  it.each(invalid)('rejects $label, naming $invalidField and nothing else', ({ profile, invalidField }) => {
    const issues = validateStoreProfile(profile);
    expect(issues.map((issue) => issue.field)).toEqual([invalidField]);
    expect(issues[0].message).not.toBe('');
  });
});

describe('what the owner is told', () => {
  it('names the store name when it is missing', () => {
    const profile = demoStoreProfile();
    profile.name = '';
    expect(validateStoreProfile(profile)).toEqual([{ field: 'name', message: 'Store name is required.' }]);
  });

  it('names contact when there is no contact method', () => {
    const profile = demoStoreProfile();
    profile.contact = { phone: '', email: '', address: '' };
    expect(validateStoreProfile(profile)).toEqual([
      { field: 'contact', message: 'Contact needs at least one of phone, email or address.' },
    ]);
  });

  it('names a field over its limit, with its length and the limit', () => {
    const profile = demoStoreProfile();
    profile.greeting = 'x'.repeat(STORE_LIMITS.greeting + 5);
    expect(validateStoreProfile(profile)).toEqual([
      { field: 'greeting', message: 'Greeting is too long: 155 characters, and the limit is 150.' },
    ]);
  });

  it('names the row of a list entry over its limit, counting from 1', () => {
    const profile = demoStoreProfile();
    profile.products[2].price = 'x'.repeat(STORE_LIMITS.productPrice + 1);
    profile.faqs[0].answer = 'x'.repeat(STORE_LIMITS.faqAnswer + 1);
    expect(validateStoreProfile(profile).map((issue) => issue.message)).toEqual([
      'Product 3 price is too long: 31 characters, and the limit is 30.',
      'FAQ 1 answer is too long: 401 characters, and the limit is 400.',
    ]);
  });

  it('names the accent colour when it is not a hex colour', () => {
    const profile = demoStoreProfile();
    profile.accentColor = 'green';
    expect(validateStoreProfile(profile)).toEqual([
      { field: 'accentColor', message: 'Accent colour must be a hex colour such as #2E8B57.' },
    ]);
  });

  it('reports everything wrong at once, in the order of the editor', () => {
    const profile = demoStoreProfile();
    profile.name = '';
    profile.contact = { phone: '', email: '', address: '' };
    profile.hours = 'x'.repeat(STORE_LIMITS.hours + 1);
    profile.accentColor = 'nope';
    expect(validateStoreProfile(profile).map((issue) => issue.field)).toEqual(['name', 'hours', 'contact', 'accentColor']);
  });
});

describe('emptyStoreProfile', () => {
  it('is the blank profile of a new store: default accent, and only a name and a contact method to fill in', () => {
    const profile = emptyStoreProfile();
    expect(profile.accentColor).toBe(DEFAULT_ACCENT_COLOR);
    expect(profile.products).toEqual([]);
    expect(profile.faqs).toEqual([]);
    expect(validateStoreProfile(profile).map((issue) => issue.field)).toEqual(['name', 'contact']);
  });

  it('hands out a fresh object each time', () => {
    emptyStoreProfile().products.push({ name: 'Thing', price: '', description: '', inStock: true });
    expect(emptyStoreProfile().products).toEqual([]);
  });
});

describe('isHexColor', () => {
  it.each(['#2E8B57', '#2e8b57', '#000000', '#FFFFFF'])('accepts %j', (colour) => {
    expect(isHexColor(colour)).toBe(true);
  });

  it.each(['', '#FFF', '2E8B57', '#2E8B5G', '#2E8B57FF', 'red', '#2E8B57\n'])('rejects %j', (colour) => {
    expect(isHexColor(colour)).toBe(false);
  });
});

describe('validateMonthlyBudget', () => {
  it.each([0, 1, 300, 100_000])('accepts %j', (budget) => {
    expect(validateMonthlyBudget(budget)).toEqual([]);
  });

  it.each([-1, 1.5, 100_001, Number.NaN, Number.POSITIVE_INFINITY])('rejects %j, naming the budget', (budget) => {
    expect(validateMonthlyBudget(budget)).toEqual([
      { field: 'monthlyCloudBudget', message: 'Monthly cloud budget must be a whole number from 0 to 100000.' },
    ]);
  });
});
