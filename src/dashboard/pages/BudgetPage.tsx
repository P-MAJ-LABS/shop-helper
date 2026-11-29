import type { Store } from '../../data/storeDocument';

/** The Budget page. A placeholder: the meter and the budget field come with the Budget chunk. */
export function BudgetPage({ store }: { store: Store }) {
  return (
    <section className="card panel" aria-labelledby="budget-title">
      <h1 id="budget-title" className="page-title">
        Budget
      </h1>
      <p className="muted">Monthly cloud answers allowed: {store.monthlyCloudBudget}.</p>
    </section>
  );
}
