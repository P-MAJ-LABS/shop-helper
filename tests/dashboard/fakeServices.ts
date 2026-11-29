import { vi } from 'vitest';
import type { DashboardServices, Owner } from '../../src/dashboard/auth/services';
import type { LoggedQuestion } from '../../src/data/questionEntry';
import type { Store } from '../../src/data/storeDocument';
import { emptyStoreProfile } from '../../src/shared/storeSchema';
import type { StoreProfile } from '../../src/shared/types';

/**
 * The dashboard's services in memory: one owner who can sign in and out, and
 * stores kept in a map that outlives a re-render, the way Firestore outlives
 * a page reload.
 */
export interface FakeServices extends DashboardServices {
  stores: Map<string, Store>;
  /** Each store's logged questions, by store ID, as the log holds them. */
  questions: Map<string, LoggedQuestion[]>;
  /** Signs the owner in or out, as the Auth state listener would report it. */
  setOwner(owner: Owner | null): void;
  saveProfile: ReturnType<typeof vi.fn<(storeId: string, profile: StoreProfile) => Promise<void>>>;
  deleteAllQuestions: ReturnType<typeof vi.fn<(storeId: string) => Promise<void>>>;
  /** This month's cloud answers used, per store ID; a store not listed has used none. */
  usage: Map<string, number>;
  saveMonthlyBudget: ReturnType<typeof vi.fn<(storeId: string, monthlyCloudBudget: number) => Promise<void>>>;
}

export function fakeServices(options: { emulatorMode?: boolean; signedInAs?: string | null } = {}): FakeServices {
  const listeners = new Set<(owner: Owner | null) => void>();
  let owner: Owner | null = options.signedInAs ? { uid: options.signedInAs } : null;
  const stores = new Map<string, Store>();
  const questions = new Map<string, LoggedQuestion[]>();
  const usage = new Map<string, number>();
  const setOwner = (next: Owner | null) => {
    owner = next;
    for (const listener of listeners) listener(owner);
  };

  return {
    emulatorMode: options.emulatorMode ?? false,
    stores,
    questions,
    usage,
    setOwner,
    watchOwner(listener) {
      listeners.add(listener);
      listener(owner);
      return () => listeners.delete(listener);
    },
    finishSignIn: async () => {},
    signIn: vi.fn(async () => {}),
    signOut: vi.fn(async () => setOwner(null)),
    openStore: vi.fn(async ({ uid }: Owner) => {
      const found = [...stores.values()].find((store) => store.ownerUid === uid);
      if (found) return structuredClone(found);
      const created: Store = { id: `store-${stores.size + 1}`, ownerUid: uid, profile: emptyStoreProfile(), monthlyCloudBudget: 300 };
      stores.set(created.id, created);
      return structuredClone(created);
    }),
    widgetOrigin: 'https://widget.example.test',
    mountPreview: vi.fn<(container: HTMLElement, storeId: string, search: string) => () => void>(() => () => {}),
    saveProfile: vi.fn(async (storeId: string, profile: StoreProfile) => {
      const store = stores.get(storeId);
      if (!store) throw new Error(`no store ${storeId}`);
      stores.set(storeId, { ...store, profile: structuredClone(profile) });
    }),
    listQuestions: vi.fn(async (storeId: string) =>
      [...(questions.get(storeId) ?? [])].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()),
    ),
    deleteAllQuestions: vi.fn(async (storeId: string) => {
      questions.delete(storeId);
    }),
    loadCloudAnswersUsed: vi.fn(async (storeId: string) => usage.get(storeId) ?? 0),
    saveMonthlyBudget: vi.fn(async (storeId: string, monthlyCloudBudget: number) => {
      const store = stores.get(storeId);
      if (!store) throw new Error(`no store ${storeId}`);
      stores.set(storeId, { ...store, monthlyCloudBudget });
    }),
  };
}
