import type { FirebaseApp } from 'firebase/app';
import { fetchAndActivate, getRemoteConfig, getValue, type RemoteConfig, type Value } from 'firebase/remote-config';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadRemoteSettings, REMOTE_DEFAULTS } from '../../src/config/remoteSettings';
import { readConfig } from '../../src/firebase/env';

vi.mock('firebase/remote-config', () => ({
  getRemoteConfig: vi.fn(),
  fetchAndActivate: vi.fn(),
  getValue: vi.fn(),
}));

const app = {} as FirebaseApp;
const emulatorConfig = readConfig({ VITE_USE_EMULATORS: 'true' });
const realConfig = readConfig({
  VITE_FIREBASE_API_KEY: 'placeholder-api-key',
  VITE_FIREBASE_AUTH_DOMAIN: 'example-shop.firebaseapp.com',
  VITE_FIREBASE_PROJECT_ID: 'example-shop',
  VITE_FIREBASE_APP_ID: 'placeholder-app-id',
  VITE_RECAPTCHA_ENTERPRISE_SITE_KEY: 'placeholder-site-key',
  VITE_APP_CHECK_MODE: 'production',
});

const DEFAULTS = {
  cloudModel: 'gemini-3.5-flash-lite',
  cloudFallbackEnabled: true,
  defaultMonthlyBudget: 300,
  maxQuestionChars: 500,
};

let remoteConfig: RemoteConfig;

/** Makes Remote Config hold these raw values; a key left out reads as the empty string, as the SDK does. */
function remoteHolds(values: Record<string, string>) {
  vi.mocked(getValue).mockImplementation((_remoteConfig, key) => ({ asString: () => values[key] ?? '' }) as Value);
}

beforeEach(() => {
  vi.clearAllMocks();
  remoteConfig = { settings: {}, defaultConfig: {} } as RemoteConfig;
  vi.mocked(getRemoteConfig).mockReturnValue(remoteConfig);
  vi.mocked(fetchAndActivate).mockResolvedValue(true);
  remoteHolds({});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

describe('the typed defaults', () => {
  it('are the values the spec names', () => {
    expect(REMOTE_DEFAULTS).toEqual(DEFAULTS);
  });
});

describe('loadRemoteSettings in emulator mode', () => {
  it('returns the typed defaults without asking Remote Config', async () => {
    const settings = await loadRemoteSettings(app, emulatorConfig);
    expect(settings).toEqual(DEFAULTS);
    expect(typeof settings.cloudModel).toBe('string');
    expect(typeof settings.cloudFallbackEnabled).toBe('boolean');
    expect(typeof settings.defaultMonthlyBudget).toBe('number');
    expect(typeof settings.maxQuestionChars).toBe('number');
    expect(getRemoteConfig).not.toHaveBeenCalled();
    expect(fetchAndActivate).not.toHaveBeenCalled();
  });

  it('hands out a copy, so a caller cannot change the defaults', async () => {
    const settings = await loadRemoteSettings(app, emulatorConfig);
    settings.defaultMonthlyBudget = 1;
    expect((await loadRemoteSettings(app, emulatorConfig)).defaultMonthlyBudget).toBe(300);
  });
});

describe('loadRemoteSettings against a real project', () => {
  it('returns the fetched values, typed', async () => {
    remoteHolds({
      cloud_model: 'gemini-next',
      cloud_fallback_enabled: 'false',
      default_monthly_budget: '50',
      max_question_chars: '200',
    });
    expect(await loadRemoteSettings(app, realConfig)).toEqual({
      cloudModel: 'gemini-next',
      cloudFallbackEnabled: false,
      defaultMonthlyBudget: 50,
      maxQuestionChars: 200,
    });
  });

  it('fetches at most once an hour and registers the defaults with the SDK', async () => {
    await loadRemoteSettings(app, realConfig);
    expect(remoteConfig.settings.minimumFetchIntervalMillis).toBe(3_600_000);
    expect(remoteConfig.defaultConfig).toEqual({
      cloud_model: 'gemini-3.5-flash-lite',
      cloud_fallback_enabled: true,
      default_monthly_budget: 300,
      max_question_chars: 500,
    });
  });

  it('accepts a budget of 0, which turns cloud answers off for new stores', async () => {
    remoteHolds({ default_monthly_budget: '0' });
    expect((await loadRemoteSettings(app, realConfig)).defaultMonthlyBudget).toBe(0);
  });

  it('returns the defaults when the fetch fails', async () => {
    vi.mocked(fetchAndActivate).mockRejectedValue(new Error('offline'));
    expect(await loadRemoteSettings(app, realConfig)).toEqual(DEFAULTS);
    expect(console.warn).toHaveBeenCalledTimes(1);
  });

  it('returns the defaults when Remote Config cannot start at all', async () => {
    vi.mocked(getRemoteConfig).mockImplementation(() => {
      throw new Error('indexedDB is not available');
    });
    expect(await loadRemoteSettings(app, realConfig)).toEqual(DEFAULTS);
  });

  it('stops waiting after the limit and returns the defaults', async () => {
    vi.useFakeTimers();
    try {
      vi.mocked(fetchAndActivate).mockReturnValue(new Promise(() => {}));
      const pending = loadRemoteSettings(app, realConfig);
      let settled = false;
      void pending.then(() => (settled = true));
      await vi.advanceTimersByTimeAsync(2999);
      expect(settled).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      expect(await pending).toEqual(DEFAULTS);
    } finally {
      vi.useRealTimers();
    }
  });

  it.each([
    ['default_monthly_budget', 'lots', 'defaultMonthlyBudget'],
    ['default_monthly_budget', '-1', 'defaultMonthlyBudget'],
    ['default_monthly_budget', '12.5', 'defaultMonthlyBudget'],
    ['default_monthly_budget', '100001', 'defaultMonthlyBudget'],
    ['default_monthly_budget', '  ', 'defaultMonthlyBudget'],
    ['max_question_chars', '0', 'maxQuestionChars'],
    ['max_question_chars', '501', 'maxQuestionChars'],
    ['max_question_chars', 'NaN', 'maxQuestionChars'],
    ['max_question_chars', 'Infinity', 'maxQuestionChars'],
    ['cloud_fallback_enabled', 'yes', 'cloudFallbackEnabled'],
    ['cloud_fallback_enabled', '1', 'cloudFallbackEnabled'],
    ['cloud_model', '   ', 'cloudModel'],
  ] as const)('uses the default when %s holds %j', async (key, value, setting) => {
    remoteHolds({ [key]: value });
    const settings = await loadRemoteSettings(app, realConfig);
    expect(settings[setting]).toBe(DEFAULTS[setting]);
  });
});
