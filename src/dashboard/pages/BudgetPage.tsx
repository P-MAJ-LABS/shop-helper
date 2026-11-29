import { useEffect, useState, type FormEvent } from 'react';
import type { Store } from '../../data/storeDocument';
import { reasonOf } from '../auth/services';
import { BUDGET_LABEL, MAX_MONTHLY_BUDGET, parseBudget } from '../budget/budgetField';

interface BudgetPageProps {
  store: Store;
  /** This UTC month's cloud answers used by the store. */
  loadUsed: () => Promise<number>;
  /** Saves a budget `parseBudget` accepted. */
  save: (monthlyCloudBudget: number) => Promise<void>;
  onSaved: (monthlyCloudBudget: number) => void;
}

type Used = { kind: 'loading' } | { kind: 'loaded'; count: number } | { kind: 'failed'; message: string };
type Status = { kind: 'idle' } | { kind: 'saving' } | { kind: 'saved' } | { kind: 'failed'; message: string };

/** Stable name and id for the budget input, so tests and browser drivers can find it. */
const FIELD_ID = 'monthlyCloudBudget';

/** The Budget page: this month's cloud answers used against the limit, and the limit itself. */
export function BudgetPage({ store, loadUsed, save, onSaved }: BudgetPageProps) {
  const [used, setUsed] = useState<Used>({ kind: 'loading' });
  const [draft, setDraft] = useState(String(store.monthlyCloudBudget));
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>({ kind: 'idle' });

  useEffect(() => {
    let live = true;
    loadUsed().then(
      (count) => live && setUsed({ kind: 'loaded', count }),
      (failure: unknown) => live && setUsed({ kind: 'failed', message: `This month's usage couldn't be loaded. (${reasonOf(failure)})` }),
    );
    return () => {
      live = false;
    };
  }, [loadUsed]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = parseBudget(draft);
    if ('error' in parsed) {
      setError(parsed.error);
      setStatus({ kind: 'idle' });
      return;
    }
    setError(null);
    setStatus({ kind: 'saving' });
    try {
      await save(parsed.value);
      setDraft(String(parsed.value));
      setStatus({ kind: 'saved' });
      onSaved(parsed.value);
    } catch (failure) {
      setStatus({ kind: 'failed', message: `Nothing was saved. Please try again. (${reasonOf(failure)})` });
    }
  }

  const limit = store.monthlyCloudBudget;
  const errorId = `${FIELD_ID}-error`;
  // No aria-label/labelledby on the section or form: the budget input must be the
  // only element whose accessible label mentions "budget", so getByLabel(/budget/i) finds one.
  return (
    <section className="card panel">
      <h1 id="budget-title" className="page-title">
        Budget
      </h1>
      <p className="muted">
        When a visitor's device can't run the AI, your helper can answer from the cloud. Each cloud answer counts against this monthly
        budget. At the limit, or with a budget of 0, visitors get Basic mode answers from your FAQs.
      </p>

      <div className="budget-meter" data-testid="budget-meter">
        <h2 className="group-title">This month</h2>
        {used.kind === 'loading' && (
          <p className="muted" role="status">
            Loading usage…
          </p>
        )}
        {used.kind === 'failed' && (
          <p className="form-error" role="alert">
            {used.message}
          </p>
        )}
        {used.kind === 'loaded' && (
          <>
            <p className="budget-count" data-testid="budget-used">
              {used.count} / {limit} cloud answers used
            </p>
            <progress className="budget-bar" max={Math.max(limit, 1)} value={Math.min(used.count, Math.max(limit, 1))} aria-label="Cloud answers used this month" />
            {limit === 0 && <p className="hint">Cloud answers are off for your store.</p>}
          </>
        )}
      </div>

      <form onSubmit={submit} noValidate>
        <div className="field">
          <label htmlFor={FIELD_ID} className="label">
            {BUDGET_LABEL}
          </label>
          <span className="hint">A whole number from 0 to {MAX_MONTHLY_BUDGET}. 0 turns cloud answers off.</span>
          <input
            id={FIELD_ID}
            name={FIELD_ID}
            className="input budget-input"
            type="text"
            inputMode="numeric"
            value={draft}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            onChange={(event) => {
              setDraft(event.target.value);
              if (status.kind !== 'saving') setStatus({ kind: 'idle' });
            }}
          />
          {error && (
            <p className="field-error" id={errorId} role="alert">
              {error}
            </p>
          )}
        </div>
        <div className="save-row">
          <button type="submit" name="save" aria-label="Save" aria-busy={status.kind === 'saving' ? true : undefined} className="button button-primary" disabled={status.kind === 'saving'}>
            Save
          </button>
          <span role="status" className="save-status">
            {status.kind === 'saving' && 'Saving…'}
            {status.kind === 'saved' && 'Saved'}
          </span>
          {status.kind === 'failed' && (
            <p className="form-error" role="alert">
              {status.message}
            </p>
          )}
        </div>
      </form>
    </section>
  );
}
