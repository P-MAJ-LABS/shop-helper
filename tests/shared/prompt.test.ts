import { describe, expect, it } from 'vitest';
import { demoStoreProfile } from '../../src/shared/fixtures';
import { buildPrompt, HISTORY_TURNS_IN_PROMPT } from '../../src/shared/prompt';
import { emptyStoreProfile } from '../../src/shared/storeSchema';
import { TOPICS, type ChatTurn } from '../../src/shared/types';

const store = demoStoreProfile();
const { system, user } = buildPrompt(store, [], 'Do you sell ashwagandha?');

describe('the store info in the prompt', () => {
  it.each([
    'You are the website helper for Sunrise Nutrition.',
    'Name: Sunrise Nutrition',
    'Hours: Mon–Sat 9am–7pm, Sun 11am–5pm',
    'Phone: (555) 010-0199',
    'Email: hello@sunrisenutrition.test',
    'Address: 123 Main St, Springfield',
    '- Whey Protein Vanilla | price: $39.99 | in stock',
    '- Creatine Monohydrate | price: $24.99 | in stock',
    '- Berry Blast Pre-Workout | price: $34.99 | out of stock',
    '- Daily Multivitamin | price: $19.99 | in stock',
    'Q: Do you offer free shipping?\nA: Yes, shipping is free on orders over $50.',
    'Q: What is your return policy?\nA: Unopened items can be returned within 30 days for a full refund.',
    'Q: Do you have a loyalty program?\nA: Yes, you earn 1 point per dollar and get $5 off for every 100 points.',
    'Shipping: Shipping is free on orders over $50.',
    'Returns: Unopened items can be returned within 30 days for a full refund.',
  ])('carries %j', (text) => {
    expect(system).toContain(text);
  });

  it('carries a product description and the store description when there are any', () => {
    const described = demoStoreProfile();
    described.description = 'Supplements for everyday athletes.';
    described.products[0].description = '2 lb tub, 30 servings';
    const prompt = buildPrompt(described, [], 'hi').system;
    expect(prompt).toContain('About: Supplements for everyday athletes.');
    expect(prompt).toContain('- Whey Protein Vanilla | price: $39.99 | in stock | 2 lb tub, 30 servings');
  });

  it('says what is not given rather than leaving a gap, and skips rows left blank', () => {
    const sparse = emptyStoreProfile();
    sparse.products = [{ name: ' ', price: '$5', description: '', inStock: true }];
    sparse.faqs = [{ question: 'Why?', answer: '' }];
    const prompt = buildPrompt(sparse, [], 'hi').system;
    expect(prompt).toContain('You are the website helper for this shop.');
    expect(prompt).toContain('Hours: (not given)');
    expect(prompt).toContain('Shipping: (not given)');
    expect(prompt).toContain('(no products listed)');
    expect(prompt).toContain('(no FAQs listed)');
    expect(prompt).not.toContain('$5');
    expect(prompt).not.toContain('Why?');
  });
});

describe('the instructions in the prompt', () => {
  it('asks for the one JSON object, with every field and every topic', () => {
    expect(system).toContain('Reply with one JSON object and nothing else');
    expect(system).toContain(
      '{"answer": string, "topic": "hours" | "shipping" | "returns" | "product" | "pricing" | "policy" | "contact" | "other", ' +
        '"products": string[], "missingProduct": string | null, "answered": boolean}',
    );
    for (const topic of TOPICS) expect(system).toContain(`"${topic}"`);
  });

  it('forbids inventing anything and limits the answer to the store info', () => {
    expect(system).toContain('Answer only from the STORE INFO below.');
    expect(system).toContain('Never invent products, prices, stock, hours or policies.');
  });

  it('tells the helper to say so and point to the contact details when the store info does not cover the question', () => {
    expect(system).toContain("say plainly that you don't have that information");
    expect(system).toContain("point the visitor to the shop's contact details");
    expect(system).toContain('set "answered" to false');
  });

  it('forbids medical advice and suggests a doctor or pharmacist', () => {
    expect(system).toContain('Never give medical advice.');
    expect(system).toContain('Suggest asking a doctor or pharmacist instead.');
  });

  it('keeps the instructions for every store, not only the supplement demo', () => {
    const other = emptyStoreProfile();
    other.name = 'Corner Books';
    const prompt = buildPrompt(other, [], 'hi').system;
    expect(prompt).toContain('Never give medical advice.');
    expect(prompt).toContain('Never invent products, prices, stock, hours or policies.');
  });
});

describe('the question and the conversation', () => {
  it('is only the question when there is no conversation yet', () => {
    expect(user).toBe("Visitor's question: Do you sell ashwagandha?");
  });

  it('keeps the visitor’s words out of the system text', () => {
    expect(system).not.toContain('ashwagandha?');
  });

  it('carries the latest messages of the conversation, labeled, and leaves older ones out', () => {
    const history: ChatTurn[] = Array.from({ length: 8 }, (_unused, index) => ({
      role: index % 2 === 0 ? 'visitor' : 'helper',
      text: `message-${index + 1}`,
    }));
    const prompt = buildPrompt(store, history, 'And the price?').user;
    expect(HISTORY_TURNS_IN_PROMPT).toBe(6);
    expect(prompt).toBe(
      [
        'Conversation so far:',
        'Visitor: message-3',
        'Helper: message-4',
        'Visitor: message-5',
        'Helper: message-6',
        'Visitor: message-7',
        'Helper: message-8',
        '',
        "Visitor's question: And the price?",
      ].join('\n'),
    );
  });
});
