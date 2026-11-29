// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from '../../../src/dashboard/App';
import { addFaqHash, pageHash, parseRoute } from '../../../src/dashboard/shell/routes';
import { fakeServices } from '../fakeServices';

beforeEach(() => {
  window.history.replaceState(null, '', '/?twin=cloud');
});

afterEach(cleanup);

/** Follows a link the way a browser does: only the hash changes, then hashchange fires. */
async function follow(name: string) {
  const link = screen.getByRole('link', { name }) as HTMLAnchorElement;
  await act(async () => {
    window.location.hash = link.getAttribute('href') ?? '';
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });
}

describe('the dashboard shell', () => {
  it('has the top bar and the four pages in the navigation, landing on Store', async () => {
    const services = fakeServices({ signedInAs: 'owner-1' });
    render(<App services={services} />);
    await screen.findByRole('form', { name: 'Store info' });
    const banner = screen.getByRole('banner');
    expect(banner.textContent).toContain('Shop Helper');
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeTruthy();
    const links = screen.getAllByRole('link').map((link) => [link.textContent, link.getAttribute('href')]);
    expect(links).toEqual([
      ['Store', '#/store'],
      ['Embed', '#/embed'],
      ['Insights', '#/insights'],
      ['Budget', '#/budget'],
    ]);
    expect(screen.getByRole('link', { name: 'Store' }).getAttribute('aria-current')).toBe('page');
  });

  it('shows the store name in the top bar', async () => {
    const services = fakeServices({ signedInAs: 'owner-1' });
    services.stores.set('s', {
      id: 's',
      ownerUid: 'owner-1',
      monthlyCloudBudget: 300,
      profile: { ...(await services.openStore({ uid: 'x' })).profile, name: 'Sunrise Nutrition' },
    });
    render(<App services={services} />);
    await screen.findByRole('form', { name: 'Store info' });
    expect(screen.getByTestId('store-name').textContent).toBe('Sunrise Nutrition');
  });

  it('moves between the pages on hash routes and keeps the query string', async () => {
    render(<App services={fakeServices({ signedInAs: 'owner-1' })} />);
    await screen.findByRole('form', { name: 'Store info' });
    for (const [name, title] of [
      ['Embed', 'Embed'],
      ['Insights', 'Insights'],
      ['Budget', 'Budget'],
      ['Store', 'Store info'],
    ]) {
      await follow(name);
      expect(screen.getByRole('heading', { level: 1, name: title })).toBeTruthy();
      expect(screen.getByRole('link', { name }).getAttribute('aria-current')).toBe('page');
      expect(window.location.search).toBe('?twin=cloud');
    }
  });

  it('signs out back to the landing card', async () => {
    render(<App services={fakeServices({ signedInAs: 'owner-1' })} />);
    await screen.findByRole('form', { name: 'Store info' });
    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(await screen.findByRole('button', { name: 'Sign in with Google' })).toBeTruthy();
  });
});

describe('the routes', () => {
  it('reads each page, and anything else as Store', () => {
    expect(parseRoute('#/embed').page).toBe('embed');
    expect(parseRoute('#/budget').page).toBe('budget');
    expect(parseRoute('').page).toBe('store');
    expect(parseRoute('#/nowhere').page).toBe('store');
    expect(pageHash('insights')).toBe('#/insights');
  });

  it('carries a FAQ question to the Store editor only', () => {
    const question = 'Do you carry magnesium glycinate? & more';
    expect(parseRoute(addFaqHash(question))).toEqual({ page: 'store', faqQuestion: question });
    expect(parseRoute('#/store?faq=').faqQuestion).toBeNull();
    expect(parseRoute('#/embed?faq=x').faqQuestion).toBeNull();
  });
});
