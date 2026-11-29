import type { LoggedQuestion } from '../../data/questionEntry';
import type { Store } from '../../data/storeDocument';
import type { StoreProfile } from '../../shared/types';

/** The signed-in owner, as the dashboard needs them. */
export interface Owner {
  /** The Firebase Auth uid: the store is keyed to it (constitution 5). */
  uid: string;
}

/**
 * Everything the dashboard asks of Firebase, in one place, so its screens
 * can be driven in tests by an in-memory stand-in. The real one is
 * `firebaseServices` (firebaseServices.ts). Later pages add what they need.
 */
export interface DashboardServices {
  /** True on the local emulators: the footer says "Local emulator mode". */
  emulatorMode: boolean;
  /** Calls `listener` with the owner now and on every sign-in and sign-out; gives the unsubscribe. */
  watchOwner(listener: (owner: Owner | null) => void): () => void;
  /** Finishes a redirect sign-in the page came back from; rejects when it failed. */
  finishSignIn(): Promise<void>;
  /** Starts Google sign-in (a redirect to the Auth emulator page in emulator mode). */
  signIn(): Promise<void>;
  signOut(): Promise<void>;
  /** The owner's store, created with an empty profile and the default budget on their first sign-in. */
  openStore(owner: Owner): Promise<Store>;
  /** Saves a profile that `validateStoreProfile` passed. */
  saveProfile(storeId: string, profile: StoreProfile): Promise<void>;
  /** The URL the Embed snippet points at: `VITE_WIDGET_ORIGIN`, or the dashboard's own origin when unset. */
  widgetOrigin: string;
  /**
   * Starts the real widget for the saved store inside `container` (the Embed
   * page's live preview), with the dashboard URL's query for the AI twin;
   * gives the function that takes it away.
   */
  mountPreview(container: HTMLElement, storeId: string, search: string): () => void;
  /** The store's logged questions of the last 90 days before `now`, newest first (Insights). */
  listQuestions(storeId: string, now: Date): Promise<LoggedQuestion[]>;
  /** Removes every logged question of the store. The owner has confirmed. */
  deleteAllQuestions(storeId: string): Promise<void>;
  /** How many cloud answers the store has used in the current UTC month. */
  loadCloudAnswersUsed(storeId: string): Promise<number>;
  /** Saves a monthly cloud budget `parseBudget` accepted (a whole number 0–100000). */
  saveMonthlyBudget(storeId: string, monthlyCloudBudget: number): Promise<void>;
}

/** An error as words for the owner. */
export function reasonOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
