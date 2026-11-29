import { matchFaqs } from '../shared/faqMatch';
import { fallbackTags, mentionedProducts } from '../shared/tagging';
import type { Faq, Product, StoreProfile, Topic } from '../shared/types';
import { keywordsOf, wordsOf } from '../shared/words';
import { INFERENCE_SOURCE, type AiLegs, type DeviceAvailability, type LegReply, type LegRequest } from './legs';

/** How long the twin takes to answer, like a model would. */
export const TWIN_ANSWER_MS = 400;

/** How long `sh_cloud=slow` takes: past the router's 30 s limit. */
export const TWIN_SLOW_MS = 35_000;

export type TwinCloud = 'ok' | 'error' | 'slow';

/** The twin's controls, read from the host page's URL query. */
export interface TwinControls {
  device: DeviceAvailability;
  cloud: TwinCloud;
  deviceFails: boolean;
}

const DEVICE_VALUES: readonly DeviceAvailability[] = ['available', 'downloadable', 'downloading', 'unavailable'];
const CLOUD_VALUES: readonly TwinCloud[] = ['ok', 'error', 'slow'];

/** `sh_device`, `sh_cloud` and `sh_device_fail` from a URL query; a missing or unknown value is the default. */
export function readTwinControls(search: string): TwinControls {
  const query = new URLSearchParams(search);
  const value = (name: string) => (query.get(name) ?? '').trim().toLowerCase();
  return {
    device: DEVICE_VALUES.find((known) => known === value('sh_device')) ?? 'available',
    cloud: CLOUD_VALUES.find((known) => known === value('sh_cloud')) ?? 'ok',
    deviceFails: value('sh_device_fail') === '1',
  };
}

interface TwinReply {
  answer: string;
  topic: Topic;
  products: string[];
  missingProduct: string | null;
  answered: boolean;
}

/** "Do you sell / have / carry X": X as the visitor wrote it, or null. */
function askedForProduct(question: string): string | null {
  const match = /\bdo\s+you\s+(?:sell|have|carry|stock)\s+(?:any\s+|some\s+)?(.+?)\s*[?.!]*\s*$/i.exec(question.trim());
  return match ? match[1].trim() : null;
}

function contactLine(profile: StoreProfile): string {
  const ways = [profile.contact.phone, profile.contact.email, profile.contact.address].map((way) => way.trim()).filter(Boolean);
  return ways.length > 0 ? ways.join(', ') : 'the contact details on this page';
}

function notCovered(profile: StoreProfile, question: string, missingProduct: string | null): TwinReply {
  return {
    answer: `I don't have that in this shop's info — you can reach the shop at ${contactLine(profile)}.`,
    topic: missingProduct === null ? fallbackTags(question, profile.products).topic : 'product',
    products: [],
    missingProduct,
    answered: false,
  };
}

function aboutProduct(product: Product, question: string, profile: StoreProfile): TwinReply {
  const details = [`${product.name} is ${product.price.trim() || 'not priced in the shop info'}`];
  if (product.description.trim()) details.push(product.description.trim());
  details.push(product.inStock ? 'It is in stock.' : 'It is out of stock right now.');
  const topic = fallbackTags(question, profile.products).topic;
  return { answer: `${details.join('. ')}`, topic, products: [product.name], missingProduct: null, answered: true };
}

const FIELD_KEYWORDS: readonly (readonly [Topic, readonly string[], (profile: StoreProfile) => string])[] = [
  ['hours', ['hour', 'open', 'close', 'closed'], (profile) => profile.hours],
  ['shipping', ['shipping', 'ship', 'deliver', 'delivery'], (profile) => profile.policies.shipping],
  ['returns', ['return', 'refund', 'exchange'], (profile) => profile.policies.returns],
];

/** Words that say nothing about which thing a visitor is asking a shop for. */
const GENERIC = new Set(
  `item thing stuff product kind type sort full free any all every each other more new good best
  policy option also just really very one`.split(/\s+/),
);

/**
 * The words of X that say what X is: no filler or generic words, no
 * numbers and no single characters, so "5-HTP" is "htp" and "free samples"
 * is "sample".
 */
function meaningfulWords(text: string): Set<string> {
  return new Set(keywordsOf(text).filter((word) => word.length > 1 && !/^\p{N}+$/u.test(word) && !GENERIC.has(word)));
}

/** The FAQ whose question shares the most meaningful words with X; none when no word is shared. */
function faqAbout(wanted: Set<string>, faqs: readonly Faq[]): Faq | null {
  let best: Faq | null = null;
  let bestOverlap = 0;
  for (const faq of faqs) {
    const overlap = [...meaningfulWords(faq.question)].filter((word) => wanted.has(word)).length;
    if (overlap > bestOverlap) {
      best = faq;
      bestOverlap = overlap;
    }
  }
  return best;
}

function fromFaq(faq: Faq, question: string, profile: StoreProfile): TwinReply {
  const tags = fallbackTags(question, profile.products);
  return { answer: faq.answer.trim(), topic: tags.topic, products: tags.products, missingProduct: null, answered: true };
}

function fromField(words: Set<string>, profile: StoreProfile): TwinReply | null {
  for (const [topic, keywords, field] of FIELD_KEYWORDS) {
    const value = field(profile).trim();
    if (value !== '' && keywords.some((keyword) => words.has(keyword))) {
      return { answer: value, topic, products: [], missingProduct: null, answered: true };
    }
  }
  return null;
}

/**
 * The reply a model following the prompt would give, worked out
 * deterministically from the store info: the best FAQ by word overlap, else a
 * catalog product named, else the hours / shipping / returns field asked
 * about, else "I don't have that".
 *
 * A "Do you sell / have / carry / stock X" question is judged on X alone, and
 * more strictly: an FAQ covers it only when X's meaningful words appear in
 * that FAQ's question, since one shared word like "free" or "full" with an
 * FAQ's answer says nothing about X. When no FAQ, product or field covers X,
 * X is the missing product.
 */
export function twinReply(profile: StoreProfile, question: string): TwinReply {
  const named = mentionedProducts(question, profile.products);
  const wanted = askedForProduct(question);

  if (wanted !== null) {
    const wantedWords = meaningfulWords(wanted);
    const faq = faqAbout(wantedWords, profile.faqs);
    if (faq) return fromFaq(faq, question, profile);
    if (named.length > 0) return aboutProduct(named[0], question, profile);
    return fromField(new Set([...wordsOf(wanted), ...wantedWords]), profile) ?? notCovered(profile, question, wanted);
  }

  const [faq] = matchFaqs(question, profile.faqs);
  if (faq) return fromFaq(faq, question, profile);
  if (named.length > 0) return aboutProduct(named[0], question, profile);
  return fromField(new Set([...wordsOf(question), ...keywordsOf(question)]), profile) ?? notCovered(profile, question, null);
}

function after<T>(ms: number, work: () => T): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    setTimeout(() => {
      try {
        resolve(work());
      } catch (error) {
        reject(error);
      }
    }, ms);
  });
}

function reply(request: LegRequest, inferenceSource: string): LegReply {
  return { text: JSON.stringify(twinReply(request.profile, request.question)), inferenceSource };
}

/** The stand-in for Firebase AI Logic in development and tests (twins/firebase-ai.md). Keeps no state. */
export function createTwinLegs(controls: TwinControls): AiLegs {
  return {
    deviceAvailability: async () => controls.device,

    askDevice: (request) =>
      after(TWIN_ANSWER_MS, () => {
        if (controls.deviceFails) throw new Error('the twin was told to fail on-device (sh_device_fail=1)');
        return reply(request, INFERENCE_SOURCE.onDevice);
      }),

    askCloud: (request) => {
      if (controls.cloud === 'slow') return after(TWIN_SLOW_MS, () => reply(request, INFERENCE_SOURCE.inCloud));
      return after(TWIN_ANSWER_MS, () => {
        if (controls.cloud === 'error') throw new Error('the twin was told to fail in the cloud (sh_cloud=error)');
        return reply(request, INFERENCE_SOURCE.inCloud);
      });
    },
  };
}
