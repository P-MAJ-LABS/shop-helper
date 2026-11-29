import { STORE_LIMITS } from './storeSchema';
import type { Product, QuestionTags, Topic } from './types';
import { keywordsOf, wordsOf } from './words';

/** A product a visitor wanted is named like a catalog product, so it gets the same limit. */
export const MISSING_PRODUCT_MAX_CHARS = STORE_LIMITS.productName;

/**
 * Words and phrases that give a question its topic. The first topic with a
 * hit wins, so the order settles questions that touch two: "What is your
 * return policy?" is about returns, "How much is the whey protein?" about
 * pricing.
 */
const TOPIC_KEYWORDS: readonly (readonly [Topic, readonly string[]])[] = [
  ['shipping', ['shipping', 'ship', 'shipped', 'deliver', 'delivery', 'delivered', 'postage', 'courier', 'tracking']],
  ['returns', ['return', 'returned', 'returning', 'refund', 'refunded', 'exchange', 'money back', 'send back']],
  [
    'hours',
    [
      'hours', 'open', 'opening', 'close', 'closed', 'closing', 'what time', 'weekend', 'holiday',
      'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday',
    ],
  ],
  [
    'pricing',
    ['price', 'priced', 'pricing', 'cost', 'how much', 'discount', 'coupon', 'sale', 'deal', 'promo', 'cheap', 'cheaper', 'expensive'],
  ],
  ['contact', ['contact', 'phone', 'call', 'email', 'address', 'located', 'location', 'directions', 'where are you', 'reach']],
  ['policy', ['policy', 'warranty', 'guarantee', 'privacy', 'terms', 'loyalty', 'rewards', 'membership', 'gift card']],
  [
    'product',
    ['product', 'item', 'stock', 'available', 'sell', 'carry', 'do you have', 'flavor', 'flavour', 'ingredient', 'size', 'brand'],
  ],
];

const TOPIC_PHRASES = TOPIC_KEYWORDS.map(([topic, keywords]) => [topic, keywords.map(wordsOf)] as const);

function hasPhrase(words: readonly string[], phrase: readonly string[]): boolean {
  for (let start = 0; start + phrase.length <= words.length; start++) {
    if (phrase.every((word, offset) => words[start + offset] === word)) return true;
  }
  return false;
}

/**
 * The catalog products a question mentions, in catalog order. A visitor
 * rarely types a whole name, so a product counts when the question has at
 * least half of the words of its name: "the whey protein" is Whey Protein
 * Vanilla and "creatine" is Creatine Monohydrate, but "protein" alone is not.
 */
export function mentionedProducts(question: string, catalog: readonly Product[]): Product[] {
  const asked = new Set(keywordsOf(question));
  return catalog.filter((product) => {
    const nameWords = [...new Set(keywordsOf(product.name))];
    const found = nameWords.filter((word) => asked.has(word)).length;
    return found > 0 && found * 2 >= nameWords.length;
  });
}

function topicOf(question: string, mentionsProduct: boolean): Topic {
  const words = wordsOf(question);
  const hit = TOPIC_PHRASES.find(([, phrases]) => phrases.some((phrase) => hasPhrase(words, phrase)));
  if (hit) return hit[0];
  return mentionsProduct ? 'product' : 'other';
}

/**
 * Tags worked out from the question alone, with no AI: used in basic mode and
 * when a model's reply is not the JSON it was asked for. The same question
 * and catalog always give the same tags. It never guesses a missing product.
 */
export function fallbackTags(question: string, catalog: readonly Product[]): QuestionTags {
  const products = [...new Set(mentionedProducts(question, catalog).map((product) => product.name))];
  return { topic: topicOf(question, products.length > 0), products, missingProduct: null };
}
