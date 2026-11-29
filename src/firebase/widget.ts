import { connectFirestoreEmulator, getFirestore, type Firestore } from 'firebase/firestore/lite';
import { startFirebaseApp, type StartedApp } from './app';
import { firestoreEmulatorAddress } from './emulators';
import type { RawEnv } from './env';

export interface WidgetFirebase extends StartedApp {
  db: Firestore;
}

/** Firebase for the widget: the app and the lite Firestore SDK, which keeps the bundle a shop loads small. */
export function startWidgetFirebase(rawEnv: RawEnv): WidgetFirebase {
  const started = startFirebaseApp(rawEnv, 'shop-helper-widget');
  const db = getFirestore(started.app);
  if (started.config.useEmulators) {
    const { host, port } = firestoreEmulatorAddress();
    connectFirestoreEmulator(db, host, port);
  }
  return { ...started, db };
}
