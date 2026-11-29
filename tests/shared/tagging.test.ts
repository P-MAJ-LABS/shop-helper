import { describe, expect, it } from 'vitest';
import { demoStoreProfile } from '../../src/shared/fixtures';
import { fallbackTags, mentionedProducts } from '../../src/shared/tagging';
import { keywordsOf, wordsOf } from '../../src/shared/words';

const catalog = demoStoreProfile().products;

describe('wordsOf and keywordsOf', () => {
  it('lower-cases, drops punctuation and folds plurals', () => {
    expect(wordsOf("What's your RETURN policy, and the policies' hours??")).toEqual([
      'what', 'your', 'return', 'policy', 'and', 'the', 'policy', 'hour',
    ]);
  });

  it('keeps only the words that carry meaning', () => {
    expect(keywordsOf('Do you offer FREE shipping??')).toEqual(['free', 'shipping']);
    expect(keywordsOf('What are your hours?')).toEqual(['hour']);
    expect(keywordsOf('?!')).toEqual([]);
  });
});

describe('mentionedProducts', () => {
  it.each([
    ['How much is the whey protein?', ['Whey Protein Vanilla']],
    ['Is the creatine in stock?', ['Creatine Monohydrate']],
    ['WHEY PROTEIN VANILLA!!', ['Whey Protein Vanilla']],
    ['is the pre-workout back yet', ['Berry Blast Pre-Workout']],
    ['the multivitamin and creatine please', ['Creatine Monohydrate', 'Daily Multivitamin']],
    ['Do you have protein bars?', []],
    ['Do you sell ashwagandha?', []],
    ['', []],
  ])('%j mentions %j', (question, names) => {
    expect(mentionedProducts(question, catalog).map((product) => product.name)).toEqual(names);
  });
});

describe('fallbackTags', () => {
  it.each([
    ['Do you offer free shipping?', 'shipping'],
    ['do you offer free shipping', 'shipping'],
    ['Do you offer FREE shipping??', 'shipping'],
    ['Do you sell ashwagandha?', 'product'],
    ['Do you carry magnesium glycinate?', 'product'],
    ['Do you offer student discounts?', 'pricing'],
    ['What are your hours?', 'hours'],
    ['How much is the whey protein?', 'pricing'],
    ['What is your return policy?', 'returns'],
    ['Is the creatine in stock?', 'product'],
    ['Are you open on Sunday?', 'hours'],
    ['Where are you located?', 'contact'],
    ['Do you have a loyalty program?', 'policy'],
    ['Tell me about the whey protein', 'product'],
    ['Hello there', 'other'],
    ['', 'other'],
  ] as const)('gives %j the topic %s', (question, topic) => {
    expect(fallbackTags(question, catalog).topic).toBe(topic);
  });

  it('lists the catalog products the question mentions, by their catalog names', () => {
    expect(fallbackTags('How much is the whey protein?', catalog)).toEqual({
      topic: 'pricing',
      products: ['Whey Protein Vanilla'],
      missingProduct: null,
    });
  });

  it('never guesses a missing product', () => {
    expect(fallbackTags('Do you sell ashwagandha?', catalog)).toEqual({ topic: 'product', products: [], missingProduct: null });
  });

  it('names a product once when the catalog lists it twice', () => {
    const twice = [catalog[1], catalog[1]];
    expect(fallbackTags('creatine?', twice).products).toEqual(['Creatine Monohydrate']);
  });

  it('gives the same tags every time for the same question and catalog', () => {
    const question = 'Can I return the creatine if it ships late?';
    expect(fallbackTags(question, catalog)).toEqual(fallbackTags(question, demoStoreProfile().products));
    expect(fallbackTags(question, catalog)).toEqual({ topic: 'shipping', products: ['Creatine Monohydrate'], missingProduct: null });
  });
});
