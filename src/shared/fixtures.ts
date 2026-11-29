import { STORE_LIMITS } from './storeSchema';
import type { StoreProfile } from './types';

/** The demo shop, Sunrise Nutrition: what the seed writes and what tests answer from. A fresh copy each call. */
export function demoStoreProfile(): StoreProfile {
  return {
    name: 'Sunrise Nutrition',
    description: '',
    hours: 'Mon–Sat 9am–7pm, Sun 11am–5pm',
    contact: { phone: '(555) 010-0199', email: 'hello@sunrisenutrition.test', address: '123 Main St, Springfield' },
    products: [
      { name: 'Whey Protein Vanilla', price: '$39.99', description: '', inStock: true },
      { name: 'Creatine Monohydrate', price: '$24.99', description: '', inStock: true },
      { name: 'Berry Blast Pre-Workout', price: '$34.99', description: '', inStock: false },
      { name: 'Daily Multivitamin', price: '$19.99', description: '', inStock: true },
    ],
    faqs: [
      { question: 'Do you offer free shipping?', answer: 'Yes, shipping is free on orders over $50.' },
      { question: 'What is your return policy?', answer: 'Unopened items can be returned within 30 days for a full refund.' },
      { question: 'Do you have a loyalty program?', answer: 'Yes, you earn 1 point per dollar and get $5 off for every 100 points.' },
    ],
    policies: {
      shipping: 'Shipping is free on orders over $50.',
      returns: 'Unopened items can be returned within 30 days for a full refund.',
      other: '',
    },
    accentColor: '#2E8B57',
    greeting: 'Hi! Ask me anything about Sunrise Nutrition.',
  };
}

/** A store profile and what validation must say about it: the client's validation and the Firestore rules are both fed these. */
export interface StoreFixture {
  label: string;
  profile: StoreProfile;
  /** The field validation must name, or null when the profile is valid. */
  invalidField: string | null;
}

function fixture(label: string, invalidField: string | null, change: (profile: StoreProfile) => void): StoreFixture {
  const profile = demoStoreProfile();
  change(profile);
  return { label, profile, invalidField };
}

const text = (length: number) => 'x'.repeat(length);
const rows = <Row extends object>(count: number, row: Row): Row[] => Array.from({ length: count }, () => ({ ...row }));

const L = STORE_LIMITS;
const product = { name: 'Thing', price: '$1', description: '', inStock: true };
const faq = { question: 'Why?', answer: 'Because.' };

const VALID: StoreFixture[] = [
  fixture('the demo shop', null, () => {}),
  fixture('every field exactly at its limit', null, (p) => {
    p.name = text(L.name);
    p.description = text(L.description);
    p.hours = text(L.hours);
    p.contact = { phone: text(L.phone), email: text(L.email), address: text(L.address) };
    p.products = rows(L.products, {
      name: text(L.productName),
      price: text(L.productPrice),
      description: text(L.productDescription),
      inStock: false,
    });
    p.faqs = rows(L.faqs, { question: text(L.faqQuestion), answer: text(L.faqAnswer) });
    p.policies = { shipping: text(L.policy), returns: text(L.policy), other: text(L.policy) };
    p.greeting = text(L.greeting);
  }),
  fixture('a phone number as the only contact method', null, (p) => {
    p.contact = { phone: '(555) 010-0199', email: '', address: '' };
  }),
  fixture('an email as the only contact method', null, (p) => {
    p.contact = { phone: '', email: 'hello@sunrisenutrition.test', address: '' };
  }),
  fixture('an address as the only contact method', null, (p) => {
    p.contact = { phone: '', email: '', address: '123 Main St, Springfield' };
  }),
  fixture('only a name and one contact method', null, (p) => {
    p.description = '';
    p.hours = '';
    p.contact = { phone: '', email: 'hello@sunrisenutrition.test', address: '' };
    p.products = [];
    p.faqs = [];
    p.policies = { shipping: '', returns: '', other: '' };
    p.greeting = '';
  }),
  fixture('an accent colour in lower case', null, (p) => {
    p.accentColor = '#1a2b3c';
  }),
];

const INVALID: StoreFixture[] = [
  fixture('no store name', 'name', (p) => {
    p.name = '';
  }),
  fixture('a store name of spaces only', 'name', (p) => {
    p.name = '   ';
  }),
  fixture('no contact method', 'contact', (p) => {
    p.contact = { phone: '', email: '', address: '' };
  }),
  fixture('contact methods of spaces only', 'contact', (p) => {
    p.contact = { phone: ' ', email: '  ', address: '   ' };
  }),
  fixture('a store name over its limit', 'name', (p) => {
    p.name = text(L.name + 1);
  }),
  fixture('a description over its limit', 'description', (p) => {
    p.description = text(L.description + 1);
  }),
  fixture('hours over their limit', 'hours', (p) => {
    p.hours = text(L.hours + 1);
  }),
  fixture('a phone number over its limit', 'contact.phone', (p) => {
    p.contact.phone = text(L.phone + 1);
  }),
  fixture('an email over its limit', 'contact.email', (p) => {
    p.contact.email = text(L.email + 1);
  }),
  fixture('an address over its limit', 'contact.address', (p) => {
    p.contact.address = text(L.address + 1);
  }),
  fixture('too many products', 'products', (p) => {
    p.products = rows(L.products + 1, product);
  }),
  fixture('a product name over its limit', 'products.1.name', (p) => {
    p.products[1].name = text(L.productName + 1);
  }),
  fixture('a product price over its limit', 'products.0.price', (p) => {
    p.products[0].price = text(L.productPrice + 1);
  }),
  fixture('a product description over its limit', 'products.3.description', (p) => {
    p.products[3].description = text(L.productDescription + 1);
  }),
  fixture('too many FAQs', 'faqs', (p) => {
    p.faqs = rows(L.faqs + 1, faq);
  }),
  fixture('a FAQ question over its limit', 'faqs.0.question', (p) => {
    p.faqs[0].question = text(L.faqQuestion + 1);
  }),
  fixture('a FAQ answer over its limit', 'faqs.2.answer', (p) => {
    p.faqs[2].answer = text(L.faqAnswer + 1);
  }),
  fixture('a shipping policy over its limit', 'policies.shipping', (p) => {
    p.policies.shipping = text(L.policy + 1);
  }),
  fixture('a returns policy over its limit', 'policies.returns', (p) => {
    p.policies.returns = text(L.policy + 1);
  }),
  fixture('other policies over their limit', 'policies.other', (p) => {
    p.policies.other = text(L.policy + 1);
  }),
  fixture('a greeting over its limit', 'greeting', (p) => {
    p.greeting = text(L.greeting + 1);
  }),
  ...['', 'green', '2E8B57', '#2E8B5', '#2E8B57F', '#2E8B57FF', '#FFF', '#GGGGGG', ' #2E8B57', 'rgb(46, 139, 87)'].map((colour) =>
    fixture(`the accent colour "${colour}"`, 'accentColor', (p) => {
      p.accentColor = colour;
    }),
  ),
];

/** Valid profiles first, then profiles with exactly one thing wrong. */
export const STORE_FIXTURES: readonly StoreFixture[] = [...VALID, ...INVALID];
