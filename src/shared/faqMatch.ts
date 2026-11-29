import type { Faq, StoreProfile } from './types';
import { keywordsOf } from './words';

/** Basic mode shows at most this many FAQ entries. */
export const MAX_FAQ_MATCHES = 3;

/** What basic mode says when no FAQ entry matches. */
export const NOT_FOUND_TEXT = "I couldn't find that in this shop's info.";

/**
 * The FAQ entries whose words best match a question: at most 3, best first.
 * An entry's score is how many of the question's meaningful words appear in
 * its question or answer; entries with none are left out, ties keep the
 * owner's order, and an entry missing its question or answer is skipped.
 */
export function matchFaqs(question: string, faqs: readonly Faq[]): Faq[] {
  const asked = [...new Set(keywordsOf(question))];
  return faqs
    .filter((faq) => faq.question.trim() !== '' && faq.answer.trim() !== '')
    .map((faq) => {
      const entryWords = new Set(keywordsOf(`${faq.question} ${faq.answer}`));
      return { faq, score: asked.filter((word) => entryWords.has(word)).length };
    })
    .filter((scored) => scored.score > 0)
    .sort((first, second) => second.score - first.score)
    .slice(0, MAX_FAQ_MATCHES)
    .map((scored) => scored.faq);
}

function contactAndHours(store: StoreProfile): string[] {
  const lines: [string, string][] = [
    ['Phone', store.contact.phone],
    ['Email', store.contact.email],
    ['Address', store.contact.address],
    ['Hours', store.hours],
  ];
  return lines.filter(([, value]) => value.trim() !== '').map(([label, value]) => `${label}: ${value.trim()}`);
}

/**
 * Did one FAQ entry cover the question: every meaningful word of the question
 * appears in that entry. A single shared word is not enough ("free trial"
 * shares only "free" with the free-shipping entry), or the log would mark it
 * answered and Insights would never list it as a gap.
 */
function coveredBy(question: string, faq: Faq): boolean {
  const asked = keywordsOf(question);
  const entryWords = new Set(keywordsOf(`${faq.question} ${faq.answer}`));
  return asked.length > 0 && asked.every((word) => entryWords.has(word));
}

/**
 * The no-AI answer: the closest FAQ entries, or a plain "couldn't find that",
 * always ending with the store's contact details and hours. `answered` says
 * whether the store info covered the question: the best entry holds every
 * meaningful word of it. Entries that only partly match are still shown.
 */
export function basicAnswer(store: StoreProfile, question: string): { text: string; answered: boolean } {
  const matches = matchFaqs(question, store.faqs);
  const found = matches.map((faq) => `${faq.question.trim()}\n${faq.answer.trim()}`);
  const parts = [...(found.length > 0 ? found : [NOT_FOUND_TEXT]), contactAndHours(store).join('\n')];
  const answered = matches.length > 0 && coveredBy(question, matches[0]);
  return { text: parts.filter((part) => part !== '').join('\n\n'), answered };
}
