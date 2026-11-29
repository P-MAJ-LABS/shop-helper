import { describe, expect, it } from 'vitest';
import { demoStoreProfile } from '../../src/shared/fixtures';
import { parseAnswer } from '../../src/shared/parseAnswer';
import { fallbackTags } from '../../src/shared/tagging';

const catalog = demoStoreProfile().products;

const reply = (fields: Record<string, unknown>) =>
  JSON.stringify({ answer: 'It is $39.99.', topic: 'pricing', products: [], missingProduct: null, answered: true, ...fields });

describe('parseAnswer on a reply in the asked-for format', () => {
  it('reads the answer, the tags and the answered flag', () => {
    const raw = reply({ products: ['Whey Protein Vanilla'] });
    expect(parseAnswer(raw, 'How much is the whey protein?', catalog)).toEqual({
      text: 'It is $39.99.',
      tags: { topic: 'pricing', products: ['Whey Protein Vanilla'], missingProduct: null },
      answered: true,
    });
  });

  it('reads a missing product and an unanswered question', () => {
    const raw = reply({ answer: "I don't have that.", topic: 'product', missingProduct: ' ashwagandha ', answered: false });
    expect(parseAnswer(raw, 'Do you sell ashwagandha?', catalog)).toEqual({
      text: "I don't have that.",
      tags: { topic: 'product', products: [], missingProduct: 'ashwagandha' },
      answered: false,
    });
  });

  it('finds the object after a preamble and inside a code fence', () => {
    const raw = `Sure! Here is the answer:\n\`\`\`json\n${reply({})}\n\`\`\`\nHope that helps.`;
    expect(parseAnswer(raw, 'price?', catalog).text).toBe('It is $39.99.');
  });

  it('takes the first object when the reply holds two', () => {
    const raw = `${reply({ answer: 'First.' })} ${reply({ answer: 'Second.' })}`;
    expect(parseAnswer(raw, 'price?', catalog).text).toBe('First.');
  });

  it('is not fooled by braces and quotes inside the answer', () => {
    const answer = 'Use code {SAVE5} } at checkout, or say "hi }" {';
    expect(parseAnswer(reply({ answer }), 'any deals?', catalog).text).toBe(answer);
  });

  it('reads an object with objects nested in it', () => {
    const raw = reply({ extra: { deep: { deeper: '}' } } });
    expect(parseAnswer(raw, 'price?', catalog).text).toBe('It is $39.99.');
  });

  it('skips an opening brace that never closes and takes the first object that balances', () => {
    const raw = `{ ${reply({ answer: 'Balanced.' })}`;
    expect(parseAnswer(raw, 'price?', catalog).text).toBe('Balanced.');
  });

  // Braces in prose before the object balance too. Taking the first pair as
  // the object failed to parse, and the visitor was shown the raw reply.
  it('skips braces in prose before the object', () => {
    const raw = `Note: use {curly} braces. ${reply({ products: ['Whey Protein Vanilla'] })}`;
    expect(parseAnswer(raw, 'How much is the whey protein?', catalog)).toEqual({
      text: 'It is $39.99.',
      tags: { topic: 'pricing', products: ['Whey Protein Vanilla'], missingProduct: null },
      answered: true,
    });
  });

  it('skips a JSON object before the reply that has no answer in it', () => {
    const raw = `Context: {"store":"demo"} then ${reply({ answer: 'The reply.' })}`;
    expect(parseAnswer(raw, 'price?', catalog).text).toBe('The reply.');
  });

  it('skips prose braces that hold a quote before the object', () => {
    const raw = `He said {"hi} and left. ${reply({ answer: 'After the quote.' })}`;
    expect(parseAnswer(raw, 'price?', catalog).text).toBe('After the quote.');
  });
});

describe('parseAnswer keeps the tags honest', () => {
  it('keeps catalog names only, in the catalog’s own spelling, each once', () => {
    const raw = reply({ products: ['whey protein vanilla', 'Ashwagandha', ' Creatine Monohydrate ', 'WHEY PROTEIN VANILLA', 7, null] });
    expect(parseAnswer(raw, 'price?', catalog).tags.products).toEqual(['Whey Protein Vanilla', 'Creatine Monohydrate']);
  });

  it('works the products out from the question when the reply has no list', () => {
    const raw = reply({ products: 'Whey Protein Vanilla' });
    expect(parseAnswer(raw, 'Is the creatine in stock?', catalog).tags.products).toEqual(['Creatine Monohydrate']);
  });

  it('works the topic out from the question when the reply names one that does not exist', () => {
    expect(parseAnswer(reply({ topic: 'delivery' }), 'Do you offer free shipping?', catalog).tags.topic).toBe('shipping');
    expect(parseAnswer(reply({ topic: 5 }), 'Hello there', catalog).tags.topic).toBe('other');
  });

  it.each([null, undefined, '', '  ', 'null', 'None', 'N/A', 42, ['x']])('reads the missing product %j as none', (given) => {
    expect(parseAnswer(reply({ missingProduct: given }), 'price?', catalog).tags.missingProduct).toBeNull();
  });

  it('never calls a catalog product missing', () => {
    const raw = reply({ missingProduct: 'creatine monohydrate' });
    expect(parseAnswer(raw, 'creatine?', catalog).tags.missingProduct).toBeNull();
  });

  it('tidies and caps a missing product', () => {
    expect(parseAnswer(reply({ missingProduct: ' magnesium \n glycinate ' }), 'x', catalog).tags.missingProduct).toBe('magnesium glycinate');
    expect(parseAnswer(reply({ missingProduct: 'x'.repeat(80) }), 'x', catalog).tags.missingProduct).toBe('x'.repeat(60));
  });

  it('counts the question as answered unless the reply says false', () => {
    expect(parseAnswer(reply({ answered: 'no' }), 'price?', catalog).answered).toBe(true);
    expect(parseAnswer(reply({ answered: false }), 'price?', catalog).answered).toBe(false);
  });
});

describe('parseAnswer falls back to the raw text', () => {
  const question = 'How much is the whey protein?';
  const worked = fallbackTags(question, catalog);

  it.each([
    ['plain text', 'The whey protein is $39.99.'],
    ['a brace that never closes', '{"answer": "The whey protein is $39.99."'],
    ['an object that is not JSON', '{answer: The whey protein is $39.99.}'],
    ['braces in prose with no reply object after them', 'Use code {SAVE5} at checkout.'],
  ])('for %s', (_case, raw) => {
    expect(parseAnswer(raw, question, catalog)).toEqual({ text: raw, tags: worked, answered: true });
  });

  // Shown as it was, a JSON reply with no answer put raw JSON in front of the
  // visitor, labelled with the engine and logged as answered. An empty text
  // makes the router fall back to basic mode instead.
  it.each([
    ['an object without an answer', '{"topic": "pricing", "answered": true}'],
    ['an object with an empty answer', '{"answer": "", "topic": "pricing", "answered": true}'],
    ['an object with a blank answer', '{"answer": "  \\n ", "topic": "pricing"}'],
    ['an object whose answer is not text', '{"answer": 39.99}'],
    ['an object whose answer is null', '{"answer": null, "answered": true}'],
    ['an answerless object inside a code fence', 'Here you go:\n```json\n{"answer": "", "topic": "other"}\n```'],
    ['an answerless object after prose braces', 'Use {curly} braces. {"answer": ""}'],
  ])('gives no text, so basic mode answers, for %s', (_case, raw) => {
    expect(parseAnswer(raw, question, catalog)).toEqual({ text: '', tags: worked, answered: false });
  });

  it('uses the tags worked out from the question: catalog names, topic keywords, no missing product', () => {
    expect(worked).toEqual({ topic: 'pricing', products: ['Whey Protein Vanilla'], missingProduct: null });
  });

  it('trims the raw text', () => {
    expect(parseAnswer('\n  We open at 9.  \n', 'What are your hours?', catalog)).toEqual({
      text: 'We open at 9.',
      tags: { topic: 'hours', products: [], missingProduct: null },
      answered: true,
    });
  });

  it('gives the same result every time', () => {
    const raw = 'Sorry, something odd { happened';
    expect(parseAnswer(raw, question, catalog)).toEqual(parseAnswer(raw, question, catalog));
  });
});
