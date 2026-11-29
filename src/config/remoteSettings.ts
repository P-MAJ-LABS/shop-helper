import type { FirebaseApp } from 'firebase/app';
import { fetchAndActivate, getRemoteConfig, getValue, type RemoteConfig } from 'firebase/remote-config';
import type { AppConfig } from '../firebase/env';

/** The Remote Config keys, typed. */
export interface RemoteSettings {
  /** `cloud_model` */
  cloudModel: string;
  /** `cloud_fallback_enabled` */
  cloudFallbackEnabled: boolean;
  /** `default_monthly_budget`: cloud answers a new store may use per month. */
  defaultMonthlyBudget: number;
  /** `max_question_chars` */
  maxQuestionChars: number;
}

/** Used in emulator mode, when the fetch fails or is slow, and for any value Remote Config holds in the wrong shape. */
export const REMOTE_DEFAULTS: Readonly<RemoteSettings> = {
  cloudModel: 'gemini-3.5-flash-lite',
  cloudFallbackEnabled: true,
  defaultMonthlyBudget: 300,
  maxQuestionChars: 500,
};

const MINIMUM_FETCH_INTERVAL_MS = 60 * 60 * 1000;

/** A visitor's chat button never waits longer than this for Remote Config. */
export const REMOTE_CONFIG_MAX_WAIT_MS = 3000;

/** The store budget's range and the question log's size cap: a remote value outside them is not used. */
const MAX_MONTHLY_BUDGET = 100_000;
const MAX_QUESTION_CHARS = 500;

function wholeNumber(raw: string, min: number, max: number, fallback: number): number {
  const value = Number(raw);
  return raw.trim() !== '' && Number.isInteger(value) && value >= min && value <= max ? value : fallback;
}

function trueOrFalse(raw: string, fallback: boolean): boolean {
  const value = raw.trim().toLowerCase();
  if (value === 'true') return true;
  if (value === 'false') return false;
  return fallback;
}

function readSettings(remoteConfig: RemoteConfig): RemoteSettings {
  const raw = (key: string) => getValue(remoteConfig, key).asString();
  return {
    cloudModel: raw('cloud_model').trim() || REMOTE_DEFAULTS.cloudModel,
    cloudFallbackEnabled: trueOrFalse(raw('cloud_fallback_enabled'), REMOTE_DEFAULTS.cloudFallbackEnabled),
    defaultMonthlyBudget: wholeNumber(raw('default_monthly_budget'), 0, MAX_MONTHLY_BUDGET, REMOTE_DEFAULTS.defaultMonthlyBudget),
    maxQuestionChars: wholeNumber(raw('max_question_chars'), 1, MAX_QUESTION_CHARS, REMOTE_DEFAULTS.maxQuestionChars),
  };
}

function withinTime<T>(work: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`no answer within ${ms} ms`)), ms);
    work.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

/**
 * The Remote Config settings. Never rejects and never takes longer than
 * `maxWaitMs`: in emulator mode (the demo project has no Remote Config) and on
 * any failure it answers with the defaults.
 */
export async function loadRemoteSettings(
  app: FirebaseApp,
  config: AppConfig,
  maxWaitMs: number = REMOTE_CONFIG_MAX_WAIT_MS,
): Promise<RemoteSettings> {
  if (config.useEmulators) return { ...REMOTE_DEFAULTS };
  try {
    const remoteConfig = getRemoteConfig(app);
    remoteConfig.settings.minimumFetchIntervalMillis = MINIMUM_FETCH_INTERVAL_MS;
    remoteConfig.defaultConfig = {
      cloud_model: REMOTE_DEFAULTS.cloudModel,
      cloud_fallback_enabled: REMOTE_DEFAULTS.cloudFallbackEnabled,
      default_monthly_budget: REMOTE_DEFAULTS.defaultMonthlyBudget,
      max_question_chars: REMOTE_DEFAULTS.maxQuestionChars,
    };
    await withinTime(fetchAndActivate(remoteConfig), maxWaitMs);
    return readSettings(remoteConfig);
  } catch (error) {
    console.warn('Shop Helper: Remote Config could not be read, so the built-in defaults are used.', error);
    return { ...REMOTE_DEFAULTS };
  }
}
