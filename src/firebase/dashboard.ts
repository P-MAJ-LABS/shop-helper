import {
  connectAuthEmulator,
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  type Auth,
} from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore, type Firestore } from 'firebase/firestore';
import { startFirebaseApp, type StartedApp } from './app';
import { authEmulatorUrl, firestoreEmulatorAddress } from './emulators';
import type { RawEnv } from './env';

export interface DashboardFirebase extends StartedApp {
  auth: Auth;
  db: Firestore;
}

/** Firebase for the owner dashboard: the app, Auth and the full Firestore SDK. */
export function startDashboardFirebase(rawEnv: RawEnv): DashboardFirebase {
  const started = startFirebaseApp(rawEnv, 'shop-helper-dashboard');
  const auth = getAuth(started.app);
  const db = getFirestore(started.app);
  if (started.config.useEmulators) {
    // The dashboard footer says "Local emulator mode"; the SDK's own banner would say it twice.
    connectAuthEmulator(auth, authEmulatorUrl(), { disableWarnings: true });
    const { host, port } = firestoreEmulatorAddress();
    connectFirestoreEmulator(db, host, port);
  }
  return { ...started, auth, db };
}

/**
 * Google sign-in for the owner. On the emulators the Auth emulator's sign-in
 * page opens in the same tab (pick an existing account or add one); in a real
 * project it is Google's popup.
 */
export async function signInWithGoogle({ auth, config }: DashboardFirebase): Promise<void> {
  const provider = new GoogleAuthProvider();
  if (config.useEmulators) await signInWithRedirect(auth, provider);
  else await signInWithPopup(auth, provider);
}
