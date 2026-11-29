import { useEffect, useRef, useState } from 'react';
import type { Store } from '../../data/storeDocument';
import type { DashboardServices } from '../auth/services';
import { embedSnippet } from '../embed/snippet';

interface EmbedPageProps {
  store: Store;
  services: Pick<DashboardServices, 'widgetOrigin' | 'mountPreview'>;
}

type CopyStatus = 'idle' | 'copied' | 'failed';

/** Copies with the Clipboard API, or, where it is missing (plain http), by selecting the text. */
async function copyText(text: string, fallback: HTMLTextAreaElement | null): Promise<void> {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  if (!fallback) throw new Error('nothing to copy from');
  fallback.focus();
  fallback.select();
  if (!document.execCommand('copy')) throw new Error('the browser refused to copy');
}

/** The Embed page: the snippet for the shop's website, Copy, and the real widget running on the saved store info. */
export function EmbedPage({ store, services }: EmbedPageProps) {
  const snippet = embedSnippet(services.widgetOrigin, store.id);
  const [copy, setCopy] = useState<CopyStatus>('idle');
  const snippetRef = useRef<HTMLTextAreaElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const { mountPreview } = services;
  // The preview reads the saved store, so it starts again whenever the saved info changes.
  const saved = JSON.stringify(store.profile);

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    return mountPreview(frame, store.id, window.location.search);
  }, [mountPreview, store.id, saved]);

  useEffect(() => {
    if (copy !== 'copied') return;
    const timer = setTimeout(() => setCopy('idle'), 3000);
    return () => clearTimeout(timer);
  }, [copy]);

  async function onCopy() {
    try {
      await copyText(snippet, snippetRef.current);
      setCopy('copied');
    } catch {
      setCopy('failed');
    }
  }

  return (
    <section className="card panel" aria-labelledby="embed-title">
      <h1 id="embed-title" className="page-title">
        Embed
      </h1>
      <p className="muted">
        Paste this line into your website, just before <code>&lt;/body&gt;</code>. The chat button then appears on that page.
      </p>
      <label className="label" htmlFor="embed-snippet">
        Your snippet
      </label>
      <textarea
        id="embed-snippet"
        ref={snippetRef}
        className="input snippet"
        readOnly
        rows={3}
        value={snippet}
        data-testid="embed-snippet"
        onFocus={(event) => event.currentTarget.select()}
      />
      <div className="save-row">
        <button type="button" className="button button-primary" onClick={() => void onCopy()}>
          Copy
        </button>
        <span role="status" className="save-status">
          {copy === 'copied' && 'Copied'}
        </span>
      </div>
      {copy === 'failed' && (
        <p className="form-error" role="alert">
          Couldn't copy. Select the snippet and copy it yourself.
        </p>
      )}

      <h2 className="group-title preview-title" id="preview-title">
        Live preview
      </h2>
      <p className="muted">This is the real chat helper, using your saved store info. Try a question.</p>
      <div ref={frameRef} className="preview-frame" role="region" aria-labelledby="preview-title" data-testid="embed-preview" />
    </section>
  );
}
