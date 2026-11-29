import { describe, expect, it } from 'vitest';
import type { LoggedQuestion } from '../../../src/data/questionEntry';
import {
  aggregateInsights,
  countBy,
  LATEST_UNANSWERED,
  percent,
  questionKey,
  recentQuestions,
  TOP_QUESTIONS,
} from '../../../src/dashboard/insights/aggregate';
import type { Engine, Topic } from '../../../src/shared/types';

const NOW = new Date('2026-06-15T12:00:00Z');
const DAY = 24 * 60 * 60 * 1000;

let next = 0;
function entry(
  question: string,
  options: { topic?: Topic; missing?: string | null; answered?: boolean; engine?: Engine; daysAgo?: number } = {},
): LoggedQuestion {
  next += 1;
  return {
    id: `q${next}`,
    question,
    tags: { topic: options.topic ?? 'other', products: [], missingProduct: options.missing ?? null },
    answered: options.answered ?? true,
    engine: options.engine ?? 'device',
    // Later entries are a little newer unless told otherwise.
    createdAt: new Date(NOW.getTime() - (options.daysAgo ?? 1) * DAY + next * 1000),
  };
}

/** The demo store's seeded log (product.md done-list 14). */
function demoLog(): LoggedQuestion[] {
  return [
    entry('Do you sell ashwagandha?', { topic: 'product', missing: 'ashwagandha', answered: false, engine: 'device' }),
    entry('Do you sell ashwagandha?', { topic: 'product', missing: 'ashwagandha', answered: false, engine: 'device' }),
    entry('Do you sell ashwagandha?', { topic: 'product', missing: 'ashwagandha', answered: false, engine: 'cloud' }),
    entry('Do you carry magnesium glycinate?', { topic: 'product', missing: 'magnesium glycinate', answered: false, engine: 'cloud' }),
    entry('Do you offer student discounts?', { topic: 'pricing', answered: false, engine: 'device' }),
    entry('What are your hours?', { topic: 'hours', engine: 'device' }),
    entry('How much is the whey protein?', { topic: 'pricing', engine: 'cloud' }),
    entry('What is your return policy?', { topic: 'returns', engine: 'basic' }),
    entry('Is the creatine in stock?', { topic: 'product', engine: 'device' }),
  ];
}

describe('questionKey', () => {
  it('ignores case, punctuation and spacing', () => {
    expect(questionKey('Do you ship?')).toBe(questionKey('  do you SHIP!! '));
    expect(questionKey("What's your return-policy?")).toBe(questionKey('whats your return policy'));
    expect(questionKey('Do you ship?')).not.toBe(questionKey('Do you shop?'));
  });
});

describe('recentQuestions', () => {
  it('keeps only the last 90 days, newest first', () => {
    const old = entry('old', { daysAgo: 91 });
    const edge = entry('edge', { daysAgo: 89 });
    const fresh = entry('fresh', { daysAgo: 0.5 });
    expect(recentQuestions([edge, old, fresh], NOW).map((q) => q.question)).toEqual(['fresh', 'edge']);
  });
});

describe('countBy and percent', () => {
  it('groups by key, most first, ties in first-seen order', () => {
    expect(countBy(['b', 'A', 'a', 'c', 'B', 'a'], (s) => s.toLowerCase())).toEqual([
      { label: 'A', count: 3 },
      { label: 'b', count: 2 },
      { label: 'c', count: 1 },
    ]);
  });

  it('rounds to whole percent and is 0 for nothing', () => {
    expect(percent(5, 9)).toBe(56);
    expect(percent(0, 0)).toBe(0);
  });
});

describe('aggregateInsights', () => {
  it('works out the demo log', () => {
    const insights = aggregateInsights(demoLog(), NOW);
    expect(insights.total).toBe(9);
    expect(insights.byEngine).toEqual({ device: 5, cloud: 3, basic: 1 });
    expect(insights.freePercent).toBe(56);
    expect(insights.topQuestions[0]).toEqual({ label: 'Do you sell ashwagandha?', count: 3 });
    expect(insights.topQuestions).toHaveLength(7);
    expect(insights.topics).toEqual([
      { label: 'product', count: 5 },
      { label: 'pricing', count: 2 },
      { label: 'returns', count: 1 },
      { label: 'hours', count: 1 },
    ]);
    expect(insights.considerStocking).toEqual([
      { label: 'ashwagandha', count: 3 },
      { label: 'magnesium glycinate', count: 1 },
    ]);
    expect(insights.unanswered.map((q) => [q.question, q.count])).toEqual([
      ['Do you offer student discounts?', 1],
      ['Do you carry magnesium glycinate?', 1],
      ['Do you sell ashwagandha?', 3],
    ]);
  });

  it('groups unanswered questions case- and punctuation-insensitively, showing the latest wording', () => {
    const older = entry('do you sell ASHWAGANDHA', { answered: false, daysAgo: 3 });
    const other = entry('Do you have kale?', { answered: false, daysAgo: 2 });
    const newest = entry('Do you sell ashwagandha?!', { answered: false, daysAgo: 1 });
    const answered = entry('Do you sell ashwagandha', { answered: true, daysAgo: 0.5 });
    const { unanswered } = aggregateInsights([older, answered, other, newest], NOW);
    expect(unanswered).toEqual([
      { question: 'Do you sell ashwagandha?!', count: 2, lastAskedAt: newest.createdAt },
      { question: 'Do you have kale?', count: 1, lastAskedAt: other.createdAt },
    ]);
  });

  it('groups repeated questions case- and punctuation-insensitively, top 10 only', () => {
    const log = [entry('Do you ship?'), entry('do you SHIP'), entry('Do you ship!!')];
    for (let i = 0; i < 15; i += 1) log.push(entry(`Question number ${i}?`));
    const { topQuestions } = aggregateInsights(log, NOW);
    expect(topQuestions).toHaveLength(TOP_QUESTIONS);
    expect(topQuestions[0]).toEqual({ label: 'Do you ship!!', count: 3 });
  });

  it('counts missing products the same whatever their case, most asked first', () => {
    const log = [
      entry('a', { missing: 'Collagen' }),
      entry('b', { missing: 'ashwagandha' }),
      entry('c', { missing: 'Ashwagandha ' }),
      entry('d', { missing: 'collagen' }),
      entry('e', { missing: 'ASHWAGANDHA' }),
    ];
    expect(aggregateInsights(log, NOW).considerStocking.map((c) => [c.label, c.count])).toEqual([
      ['ASHWAGANDHA', 3],
      ['collagen', 2],
    ]);
  });

  it('lists only the latest 20 unanswered groups, newest first', () => {
    const log = Array.from({ length: 25 }, (_, i) => entry(`Unanswered ${i}`, { answered: false }));
    // Repeats of one question are one row, not twenty.
    for (let i = 0; i < 5; i += 1) log.push(entry('Unanswered 24', { answered: false, daysAgo: 2 }));
    log.push(entry('Answered', { answered: true }));
    const { unanswered } = aggregateInsights(log, NOW);
    expect(unanswered).toHaveLength(LATEST_UNANSWERED);
    expect(unanswered[0].question).toBe('Unanswered 24');
    expect(unanswered.at(-1)?.question).toBe('Unanswered 5');
  });

  it('leaves out questions older than 90 days and is all zero for an empty log', () => {
    const insights = aggregateInsights([entry('Old', { daysAgo: 120, answered: false, missing: 'kale' })], NOW);
    expect(insights).toEqual({
      total: 0,
      byEngine: { device: 0, cloud: 0, basic: 0 },
      freePercent: 0,
      topQuestions: [],
      topics: [],
      considerStocking: [],
      unanswered: [],
    });
  });
});
