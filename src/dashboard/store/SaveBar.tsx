export type SaveStatus = { kind: 'idle' } | { kind: 'saving' } | { kind: 'saved' } | { kind: 'failed'; message: string };

interface SaveBarProps {
  status: SaveStatus;
  /** The form differs from what was last saved. */
  dirty: boolean;
  /** The owner asked to leave the editor with unsaved changes: show the choice. */
  leaving: boolean;
  onSaveAndContinue: () => void;
  onLeave: () => void;
}

/** The bar pinned to the bottom of the Store editor: Save, whether anything is unsaved, and the leave-with-changes choice. */
export function SaveBar({ status, dirty, leaving, onSaveAndContinue, onLeave }: SaveBarProps) {
  const saving = status.kind === 'saving';
  return (
    <div className="save-bar" data-testid="save-bar">
      {leaving && dirty && (
        <div className="leave-notice" role="alert">
          <p>You have unsaved changes. Save them first, or leave without saving.</p>
          <div className="leave-actions">
            <button type="button" className="button button-primary" onClick={onSaveAndContinue} disabled={saving}>
              Save and continue
            </button>
            <button type="button" className="button button-secondary" onClick={onLeave}>
              Leave without saving
            </button>
          </div>
        </div>
      )}
      <div className="save-row">
        <button type="submit" name="save" aria-label="Save" className="button button-primary" disabled={saving}>
          {saving ? 'Saving…' : 'Save'}
        </button>
        <span role="status" className="save-status">
          {dirty ? 'Unsaved changes' : status.kind === 'saved' ? 'Saved' : ''}
        </span>
      </div>
      {status.kind === 'failed' && (
        <p className="form-error" role="alert">
          {status.message}
        </p>
      )}
    </div>
  );
}
