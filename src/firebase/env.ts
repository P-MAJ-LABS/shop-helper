import type { FirebaseOptions } from 'firebase/app';

/** The build's settings as Vite hands them over (`import.meta.env`). */
export type RawEnv = Readonly<Record<string, unknown>>;

export type AppCheckMode = 'debug' | 'production';

export interface AppConfig {
  useEmulators: boolean;
  aiTwin: boolean;
  firebase: FirebaseOptions;
  /** Null in emulator mode only: the demo project has no App Check. */
  appCheck: { siteKey: string; mode: AppCheckMode } | null;
  /** The URL the embed snippet points at; empty when the build does not set one. */
  widgetOrigin: string;
}

/** The emulators accept any web config; the project is the one the seed and the rules tests use. */
const EMULATOR_FIREBASE_OPTIONS: FirebaseOptions = {
  apiKey: 'demo-api-key',
  authDomain: 'demo-shop-helper.firebaseapp.com',
  projectId: 'demo-shop-helper',
  appId: 'demo-app-id',
};

/** What a build that talks to a real project cannot start without. */
const REQUIRED_OUTSIDE_EMULATORS = [
  'VITE_FIREBASE_API_KEY',
  'VITE_FIREBASE_AUTH_DOMAIN',
  'VITE_FIREBASE_PROJECT_ID',
  'VITE_FIREBASE_APP_ID',
  'VITE_RECAPTCHA_ENTERPRISE_SITE_KEY',
  'VITE_APP_CHECK_MODE',
];

const APP_CHECK_MODES: readonly AppCheckMode[] = ['debug', 'production'];

function text(raw: RawEnv, name: string): string {
  const value = raw[name];
  return value === undefined || value === null ? '' : String(value).trim();
}

function flag(raw: RawEnv, name: string): boolean {
  const value = text(raw, name).toLowerCase();
  if (value === 'true') return true;
  if (value === '' || value === 'false') return false;
  throw new Error(`${name} must be true or false, but it is "${text(raw, name)}". Fix it in the .env file and build again.`);
}

function appCheckMode(raw: RawEnv): AppCheckMode {
  const value = text(raw, 'VITE_APP_CHECK_MODE').toLowerCase();
  const mode = APP_CHECK_MODES.find((known) => known === value);
  if (!mode) {
    throw new Error(
      `VITE_APP_CHECK_MODE must be debug or production, but it is "${text(raw, 'VITE_APP_CHECK_MODE')}". ` +
        'Fix it in the .env file and build again.',
    );
  }
  return mode;
}

/**
 * Reads the build's settings, once, for both the dashboard and the widget.
 * Outside the emulators a build without its Firebase or App Check settings
 * does not start: this throws, naming what is missing.
 */
export function readConfig(raw: RawEnv): AppConfig {
  const aiTwin = flag(raw, 'VITE_AI_TWIN');
  const widgetOrigin = text(raw, 'VITE_WIDGET_ORIGIN');
  if (flag(raw, 'VITE_USE_EMULATORS')) {
    return { useEmulators: true, aiTwin, firebase: EMULATOR_FIREBASE_OPTIONS, appCheck: null, widgetOrigin };
  }

  const missing = REQUIRED_OUTSIDE_EMULATORS.filter((name) => text(raw, name) === '');
  if (missing.length > 0) {
    throw new Error(
      `This build is missing settings it needs to reach Firebase with App Check on: ${missing.join(', ')}. ` +
        'Add them to the .env file (see .env.example) and build again. For local development, run "npm run dev:all" instead.',
    );
  }

  const firebase: FirebaseOptions = {
    apiKey: text(raw, 'VITE_FIREBASE_API_KEY'),
    authDomain: text(raw, 'VITE_FIREBASE_AUTH_DOMAIN'),
    projectId: text(raw, 'VITE_FIREBASE_PROJECT_ID'),
    appId: text(raw, 'VITE_FIREBASE_APP_ID'),
  };
  const messagingSenderId = text(raw, 'VITE_FIREBASE_MESSAGING_SENDER_ID');
  if (messagingSenderId) firebase.messagingSenderId = messagingSenderId;
  const storageBucket = text(raw, 'VITE_FIREBASE_STORAGE_BUCKET');
  if (storageBucket) firebase.storageBucket = storageBucket;

  return {
    useEmulators: false,
    aiTwin,
    firebase,
    appCheck: { siteKey: text(raw, 'VITE_RECAPTCHA_ENTERPRISE_SITE_KEY'), mode: appCheckMode(raw) },
    widgetOrigin,
  };
}
