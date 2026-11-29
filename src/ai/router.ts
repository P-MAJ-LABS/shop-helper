import type { RemoteSettings } from '../config/remoteSettings';
import type { Store } from '../data/storeDocument';
import { basicAnswer } from '../shared/faqMatch';
import { parseAnswer } from '../shared/parseAnswer';
import { buildPrompt } from '../shared/prompt';
import { fallbackTags } from '../shared/tagging';
import type { ChatTurn, Engine, QuestionTags, StoreProfile } from '../shared/types';
import { INFERENCE_SOURCE, type AiLegs, type LegReply, type LegRequest } from './legs';

/** Each AI call (and the availability read) gets this long before it counts as a failure. */
export const AI_TIMEOUT_MS = 30_000;

/** What the visitor reads, above the basic-mode answer, when the AI failed. */
export const AI_FAILED_TEXT = "The AI couldn't answer just now.";

/** One answer, as the widget shows and logs it. */
export interface HelperAnswer {
  text: string;
  engine: Engine;
  tags: QuestionTags;
  answered: boolean;
}

export type AnswerQuestion = (store: Store, history: readonly ChatTurn[], question: string) => Promise<HelperAnswer>;

export interface RouterDeps {
  legs: AiLegs;
  settings: Pick<RemoteSettings, 'cloudModel' | 'cloudFallbackEnabled'>;
  /** Takes one unit of the store's cloud budget for the month `now` is in; false when there is none left. */
  reserveCloudAnswer(storeId: string, now: Date): Promise<boolean>;
  now?: () => Date;
  timeoutMs?: number;
}

function withinTime<T>(work: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`the AI gave no answer within ${ms / 1000} s`)), ms);
    work.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

/** The engine label, from where the SDK says the answer ran, never from what was asked for. */
function engineOf(reply: LegReply): Engine {
  if (reply.inferenceSource === INFERENCE_SOURCE.onDevice) return 'device';
  if (reply.inferenceSource === INFERENCE_SOURCE.inCloud) return 'cloud';
  throw new Error(`the AI reported an unknown inference source "${String(reply.inferenceSource)}"`);
}

function basic(profile: StoreProfile, question: string, afterFailure: boolean): HelperAnswer {
  const result = basicAnswer(profile, question);
  return {
    text: afterFailure ? `${AI_FAILED_TEXT}\n\n${result.text}` : result.text,
    engine: 'basic',
    tags: fallbackTags(question, profile.products),
    answered: result.answered,
  };
}

/** True only when the visitor's model is `available`: `downloadable` and `downloading` would mean a download. */
async function deviceIsAvailable(deps: RouterDeps, timeoutMs: number): Promise<boolean> {
  try {
    return (await withinTime(deps.legs.deviceAvailability(), timeoutMs)) === 'available';
  } catch (error) {
    console.warn('Shop Helper: the on-device model could not be checked, so it counts as unavailable.', error);
    return false;
  }
}

/**
 * Asks the engine done-list 6 picks and returns its reply with the engine it
 * ran on, or null for basic mode. Throws when the chosen AI fails.
 */
async function askChosenEngine(store: Store, request: LegRequest, deps: RouterDeps): Promise<{ reply: LegReply; engine: Engine } | null> {
  const timeoutMs = deps.timeoutMs ?? AI_TIMEOUT_MS;
  if (await deviceIsAvailable(deps, timeoutMs)) {
    const reply = await withinTime(deps.legs.askDevice(request), timeoutMs);
    if (reply.inferenceSource !== INFERENCE_SOURCE.onDevice) {
      throw new Error(`the on-device call ran somewhere else ("${String(reply.inferenceSource)}")`);
    }
    return { reply, engine: 'device' };
  }
  if (!deps.settings.cloudFallbackEnabled || !(store.monthlyCloudBudget > 0)) return null;
  const now = (deps.now ?? (() => new Date()))();
  if (!(await deps.reserveCloudAnswer(store.id, now))) return null;
  const reply = await withinTime(deps.legs.askCloud(request, deps.settings.cloudModel), timeoutMs);
  return { reply, engine: engineOf(reply) };
}

/**
 * The AI adapter's one interface. Per question: the on-device model when it is
 * `available`; else the cloud when fallback is on, the store's budget is above 0
 * and a unit of it was reserved first; else basic mode. Any AI error, a reply
 * with no answer, or no reply within 30 s gives "The AI couldn't answer just
 * now." and the basic-mode answer, labeled basic. A reserved unit is not given back.
 */
export function createAnswerQuestion(deps: RouterDeps): AnswerQuestion {
  return async (store, history, question) => {
    const request: LegRequest = { prompt: buildPrompt(store.profile, history, question), profile: store.profile, question };
    try {
      const chosen = await askChosenEngine(store, request, deps);
      if (chosen === null) return basic(store.profile, question, false);
      const parsed = parseAnswer(chosen.reply.text, question, store.profile.products);
      if (parsed.text === '') throw new Error('the AI replied with no answer');
      return { ...parsed, engine: chosen.engine };
    } catch (error) {
      console.warn('Shop Helper: the AI could not answer, so basic mode answered instead.', error);
      return basic(store.profile, question, true);
    }
  };
}
