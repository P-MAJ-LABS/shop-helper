import type { Engine, QuestionTags, Topic } from '../shared/types';

/** A logged question is kept, and counted in Insights, for this many days. */
export const QUESTION_KEEP_DAYS = 90;

const DAY_MS = 24 * 60 * 60 * 1000;

/** What is known about a question once it has been answered. Nothing here identifies the visitor. */
export interface QuestionRecord {
  question: string;
  tags: QuestionTags;
  /** Did the store info cover it. */
  answered: boolean;
  engine: Engine;
}

/** A question read back from the log. */
export interface LoggedQuestion extends QuestionRecord {
  id: string;
  createdAt: Date;
}

/** A question log entry as Firestore holds it: exactly these eight fields, which is all the rules accept. */
export interface StoredQuestion<Time> {
  question: string;
  topic: Topic;
  products: string[];
  missingProduct: string | null;
  answered: boolean;
  engine: Engine;
  createdAt: Time;
  /** `createdAt` plus the keep time; a Firestore TTL policy on this field removes the entry. */
  expireAt: Time;
}

/** The log entry for a question asked at `now`. */
export function questionDocument(record: QuestionRecord, now: Date): StoredQuestion<Date> {
  return {
    question: record.question,
    topic: record.tags.topic,
    products: record.tags.products,
    missingProduct: record.tags.missingProduct,
    answered: record.answered,
    engine: record.engine,
    createdAt: now,
    expireAt: new Date(now.getTime() + QUESTION_KEEP_DAYS * DAY_MS),
  };
}

/** Questions asked before this moment are too old to show, whether or not they have been removed yet. */
export function oldestKeptQuestionTime(now: Date): Date {
  return new Date(now.getTime() - QUESTION_KEEP_DAYS * DAY_MS);
}

/** A log entry, read into the shape the app uses. */
export function fromStoredQuestion(id: string, stored: StoredQuestion<{ toDate(): Date }>): LoggedQuestion {
  return {
    id,
    question: stored.question,
    tags: { topic: stored.topic, products: stored.products, missingProduct: stored.missingProduct },
    answered: stored.answered,
    engine: stored.engine,
    createdAt: stored.createdAt.toDate(),
  };
}
