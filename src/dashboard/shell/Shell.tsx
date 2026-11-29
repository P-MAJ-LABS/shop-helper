import { useCallback, useEffect, useState, type MouseEvent } from 'react';
import type { Store } from '../../data/storeDocument';
import type { StoreProfile } from '../../shared/types';
import { reasonOf, type DashboardServices, type Owner } from '../auth/services';
import { BudgetPage } from '../pages/BudgetPage';
import { EmbedPage } from '../pages/EmbedPage';
import { InsightsPage } from '../pages/InsightsPage';
import { StoreEditor } from '../store/StoreEditor';
import { PAGES, pageHash, replaceHash, useRoute, type PageId, type Route } from './routes';

interface ShellProps {
  owner: Owner;
  services: DashboardServices;
}

type Opened = { store: Store } | { error: string } | null;

/** The signed-in dashboard: top bar, navigation and the current page. */
export function Shell({ owner, services }: ShellProps) {
  const route = useRoute();
  const [opened, setOpened] = useState<Opened>(null);

  useEffect(() => {
    let live = true;
    services.openStore(owner).then(
      (store) => live && setOpened({ store }),
      (error: unknown) => live && setOpened({ error: `Your store couldn't be opened. Please reload the page. (${reasonOf(error)})` }),
    );
    return () => {
      live = false;
    };
  }, [owner, services]);

  const store = opened && 'store' in opened ? opened.store : null;
  // The Store editor reports unsaved changes; a nav click then waits on the owner's choice.
  const [storeDirty, setStoreDirty] = useState(false);
  const [pendingHash, setPendingHash] = useState<string | null>(null);

  const storeDirtyChanged = useCallback((dirty: boolean) => {
    setStoreDirty(dirty);
    // Saved (or edited back) while the leave choice was up: nothing is waiting any more.
    if (!dirty) setPendingHash(null);
  }, []);

  function navigate(event: MouseEvent<HTMLAnchorElement>, page: PageId) {
    if (route.page === 'store' && page !== 'store' && storeDirty) {
      event.preventDefault();
      setPendingHash(pageHash(page));
    }
  }

  function leaveStore() {
    const hash = pendingHash;
    setPendingHash(null);
    setStoreDirty(false);
    if (hash) window.location.hash = hash;
  }

  function profileSaved(profile: StoreProfile) {
    setOpened((current) => (current && 'store' in current ? { store: { ...current.store, profile } } : current));
  }

  function budgetSaved(monthlyCloudBudget: number) {
    setOpened((current) => (current && 'store' in current ? { store: { ...current.store, monthlyCloudBudget } } : current));
  }

  return (
    <>
      <header className="topbar">
        <span className="topbar-logo">Shop Helper</span>
        <span className="topbar-store" data-testid="store-name">
          {store ? store.profile.name.trim() || 'Your store' : ''}
        </span>
        <button type="button" className="button button-quiet" onClick={() => void services.signOut()}>
          Sign out
        </button>
      </header>
      <div className="dashboard">
        <nav className="nav" aria-label="Dashboard">
          {PAGES.map(({ id, label }) => (
            <a
              key={id}
              href={pageHash(id)}
              className="nav-link"
              aria-current={route.page === id ? 'page' : undefined}
              onClick={(event) => navigate(event, id)}
            >
              {label}
            </a>
          ))}
        </nav>
        <main className="content">
          {opened === null && (
            <p className="muted" role="status">
              Opening your store…
            </p>
          )}
          {opened && 'error' in opened && (
            <p className="form-error" role="alert">
              {opened.error}
            </p>
          )}
          {store && (
            <CurrentPage
              route={route}
              store={store}
              services={services}
              onProfileSaved={profileSaved}
              onBudgetSaved={budgetSaved}
              onStoreDirtyChange={storeDirtyChanged}
              leavingStore={pendingHash !== null}
              onLeaveStore={leaveStore}
            />
          )}
        </main>
      </div>
    </>
  );
}

interface CurrentPageProps {
  route: Route;
  store: Store;
  services: DashboardServices;
  onProfileSaved: (profile: StoreProfile) => void;
  onBudgetSaved: (monthlyCloudBudget: number) => void;
  onStoreDirtyChange: (dirty: boolean) => void;
  leavingStore: boolean;
  onLeaveStore: () => void;
}

function CurrentPage({ route, store, services, onProfileSaved, onBudgetSaved, onStoreDirtyChange, leavingStore, onLeaveStore }: CurrentPageProps) {
  const storeId = store.id;
  // Stable per store, so the Budget page loads the usage once when it opens, not on every render.
  const loadUsed = useCallback(() => services.loadCloudAnswersUsed(storeId), [services, storeId]);
  switch (route.page) {
    case 'store':
      return (
        <StoreEditor
          store={store}
          faqQuestion={route.faqQuestion}
          // Once the FAQ is added the hash drops it, so a reload does not add it again.
          onFaqAdded={() => replaceHash(pageHash('store'))}
          save={(profile) => services.saveProfile(store.id, profile)}
          onSaved={onProfileSaved}
          onDirtyChange={onStoreDirtyChange}
          leaving={leavingStore}
          onLeave={onLeaveStore}
        />
      );
    case 'embed':
      return <EmbedPage store={store} services={services} />;
    case 'insights':
      return <InsightsPage store={store} services={services} />;
    case 'budget':
      return (
        <BudgetPage
          store={store}
          loadUsed={loadUsed}
          save={(monthlyCloudBudget) => services.saveMonthlyBudget(store.id, monthlyCloudBudget)}
          onSaved={onBudgetSaved}
        />
      );
  }
}
