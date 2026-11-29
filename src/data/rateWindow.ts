/**
 * The rate window firestore.rules (windowStep) holds a visitor's writes to:
 * at most `max` writes in one window, and a new window opens at the server's
 * time only once the current one is 60 seconds old. The writer cannot see the
 * server's clock, so it keeps counting while the window has room and asks
 * for a new one when it is full; the rules refuse that ask until the minute
 * is up.
 */
export interface RateWindow<Time> {
  windowStart: Time;
  windowCount: number;
}

/** The window fields to write next, after `before` (the document as read, or undefined). `serverTime` is the SDK's server timestamp. */
export function nextWindow<Time>(
  before: Partial<RateWindow<unknown>> | undefined,
  max: number,
  serverTime: Time,
): RateWindow<unknown> {
  const count = before?.windowCount;
  if (before?.windowStart != null && typeof count === 'number' && count < max) {
    return { windowStart: before.windowStart, windowCount: count + 1 };
  }
  return { windowStart: serverTime, windowCount: 1 };
}

/** Cloud answers a store may reserve in one window: a month's budget cannot go in one burst. */
export const CLOUD_ANSWERS_PER_WINDOW = 10;

/** Questions a store may log in one window. */
export const QUESTIONS_PER_WINDOW = 20;
