import type { RawEnv } from '../src/firebase/env';

export const REAL_PROJECT_ENV = {
  VITE_FIREBASE_API_KEY: 'placeholder-api-key',
  VITE_FIREBASE_AUTH_DOMAIN: 'example-shop.firebaseapp.com',
  VITE_FIREBASE_PROJECT_ID: 'example-shop',
  VITE_FIREBASE_APP_ID: 'placeholder-app-id',
  VITE_RECAPTCHA_ENTERPRISE_SITE_KEY: 'placeholder-site-key',
  VITE_APP_CHECK_MODE: 'production',
};

interface BrokenBuild {
  name: string;
  env: RawEnv;
  /** The setting the start-up error must name. */
  names: string;
}

const withoutEach: BrokenBuild[] = Object.keys(REAL_PROJECT_ENV).flatMap((setting) => [
  { name: `${setting} absent`, env: { ...REAL_PROJECT_ENV, [setting]: undefined }, names: setting },
  { name: `${setting} empty`, env: { ...REAL_PROJECT_ENV, [setting]: '' }, names: setting },
  { name: `${setting} only spaces`, env: { ...REAL_PROJECT_ENV, [setting]: '  ' }, names: setting },
]);

/** Every kind of build settings the app must refuse to start on, for both entry points. */
export const BROKEN_BUILDS: BrokenBuild[] = [
  { name: 'no settings at all', env: {}, names: 'VITE_RECAPTCHA_ENTERPRISE_SITE_KEY' },
  { name: 'only the Vite built-ins', env: { MODE: 'production', PROD: true, DEV: false, BASE_URL: '/' }, names: 'VITE_APP_CHECK_MODE' },
  { name: 'emulators explicitly off', env: { VITE_USE_EMULATORS: 'false' }, names: 'VITE_RECAPTCHA_ENTERPRISE_SITE_KEY' },
  { name: 'emulators off in capitals', env: { VITE_USE_EMULATORS: 'FALSE' }, names: 'VITE_FIREBASE_API_KEY' },
  ...withoutEach,
  { name: 'an unknown App Check mode', env: { ...REAL_PROJECT_ENV, VITE_APP_CHECK_MODE: 'off' }, names: 'VITE_APP_CHECK_MODE' },
  { name: 'an emulator switch that is not true or false', env: { ...REAL_PROJECT_ENV, VITE_USE_EMULATORS: 'yes' }, names: 'VITE_USE_EMULATORS' },
  { name: 'a twin switch that is not true or false', env: { VITE_USE_EMULATORS: 'true', VITE_AI_TWIN: 'maybe' }, names: 'VITE_AI_TWIN' },
];
