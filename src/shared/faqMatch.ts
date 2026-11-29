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
 * The no-AI answer: the closest FAQ entries, or a plain "couldn't find that",
 * always ending with the store's contact details and hours. `answered` says
 * whether any FAQ entry matched.
 */
export function basicAnswer(store: StoreProfile, question: string): { text: string; answered: boolean } {
  const matches = matchFaqs(question, store.faqs);
  const found = matches.map((faq) => `${faq.question.trim()}\n${faq.answer.trim()}`);
  const parts = [...(found.length > 0 ? found : [NOT_FOUND_TEXT]), contactAndHours(store).join('\n')];
  return { text: parts.filter((part) => part !== '').join('\n\n'), answered: matches.length > 0 };
}
