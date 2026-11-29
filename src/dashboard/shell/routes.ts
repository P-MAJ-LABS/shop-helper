import { useEffect, useState } from 'react';

/** The dashboard pages, in navigation order. Each is a hash route: `#/store`, `#/embed`, … */
export const PAGES = [
  { id: 'store', label: 'Store' },
  { id: 'embed', label: 'Embed' },
  { id: 'insights', label: 'Insights' },
  { id: 'budget', label: 'Budget' },
] as const;

export type PageId = (typeof PAGES)[number]['id'];

export interface Route {
  page: PageId;
  /** A FAQ question to add to the Store editor (`#/store?faq=…`, from Insights' "Add as FAQ"). */
  faqQuestion: string | null;
}

/** Reads a location hash such as `#/store?faq=Do%20you%20ship%3F`. An unknown or empty hash is the Store editor. */
export function parseRoute(hash: string): Route {
  const path = hash.replace(/^#\/?/, '');
  const queryAt = path.indexOf('?');
  const name = queryAt === -1 ? path : path.slice(0, queryAt);
  const params = new URLSearchParams(queryAt === -1 ? '' : path.slice(queryAt + 1));
  const page = PAGES.find((candidate) => candidate.id === name)?.id ?? 'store';
  const faq = params.get('faq');
  return { page, faqQuestion: page === 'store' && faq && faq.trim() !== '' ? faq : null };
}

/** The hash of a page. Only the hash changes, so the page URL's query string (twin controls) is kept. */
export function pageHash(page: PageId): string {
  return `#/${page}`;
}

/** The hash that opens the Store editor with a new FAQ whose question is `question`. */
export function addFaqHash(question: string): string {
  return `#/store?faq=${encodeURIComponent(question)}`;
}

/** Changes the hash without a new history entry or a hashchange event; the query string stays. */
export function replaceHash(hash: string): void {
  const { pathname, search } = window.location;
  window.history.replaceState(window.history.state, '', `${pathname}${search}${hash}`);
}

/** The current route, following hash changes. */
export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseRoute(window.location.hash));
  useEffect(() => {
    const follow = () => setRoute(parseRoute(window.location.hash));
    window.addEventListener('hashchange', follow);
    return () => window.removeEventListener('hashchange', follow);
  }, []);
  return route;
}
