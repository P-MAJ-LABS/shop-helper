/**
 * Words that say nothing about what a question is about: grammar, greetings,
 * and the verbs every shop question starts with ("do you sell…").
 */
const FILLER = new Set(
  `a an the and or but if so as of for to in on at by from with about into over
  is are was were be been am do does did can could would will should may might must
  have has had having get got
  i me my we our us you your yours it its they them their this that these those there here
  what whats which who whom when where why how much many any some no not
  please hi hello hey thanks thank
  sell sells selling offer offers offering carry carries carrying`.split(/\s+/),
);

/** "hours" and "hour", "policies" and "policy" count as the same word. */
function singular(word: string): string {
  if (word.length > 4 && word.endsWith('ies')) return `${word.slice(0, -3)}y`;
  if (word.length > 3 && word.endsWith('s') && !word.endsWith('ss')) return word.slice(0, -1);
  return word;
}

function rawWords(text: string): string[] {
  return text.toLowerCase().replace(/['’]/g, '').match(/[\p{L}\p{N}]+/gu) ?? [];
}

/** Every word of a text, in order: lower case, no punctuation, plurals folded. */
export function wordsOf(text: string): string[] {
  return rawWords(text).map(singular);
}

/** The words of a text that carry its meaning: `wordsOf` without the filler. */
export function keywordsOf(text: string): string[] {
  return rawWords(text)
    .filter((word) => !FILLER.has(word))
    .map(singular);
}
