import { fallbackTags, MISSING_PRODUCT_MAX_CHARS } from './tagging';
import { TOPICS, type Product, type QuestionTags } from './types';

/** A model's reply, read: what the visitor sees and what the question is logged with. */
export interface ParsedAnswer {
  text: string;
  tags: QuestionTags;
  /** Did the store info cover the question. */
  answered: boolean;
}

/** Things a model writes in `missingProduct` when it means "nothing". */
const MEANS_NOTHING = new Set(['', 'null', 'none', 'n/a', 'na', 'nothing']);

/** The index of the `}` that closes the `{` at `start`, or -1. Braces inside JSON strings do not count. */
function closingBrace(text: string, start: number): number {
  let depth = 0;
  let inString = false;
  for (let index = start; index < text.length; index++) {
    const char = text[index];
    if (inString) {
      if (char === '\\') index++;
      else if (char === '"') inString = false;
    } else if (char === '"') inString = true;
    else if (char === '{') depth++;
    else if (char === '}' && --depth === 0) return index;
  }
  return -1;
}

/** Every `{ … }` whose braces balance, in the order they open (after a preamble, inside a code fence). */
function* balancedObjects(text: string): Generator<string> {
  for (let start = text.indexOf('{'); start !== -1; start = text.indexOf('{', start + 1)) {
    const end = closingBrace(text, start);
    if (end !== -1) yield text.slice(start, end + 1);
  }
}

/** `candidate` parsed as a JSON object, else null. */
function asObject(candidate: string): Record<string, unknown> | null {
  let value: unknown;
  try {
    value = JSON.parse(candidate);
  } catch {
    return null;
  }
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

/** `candidate` read as a reply: a JSON object with a non-empty answer, else null. */
function asReply(candidate: string): (Record<string, unknown> & { answer: string }) | null {
  const reply = asObject(candidate);
  if (reply === null) return null;
  return typeof reply.answer === 'string' && reply.answer.trim() !== '' ? { ...reply, answer: reply.answer } : null;
}

/**
 * The reply's JSON object: the first balanced `{ … }` that is one, else null.
 * Not simply the first balanced pair: prose before the object can hold braces
 * of its own ("use {curly} braces"), and taking those as the object showed the
 * visitor the whole raw reply, JSON and all.
 */
function replyObject(raw: string): (Record<string, unknown> & { answer: string }) | null {
  for (const candidate of balancedObjects(raw)) {
    const reply = asReply(candidate);
    if (reply !== null) return reply;
  }
  return null;
}

/** Does the reply hold a JSON object at all: showing it would show the visitor raw JSON. */
function holdsJsonObject(raw: string): boolean {
  for (const candidate of balancedObjects(raw)) if (asObject(candidate) !== null) return true;
  return false;
}

/** The catalog's own spelling of each name the model gave; anything that is not a catalog product is dropped. */
function catalogNames(given: unknown[], catalog: readonly Product[]): string[] {
  const byLowerName = new Map(
    catalog.filter((product) => product.name.trim() !== '').map((product) => [product.name.trim().toLowerCase(), product.name]),
  );
  const names = given.flatMap((name) => {
    const known = typeof name === 'string' ? byLowerName.get(name.trim().toLowerCase()) : undefined;
    return known === undefined ? [] : [known];
  });
  return [...new Set(names)];
}

function missingProductOf(given: unknown, catalog: readonly Product[]): string | null {
  if (typeof given !== 'string') return null;
  const wanted = given.trim().replace(/\s+/g, ' ');
  if (MEANS_NOTHING.has(wanted.toLowerCase())) return null;
  if (catalogNames([wanted], catalog).length > 0) return null;
  return wanted.slice(0, MISSING_PRODUCT_MAX_CHARS).trim();
}

/**
 * Reads a model's reply. It takes the first balanced `{ … }` in the text that
 * parses as a JSON object with an answer in it, skipping braces in prose before
 * it. When the reply holds JSON objects but none has an answer (an empty or
 * missing `answer`), the text is empty, so the caller falls back to basic mode
 * rather than show the visitor raw JSON. When it holds no JSON object, the
 * whole reply is the answer and the tags are worked out from the question
 * (`fallbackTags`), with `answered` true. In a reply that does parse, a tag of
 * the wrong shape is replaced by the worked-out one, `products` keeps catalog
 * names only, and `missingProduct` is never a catalog product.
 */
export function parseAnswer(raw: string, question: string, catalog: readonly Product[]): ParsedAnswer {
  const worked = fallbackTags(question, catalog);
  const reply = replyObject(raw);
  if (reply === null) {
    if (holdsJsonObject(raw)) return { text: '', tags: worked, answered: false };
    return { text: raw.trim(), tags: worked, answered: true };
  }

  const topic = TOPICS.find((known) => known === reply.topic);
  return {
    text: reply.answer.trim(),
    tags: {
      topic: topic ?? worked.topic,
      products: Array.isArray(reply.products) ? catalogNames(reply.products, catalog) : worked.products,
      missingProduct: missingProductOf(reply.missingProduct, catalog),
    },
    answered: typeof reply.answered === 'boolean' ? reply.answered : true,
  };
}
