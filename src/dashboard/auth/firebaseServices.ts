import { getRedirectResult, onAuthStateChanged, signOut } from 'firebase/auth';
import { loadRemoteSettings } from '../../config/remoteSettings';
import {
  deleteAllQuestions,
  listQuestions,
  loadCloudAnswersUsed,
  saveMonthlyBudget,
  saveStoreProfile,
} from '../../data/owner';
import type { Store } from '../../data/storeDocument';
import { signInWithGoogle, type DashboardFirebase } from '../../firebase/dashboard';
import { firebasePreview } from '../embed/previewFirebase';
import { resolveWidgetOrigin } from '../embed/snippet';
import { openOwnerStore } from './openStore';
import type { DashboardServices } from './services';

/** The dashboard's services on real Firebase (or the emulators). */
export function firebaseServices(firebase: DashboardFirebase): DashboardServices {
  const { auth, db, app, config } = firebase;
  // React's StrictMode opens the store twice at once on mount; both share one
  // lookup so a first sign-in never creates two stores.
  const opening = new Map<string, Promise<Store>>();
  const defaultBudget = async () => (await loadRemoteSettings(app, config)).defaultMonthlyBudget;

  return {
    emulatorMode: config.useEmulators,
    watchOwner: (listener) => onAuthStateChanged(auth, (user) => listener(user ? { uid: user.uid } : null)),
    finishSignIn: async () => {
      // Only emulator mode signs in by redirect; a real project uses the popup.
      if (!config.useEmulators) return;
      try {
        await getRedirectResult(auth);
      } catch (error) {
        // Where redirects are not supported (no http page, no storage) none can have happened, so there is nothing to finish.
        if ((error as { code?: string }).code === 'auth/operation-not-supported-in-this-environment') return;
        throw error;
      }
    },
    signIn: () => signInWithGoogle(firebase),
    signOut: () => signOut(auth),
    openStore: ({ uid }) => {
      let pending = opening.get(uid);
      if (!pending) {
        pending = openOwnerStore(db, uid, defaultBudget);
        opening.set(uid, pending);
        pending.then(
          () => opening.delete(uid),
          () => opening.delete(uid),
        );
      }
      return pending;
    },
    saveProfile: (storeId, profile) => saveStoreProfile(db, storeId, profile),
    widgetOrigin: resolveWidgetOrigin(config.widgetOrigin, globalThis.location?.origin ?? ''),
    mountPreview: firebasePreview(firebase),
    listQuestions: (storeId, now) => listQuestions(db, storeId, now),
    deleteAllQuestions: (storeId) => deleteAllQuestions(db, storeId),
    loadCloudAnswersUsed: (storeId) => loadCloudAnswersUsed(db, storeId, new Date()),
    saveMonthlyBudget: (storeId, monthlyCloudBudget) => saveMonthlyBudget(db, storeId, monthlyCloudBudget),
  };
}
