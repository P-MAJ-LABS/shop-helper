import { describe, expect, it } from 'vitest';
import { basicAnswer, matchFaqs, MAX_FAQ_MATCHES, NOT_FOUND_TEXT } from '../../src/shared/faqMatch';
import { demoStoreProfile } from '../../src/shared/fixtures';

const store = demoStoreProfile();
const [shippingFaq, returnsFaq, loyaltyFaq] = store.faqs;

const CONTACT_AND_HOURS = [
  'Phone: (555) 010-0199',
  'Email: hello@sunrisenutrition.test',
  'Address: 123 Main St, Springfield',
  'Hours: Mon–Sat 9am–7pm, Sun 11am–5pm',
].join('\n');

describe('matchFaqs', () => {
  it.each([
    ['Do you offer free shipping?', shippingFaq],
    ['do you offer FREE shipping??', shippingFaq],
    ['What is your return policy?', returnsFaq],
    ['can i get refunds', returnsFaq],
    ['is there a loyalty program', loyaltyFaq],
  ])('finds the entry that shares words with %j', (question, faq) => {
    expect(matchFaqs(question, store.faqs)).toEqual([faq]);
  });

  it.each(['Do you sell ashwagandha?', 'What are your hours?', 'do you have any?', ''])('finds nothing for %j', (question) => {
    expect(matchFaqs(question, store.faqs)).toEqual([]);
  });

  it('returns at most 3 entries, most shared words first, ties in the owner’s order', () => {
    const faqs = [
      { question: 'Shipping cost?', answer: 'Flat rate.' },
      { question: 'International shipping?', answer: 'Worldwide.' },
      { question: 'Express shipping time?', answer: 'Two days.' },
      { question: 'Shipping to Canada?', answer: 'Of course.' },
      { question: 'Gift wrap?', answer: 'Free.' },
    ];
    const found = matchFaqs('How long does international express shipping take?', faqs);
    expect(MAX_FAQ_MATCHES).toBe(3);
    expect(found).toEqual([faqs[1], faqs[2], faqs[0]]);
  });

  it('counts a word once however often the question repeats it', () => {
    const faqs = [
      { question: 'Shipping?', answer: 'Free.' },
      { question: 'Shipping and returns?', answer: 'Both free.' },
    ];
    expect(matchFaqs('shipping shipping shipping returns', faqs)).toEqual([faqs[1], faqs[0]]);
  });

  it('matches on the words of the answer too', () => {
    expect(matchFaqs('how do points work', store.faqs)).toEqual([loyaltyFaq]);
  });

  it('skips an entry the owner left half filled in', () => {
    const faqs = [
      { question: 'Do you offer free shipping?', answer: '  ' },
      { question: '', answer: 'Shipping is free.' },
    ];
    expect(matchFaqs('free shipping', faqs)).toEqual([]);
  });
});

describe('basicAnswer', () => {
  it('shows the matching entry and ends with the contact details and hours', () => {
    expect(basicAnswer(store, 'Do you offer free shipping?')).toEqual({
      text: `Do you offer free shipping?\nYes, shipping is free on orders over $50.\n\n${CONTACT_AND_HOURS}`,
      answered: true,
    });
  });

  it('says it could not find anything when no entry matches, and still ends with the contact details and hours', () => {
    expect(basicAnswer(store, 'Do you sell ashwagandha?')).toEqual({
      text: `${NOT_FOUND_TEXT}\n\n${CONTACT_AND_HOURS}`,
      answered: false,
    });
    expect(NOT_FOUND_TEXT).toBe("I couldn't find that in this shop's info.");
  });

  // `answered` feeds Insights' "Couldn't answer". One shared word ("free" in
  // "free trial") marked the question answered, so the gap never showed.
  it.each([
    'Do you have a free trial?',
    'Do you offer free samples?',
    'Is shipping to Canada possible?',
    'Do you have a points program for kids?',
  ])('shows the closest entry but logs %j as not answered', (question) => {
    const result = basicAnswer(store, question);
    expect(result.text.startsWith(NOT_FOUND_TEXT)).toBe(false);
    expect(result.answered).toBe(false);
  });

  it.each(['Do you offer free shipping?', 'do you offer FREE shipping??', 'What is your return policy?', 'can i get refunds', 'is there a loyalty program'])(
    'logs %j as answered when one entry holds every word of it',
    (question) => {
      expect(basicAnswer(store, question).answered).toBe(true);
    },
  );

  it('logs a question with no meaningful words as not answered', () => {
    expect(basicAnswer(store, 'do you have any?').answered).toBe(false);
  });

  it('shows up to 3 entries', () => {
    const many = demoStoreProfile();
    many.faqs = ['one', 'two', 'three', 'four'].map((word) => ({ question: `Shipping ${word}?`, answer: `Answer ${word}.` }));
    const { text } = basicAnswer(many, 'shipping');
    expect(text).toContain('Answer one.');
    expect(text).toContain('Answer three.');
    expect(text).not.toContain('Answer four.');
    expect(text.endsWith(CONTACT_AND_HOURS)).toBe(true);
  });

  it('leaves out contact lines the store has not filled in', () => {
    const sparse = demoStoreProfile();
    sparse.contact = { phone: '', email: 'hello@sunrisenutrition.test', address: '' };
    sparse.hours = '';
    expect(basicAnswer(sparse, 'anything?').text).toBe(`${NOT_FOUND_TEXT}\n\nEmail: hello@sunrisenutrition.test`);
  });
});
