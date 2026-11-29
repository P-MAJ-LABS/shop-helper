import { useCallback, useEffect, useState } from 'react';
import type { LoggedQuestion } from '../../data/questionEntry';
import type { Store } from '../../data/storeDocument';
import { reasonOf, type DashboardServices } from '../auth/services';
import { aggregateInsights } from '../insights/aggregate';
import { DeleteLog } from '../insights/DeleteLog';
import { InsightsEmpty, InsightsView } from '../insights/InsightsView';

interface InsightsPageProps {
  store: Store;
  services: Pick<DashboardServices, 'listQuestions' | 'deleteAllQuestions'>;
}

type Loaded = { kind: 'loading' } | { kind: 'loaded'; questions: LoggedQuestion[]; now: Date } | { kind: 'failed'; message: string };

/** The Insights page: what visitors asked over the last 90 days, and deleting the log. */
export function InsightsPage({ store, services }: InsightsPageProps) {
  const [loaded, setLoaded] = useState<Loaded>({ kind: 'loading' });
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(() => {
    let live = true;
    const now = new Date();
    services.listQuestions(store.id, now).then(
      (questions) => live && setLoaded({ kind: 'loaded', questions, now }),
      (error: unknown) =>
        live && setLoaded({ kind: 'failed', message: `Your questions couldn't be loaded. Please reload the page. (${reasonOf(error)})` }),
    );
    return () => {
      live = false;
    };
  }, [services, store.id]);

  useEffect(load, [load]);

  function deleted() {
    setNotice('All questions deleted.');
    setLoaded({ kind: 'loaded', questions: [], now: new Date() });
  }

  const insights = loaded.kind === 'loaded' ? aggregateInsights(loaded.questions, loaded.now) : null;

  return (
    <section className="card panel" aria-labelledby="insights-title" data-store-id={store.id}>
      <h1 id="insights-title" className="page-title">
        Insights
      </h1>
      <p className="muted">What your visitors asked over the last 90 days.</p>
      {notice && (
        <p className="save-status" role="status">
          {notice}
        </p>
      )}
      {loaded.kind === 'loading' && (
        <p className="muted" role="status">
          Loading questions…
        </p>
      )}
      {loaded.kind === 'failed' && (
        <p className="form-error" role="alert">
          {loaded.message}
        </p>
      )}
      {insights && (insights.total === 0 ? <InsightsEmpty /> : <InsightsView insights={insights} />)}
      {loaded.kind !== 'loading' && <DeleteLog remove={() => services.deleteAllQuestions(store.id)} onDeleted={deleted} />}
    </section>
  );
}
