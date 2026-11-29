import { initializeApp } from 'firebase/app';
import { initializeAppCheck } from 'firebase/app-check';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startFirebaseApp } from '../../src/firebase/app';

vi.mock('firebase/app', () => ({
  initializeApp: vi.fn((_options: unknown, name: string) => ({ name })),
}));

vi.mock('firebase/app-check', () => ({
  initializeAppCheck: vi.fn(),
  ReCaptchaEnterpriseProvider: class {
    siteKey: string;
    constructor(siteKey: string) {
      this.siteKey = siteKey;
    }
  },
}));

const REAL_PROJECT_ENV = {
  VITE_FIREBASE_API_KEY: 'placeholder-api-key',
  VITE_FIREBASE_AUTH_DOMAIN: 'example-shop.firebaseapp.com',
  VITE_FIREBASE_PROJECT_ID: 'example-shop',
  VITE_FIREBASE_APP_ID: 'placeholder-app-id',
  VITE_RECAPTCHA_ENTERPRISE_SITE_KEY: 'placeholder-site-key',
  VITE_APP_CHECK_MODE: 'production',
};

const debugTokenFlag = () => (globalThis as { FIREBASE_APPCHECK_DEBUG_TOKEN?: unknown }).FIREBASE_APPCHECK_DEBUG_TOKEN;

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  delete (globalThis as { FIREBASE_APPCHECK_DEBUG_TOKEN?: unknown }).FIREBASE_APPCHECK_DEBUG_TOKEN;
});

describe('startFirebaseApp', () => {
  it('turns App Check on with the reCAPTCHA Enterprise key outside the emulators', () => {
    const { app } = startFirebaseApp(REAL_PROJECT_ENV, 'shop-helper-test');
    expect(initializeAppCheck).toHaveBeenCalledTimes(1);
    expect(initializeAppCheck).toHaveBeenCalledWith(app, {
      provider: expect.objectContaining({ siteKey: 'placeholder-site-key' }),
      isTokenAutoRefreshEnabled: true,
    });
    expect(debugTokenFlag()).toBeUndefined();
  });

  it('asks the SDK for a debug token when the build says debug', () => {
    startFirebaseApp({ ...REAL_PROJECT_ENV, VITE_APP_CHECK_MODE: 'debug' }, 'shop-helper-test');
    expect(debugTokenFlag()).toBe(true);
    expect(initializeAppCheck).toHaveBeenCalledTimes(1);
  });

  it('leaves App Check off on the emulators', () => {
    const { config } = startFirebaseApp({ VITE_USE_EMULATORS: 'true' }, 'shop-helper-test');
    expect(config.useEmulators).toBe(true);
    expect(initializeApp).toHaveBeenCalledTimes(1);
    expect(initializeAppCheck).not.toHaveBeenCalled();
  });

  it('starts nothing when the App Check settings are missing', () => {
    const env = { ...REAL_PROJECT_ENV, VITE_RECAPTCHA_ENTERPRISE_SITE_KEY: '' };
    expect(() => startFirebaseApp(env, 'shop-helper-test')).toThrow(/VITE_RECAPTCHA_ENTERPRISE_SITE_KEY/);
    expect(initializeApp).not.toHaveBeenCalled();
    expect(initializeAppCheck).not.toHaveBeenCalled();
  });
});
