import { initializeApp, type FirebaseApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check';
import { readConfig, type AppConfig, type RawEnv } from './env';

export interface StartedApp {
  app: FirebaseApp;
  config: AppConfig;
}

/**
 * Starts the Firebase app and, outside the emulators, App Check, before any
 * other Firebase service is asked for. The app is named so the widget never
 * collides with a Firebase app the host page runs itself.
 */
export function startFirebaseApp(rawEnv: RawEnv, name: string): StartedApp {
  const config = readConfig(rawEnv);
  const app = initializeApp(config.firebase, name);
  if (config.appCheck) {
    if (config.appCheck.mode === 'debug') {
      // The SDK then prints a debug token for the owner to register in the console.
      Object.assign(globalThis, { FIREBASE_APPCHECK_DEBUG_TOKEN: true });
    }
    initializeAppCheck(app, {
      provider: new ReCaptchaEnterpriseProvider(config.appCheck.siteKey),
      isTokenAutoRefreshEnabled: true,
    });
  }
  return { app, config };
}
