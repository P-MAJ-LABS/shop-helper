import { useState, type FormEvent } from 'react';
import { reasonOf } from '../auth/services';

/** The word the owner types to confirm (constitution 11). */
export const CONFIRM_WORD = 'DELETE';

type Status = { kind: 'closed' } | { kind: 'confirming' } | { kind: 'deleting' } | { kind: 'failed'; message: string };

interface DeleteLogProps {
  /** Removes every logged question. */
  remove: () => Promise<void>;
  /** Called once every question is gone. */
  onDeleted: () => void;
}

/** "Delete all questions", which only runs once the owner has typed DELETE exactly. */
export function DeleteLog({ remove, onDeleted }: DeleteLogProps) {
  const [status, setStatus] = useState<Status>({ kind: 'closed' });
  const [typed, setTyped] = useState('');

  function close() {
    setTyped('');
    setStatus({ kind: 'closed' });
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (typed !== CONFIRM_WORD || status.kind === 'deleting') return;
    setStatus({ kind: 'deleting' });
    try {
      await remove();
      close();
      onDeleted();
    } catch (error) {
      setStatus({ kind: 'failed', message: `The questions couldn't be deleted. Please try again. (${reasonOf(error)})` });
    }
  }

  if (status.kind === 'closed') {
    return (
      <section className="delete-log" aria-label="Delete the log">
        <button type="button" className="button button-danger" onClick={() => setStatus({ kind: 'confirming' })}>
          Delete all questions
        </button>
      </section>
    );
  }

  return (
    <section className="delete-log" aria-label="Delete the log">
      <form className="delete-confirm" aria-label="Confirm deleting all questions" onSubmit={(event) => void submit(event)}>
        <p>This removes every question your visitors have asked. It can't be undone.</p>
        <label className="field" htmlFor="delete-confirm-input">
          <span className="label">Type {CONFIRM_WORD} to confirm</span>
          <input
            id="delete-confirm-input"
            className="input"
            autoComplete="off"
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
          />
        </label>
        <div className="row-actions">
          <button type="submit" className="button button-danger" disabled={typed !== CONFIRM_WORD || status.kind === 'deleting'}>
            {status.kind === 'deleting' ? 'Deleting…' : 'Delete every question'}
          </button>
          <button type="button" className="button button-quiet" onClick={close}>
            Cancel
          </button>
        </div>
        {status.kind === 'failed' && (
          <p className="form-error" role="alert">
            {status.message}
          </p>
        )}
      </form>
    </section>
  );
}
