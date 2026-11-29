import type { Store } from '../../data/storeDocument';

/** The Embed page. A placeholder: the snippet, Copy and the live preview come with the Embed chunk. */
export function EmbedPage({ store }: { store: Store }) {
  return (
    <section className="card panel" aria-labelledby="embed-title">
      <h1 id="embed-title" className="page-title">
        Embed
      </h1>
      <p className="muted">The snippet for your website is on its way. Your store ID is {store.id}.</p>
    </section>
  );
}
