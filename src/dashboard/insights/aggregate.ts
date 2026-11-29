import { oldestKeptQuestionTime, type LoggedQuestion } from '../../data/questionEntry';
import type { Engine, Topic } from '../../shared/types';

/** How many repeated questions Insights lists. */
export const TOP_QUESTIONS = 10;
/** How many unanswered questions Insights lists. */
export const LATEST_UNANSWERED = 20;

/** A label (a question, a product, a topic) and how many questions it stands for. */
export interface Counted<Label extends string = string> {
  label: Label;
  count: number;
}

/** Everything the Insights page shows, worked out from the log. */
export interface Insights {
  total: number;
  byEngine: Record<Engine, number>;
  /** Whole percent of questions answered on the visitor's own device (free for the shop); 0 with no questions. */
  freePercent: number;
  /** The most asked questions, grouped by `questionKey`, most asked first, at most `TOP_QUESTIONS`. */
  topQuestions: Counted[];
  /** Topics with at least one question, most asked first. */
  topics: Counted<Topic>[];
  /** Products visitors wanted that the catalog lacks, most asked first. */
  considerStocking: Counted[];
  /** Unanswered questions grouped by `questionKey`, most recently asked first, at most `LATEST_UNANSWERED`. */
  unanswered: UnansweredQuestion[];
}

/** One unanswered question however it was worded: its latest wording and how often it was asked. */
export interface UnansweredQuestion {
  question: string;
  count: number;
  lastAskedAt: Date;
}

/** Groups unanswered questions by `questionKey`; `newestFirst` must be sorted newest first, and so is the result. */
export function groupUnanswered(newestFirst: readonly LoggedQuestion[]): UnansweredQuestion[] {
  const groups = new Map<string, UnansweredQuestion>();
  for (const entry of newestFirst) {
    if (entry.answered) continue;
    const key = questionKey(entry.question);
    if (key === '') continue;
    const group = groups.get(key);
    if (group) group.count += 1;
    else groups.set(key, { question: entry.question.trim(), count: 1, lastAskedAt: entry.createdAt });
  }
  // A Map keeps insertion order: each group sits where its newest entry was seen.
  return [...groups.values()].slice(0, LATEST_UNANSWERED);
}

/**
 * The key two wordings of one question share: lower case, without
 * punctuation, single spaces. "Do you ship?" and "do you SHIP" are the same.
 */
export function questionKey(text: string): string {
  return text
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/** The questions of the last 90 days before `now`, newest first. */
export function recentQuestions(questions: readonly LoggedQuestion[], now: Date): LoggedQuestion[] {
  const oldest = oldestKeptQuestionTime(now).getTime();
  return questions
    // No upper bound: a server timestamp may run a moment ahead of this device's clock.
    .filter((entry) => entry.createdAt.getTime() >= oldest)
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}

/**
 * Counts labels grouped by `key`, most first; ties keep the order the newest
 * of each group was seen in. Each group shows the wording of its newest entry.
 */
export function countBy(labels: readonly string[], key: (label: string) => string): Counted[] {
  const groups = new Map<string, Counted>();
  for (const label of labels) {
    const groupKey = key(label);
    if (groupKey === '') continue;
    const group = groups.get(groupKey);
    if (group) group.count += 1;
    else groups.set(groupKey, { label: label.trim(), count: 1 });
  }
  // Array.prototype.sort is stable, so equal counts keep first-seen order.
  return [...groups.values()].sort((a, b) => b.count - a.count);
}

/** Whole percent of `part` in `whole`; 0 when `whole` is 0. */
export function percent(part: number, whole: number): number {
  return whole === 0 ? 0 : Math.round((part / whole) * 100);
}

/** Works out the Insights of the last 90 days before `now`. Pure: the same log and time give the same result. */
export function aggregateInsights(questions: readonly LoggedQuestion[], now: Date): Insights {
  const recent = recentQuestions(questions, now);
  const byEngine: Record<Engine, number> = { device: 0, cloud: 0, basic: 0 };
  for (const entry of recent) byEngine[entry.engine] += 1;

  const missing = recent.flatMap((entry) => (entry.tags.missingProduct ? [entry.tags.missingProduct] : []));
  return {
    total: recent.length,
    byEngine,
    freePercent: percent(byEngine.device, recent.length),
    topQuestions: countBy(
      recent.map((entry) => entry.question),
      questionKey,
    ).slice(0, TOP_QUESTIONS),
    topics: countBy(
      recent.map((entry) => entry.tags.topic),
      (topic) => topic,
    ) as Counted<Topic>[],
    considerStocking: countBy(missing, (name) => name.trim().toLowerCase().replace(/\s+/g, ' ')),
    unanswered: groupUnanswered(recent),
  };
}
