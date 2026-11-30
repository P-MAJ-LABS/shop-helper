import { describe, expect, it } from 'vitest';
import { demoStoreProfile } from '../../src/shared/fixtures';
import { buildPrompt, HISTORY_TURNS_IN_PROMPT, REPLY_SCHEMA } from '../../src/shared/prompt';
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
        '"products": string[], "missingProduct": string, "answered": boolean}',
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

  // Chrome's small on-device model answered "Do you deliver to Texas?" with
  // the free-shipping line, and treated "do you hate me" as a store question.
  it('tells the helper to say what is unknown before a related fact', () => {
    expect(system).toContain('Answer the exact question asked.');
    expect(system).toContain('first say what the info does not say, then give the related fact');
  });

  it('tells the helper to keep small talk short and not log it as unanswered', () => {
    expect(system).toContain('Greetings, thanks and small talk');
    expect(system).toContain('Set "topic" to "other" and "answered" to true.');
  });

  it('keeps the instructions for every store, not only the supplement demo', () => {
    const other = emptyStoreProfile();
    other.name = 'Corner Books';
    const prompt = buildPrompt(other, [], 'hi').system;
    expect(prompt).toContain('Never give medical advice.');
    expect(prompt).toContain('Never invent products, prices, stock, hours or policies.');
  });
});

/** Every `Reply: {...}` line in the prompt, parsed. */
function exampleReplies(text: string): Record<string, unknown>[] {
  return [...text.matchAll(/^Reply: (\{.*\})$/gm)].map((match) => JSON.parse(match[1]) as Record<string, unknown>);
}

describe('the worked examples in the prompt', () => {
  const replies = exampleReplies(system);

  it('comes after the store info', () => {
    expect(system.indexOf('EXAMPLES')).toBeGreaterThan(system.indexOf('END OF STORE INFO'));
  });

  it('gives four examples, each a reply in exactly the schema shape', () => {
    expect(replies).toHaveLength(4);
    for (const reply of replies) {
      expect(Object.keys(reply).sort()).toEqual([...REPLY_SCHEMA.required].sort());
      expect(TOPICS).toContain(reply.topic);
      expect(typeof reply.answer).toBe('string');
      expect(typeof reply.answered).toBe('boolean');
      expect(typeof reply.missingProduct).toBe('string');
    }
  });

  it("answers the first FAQ with the store's own answer and its catalog tags", () => {
    expect(system).toContain("Visitor's question: Do you offer free shipping?");
    expect(replies[0]).toMatchObject({ answer: 'Yes, shipping is free on orders over $50.', topic: 'shipping', answered: true });
  });

  it("shows a partly covered question saying what is unknown, then the store's real policy and contact", () => {
    const partial = replies.find((reply) => String(reply.answer).includes('Christmas'));
    expect(partial).toMatchObject({ topic: 'shipping', answered: false });
    expect(partial?.answer).toBe(
      "Our info doesn't say whether we deliver on Christmas Day. Shipping is free on orders over $50. " +
        'To check, please call (555) 010-0199 or email hello@sunrisenutrition.test.',
    );
  });

  it('shows a missing product with its name, and small talk answered briefly', () => {
    expect(replies.find((reply) => reply.missingProduct === 'gift cards')).toMatchObject({ topic: 'product', answered: false });
    expect(replies.at(-1)).toMatchObject({ answer: "Thank you! I'm happy to help with anything about Sunrise Nutrition.", answered: true });
  });

  it('uses only facts the store gave: no FAQ, shipping or contact means none in the examples', () => {
    const bare = emptyStoreProfile();
    bare.name = 'Corner Books';
    const prompt = buildPrompt(bare, [], 'hi').system;
    const bareReplies = exampleReplies(prompt);
    expect(bareReplies).toHaveLength(3);
    expect(bareReplies[0].answer).toBe("Our info doesn't say whether we deliver on Christmas Day. To check, please contact the shop.");
    expect(prompt).not.toContain('$50');
    expect(prompt).not.toContain('(555)');
  });

  it.each([
    ['a product name', (shop: ReturnType<typeof demoStoreProfile>) => { shop.products[0].name = 'Gift Card $25'; }],
    ['a FAQ answer', (shop: ReturnType<typeof demoStoreProfile>) => { shop.faqs[0].answer = 'Yes, and we sell gift cards too.'; }],
    ['a policy', (shop: ReturnType<typeof demoStoreProfile>) => { shop.policies.other = 'Gift cards never expire.'; }],
    ['the description', (shop: ReturnType<typeof demoStoreProfile>) => { shop.description = 'Supplements and gift cards.'; }],
  ])('leaves out the gift card example when %s mentions gift cards', (_where, mention) => {
    const giftShop = demoStoreProfile();
    mention(giftShop);
    expect(exampleReplies(buildPrompt(giftShop, [], 'hi').system).some((reply) => reply.missingProduct === 'gift cards')).toBe(false);
  });

  it('keeps each example on its two lines when a FAQ question holds a line break', () => {
    const shop = demoStoreProfile();
    shop.faqs[0].question = 'Do you offer\nfree shipping?';
    const prompt = buildPrompt(shop, [], 'hi').system;
    expect(prompt).toContain("Visitor's question: Do you offer free shipping?\nReply: {");
    expect(exampleReplies(prompt)).toHaveLength(4);
  });
});

describe('the reply schema the on-device model is held to', () => {
  it('requires every field, allows no others, and limits the topic to the known ones', () => {
    expect(REPLY_SCHEMA.required).toEqual(['answer', 'topic', 'products', 'missingProduct', 'answered']);
    expect(REPLY_SCHEMA.additionalProperties).toBe(false);
    expect(REPLY_SCHEMA.properties.topic.enum).toEqual([...TOPICS]);
  });
});

describe('the products a question names, next to the question', () => {
  // On device, "is there berry blast pre" got "I don't have that information":
  // the small model missed the product in the full catalog list.
  it.each(['is there berry blast pre', 'Is the Berry Blast Pre-Workout in stock?', 'berry blast?'])(
    'repeats the catalog line for %j right before the question',
    (question) => {
      const user = buildPrompt(demoStoreProfile(), [], question).user;
      const line = user.indexOf('- Berry Blast Pre-Workout | price: $34.99 | out of stock');
      expect(line).toBeGreaterThan(-1);
      expect(line).toBeLessThan(user.indexOf("Visitor's question:"));
    },
  );

  it('adds nothing for a question that names no product', () => {
    const user = buildPrompt(demoStoreProfile(), [], 'What are your hours?').user;
    expect(user).toBe("Visitor's question: What are your hours?");
  });

  it('adds nothing for a product the catalog does not have', () => {
    expect(buildPrompt(demoStoreProfile(), [], 'Do you sell ashwagandha?').user).not.toContain('Catalog products');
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
