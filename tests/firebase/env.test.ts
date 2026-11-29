import { describe, expect, it } from 'vitest';
import { readConfig } from '../../src/firebase/env';

const REAL_PROJECT_ENV = {
  VITE_FIREBASE_API_KEY: 'placeholder-api-key',
  VITE_FIREBASE_AUTH_DOMAIN: 'example-shop.firebaseapp.com',
  VITE_FIREBASE_PROJECT_ID: 'example-shop',
  VITE_FIREBASE_APP_ID: 'placeholder-app-id',
  VITE_RECAPTCHA_ENTERPRISE_SITE_KEY: 'placeholder-site-key',
  VITE_APP_CHECK_MODE: 'production',
};

describe('readConfig in emulator mode', () => {
  it('needs no project settings and leaves App Check off', () => {
    const config = readConfig({ VITE_USE_EMULATORS: 'true' });
    expect(config.useEmulators).toBe(true);
    expect(config.appCheck).toBeNull();
    expect(config.firebase.projectId).toBe('demo-shop-helper');
  });

  it.each(['true', 'TRUE', ' True '])('reads VITE_USE_EMULATORS=%j as on', (value) => {
    expect(readConfig({ VITE_USE_EMULATORS: value }).useEmulators).toBe(true);
  });

  it('reads the AI twin flag', () => {
    expect(readConfig({ VITE_USE_EMULATORS: 'true', VITE_AI_TWIN: 'true' }).aiTwin).toBe(true);
    expect(readConfig({ VITE_USE_EMULATORS: 'true' }).aiTwin).toBe(false);
  });
});

describe('readConfig outside the emulators', () => {
  it('returns the project and App Check settings', () => {
    const config = readConfig({
      ...REAL_PROJECT_ENV,
      VITE_FIREBASE_MESSAGING_SENDER_ID: '1234',
      VITE_WIDGET_ORIGIN: 'https://example-shop.web.app',
    });
    expect(config.useEmulators).toBe(false);
    expect(config.appCheck).toEqual({ siteKey: 'placeholder-site-key', mode: 'production' });
    expect(config.firebase).toEqual({
      apiKey: 'placeholder-api-key',
      authDomain: 'example-shop.firebaseapp.com',
      projectId: 'example-shop',
      appId: 'placeholder-app-id',
      messagingSenderId: '1234',
    });
    expect(config.widgetOrigin).toBe('https://example-shop.web.app');
  });

  it.each(['debug', 'DEBUG', ' production '])('accepts VITE_APP_CHECK_MODE=%j', (mode) => {
    const config = readConfig({ ...REAL_PROJECT_ENV, VITE_APP_CHECK_MODE: mode });
    expect(config.appCheck?.mode).toBe(mode.trim().toLowerCase());
  });

  it.each(['', 'false', 'FALSE', undefined])('treats VITE_USE_EMULATORS=%j as off, so App Check is required', (value) => {
    expect(() => readConfig({ VITE_USE_EMULATORS: value })).toThrow(/VITE_RECAPTCHA_ENTERPRISE_SITE_KEY/);
  });

  it('throws naming every missing setting when nothing is configured', () => {
    for (const name of Object.keys(REAL_PROJECT_ENV)) {
      expect(() => readConfig({})).toThrow(name);
    }
  });

  describe.each(Object.keys(REAL_PROJECT_ENV))('without %s', (name) => {
    it.each([
      ['absent', undefined],
      ['empty', ''],
      ['only spaces', '   '],
    ])('throws naming it when it is %s', (_case, value) => {
      const env = { ...REAL_PROJECT_ENV, [name]: value };
      expect(() => readConfig(env)).toThrow(name);
    });
  });

  it.each(['off', 'none', 'prod', 'true'])('throws on an App Check mode it does not know: %j', (mode) => {
    expect(() => readConfig({ ...REAL_PROJECT_ENV, VITE_APP_CHECK_MODE: mode })).toThrow(/VITE_APP_CHECK_MODE must be debug or production/);
  });

  it.each(['yes', '1', 'on', 'ture'])('throws on VITE_USE_EMULATORS=%j rather than guessing', (value) => {
    expect(() => readConfig({ ...REAL_PROJECT_ENV, VITE_USE_EMULATORS: value })).toThrow(/VITE_USE_EMULATORS must be true or false/);
  });
});
