import type { Store } from '../../data/storeDocument';

/** The Insights page. A placeholder: the numbers and lists come with the Insights chunk. */
export function InsightsPage({ store }: { store: Store }) {
  return (
    <section className="card panel" aria-labelledby="insights-title" data-store-id={store.id}>
      <h1 id="insights-title" className="page-title">
        Insights
      </h1>
      <p className="muted">What your visitors ask will show here.</p>
    </section>
  );
}
