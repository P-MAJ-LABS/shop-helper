// @vitest-environment jsdom
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from '../../../src/dashboard/App';
import type { LoggedQuestion } from '../../../src/data/questionEntry';
import { emptyStoreProfile } from '../../../src/shared/storeSchema';
import type { Engine, Topic } from '../../../src/shared/types';
import { DEMO_QUESTIONS } from '../../../scripts/seed-demo.mjs';
import { fakeServices, type FakeServices } from '../fakeServices';

beforeEach(() => {
  window.history.replaceState(null, '', '/?twin=cloud#/insights');
});

afterEach(cleanup);

let next = 0;
function logged(question: string, topic: Topic, engine: Engine, answered: boolean, missing: string | null = null): LoggedQuestion {
  next += 1;
  return {
    id: `q${next}`,
    question,
    tags: { topic, products: [], missingProduct: missing },
    answered,
    engine,
    createdAt: new Date(Date.now() - 60_000 * (100 - next)),
  };
}

/** The demo store's seeded log, under the owner's store. */
function withDemoLog(services: FakeServices) {
  services.questions.set('store-1', [
    logged('Do you sell ashwagandha?', 'product', 'device', false, 'ashwagandha'),
    logged('Do you sell ashwagandha?', 'product', 'device', false, 'ashwagandha'),
    logged('Do you sell ashwagandha?', 'product', 'cloud', false, 'ashwagandha'),
    logged('Do you carry magnesium glycinate?', 'product', 'cloud', false, 'magnesium glycinate'),
    logged('Do you offer student discounts?', 'pricing', 'device', false),
    logged('What are your hours?', 'hours', 'device', true),
    logged('How much is the whey protein?', 'pricing', 'cloud', true),
    logged('What is your return policy?', 'returns', 'basic', true),
    logged('Is the creatine in stock?', 'product', 'device', true),
    // Older than 90 days: not counted.
    { ...logged('Old question?', 'other', 'basic', false, 'kale'), createdAt: new Date(Date.now() - 100 * 24 * 3600 * 1000) },
  ]);
}

function card(label: string) {
  return screen.getByRole('group', { name: label }).textContent ?? '';
}

describe('the Insights page', () => {
  it('shows the numbers and lists of the last 90 days', async () => {
    const services = fakeServices({ signedInAs: 'owner-1' });
    withDemoLog(services);
    render(<App services={services} />);
    await screen.findByRole('group', { name: 'Questions' });

    expect(card('Questions')).toContain('9');
    expect(card("Free on visitors' devices")).toContain('56%');
    expect(card('Cloud')).toContain('3');
    expect(card('Basic')).toContain('1');

    const stocking = within(screen.getByRole('region', { name: 'Consider stocking' })).getAllByRole('listitem');
    expect(stocking.map((row) => row.textContent)).toEqual(['ashwagandha3', 'magnesium glycinate1']);
    const top = within(screen.getByRole('region', { name: 'Top questions' })).getAllByRole('listitem');
    expect(top[0].textContent).toBe('Do you sell ashwagandha?3');
    const topics = within(screen.getByRole('region', { name: 'Questions per topic' })).getAllByRole('listitem');
    expect(topics[0].textContent).toBe('Products5');
    const unanswered = within(screen.getByRole('region', { name: "Couldn't answer" })).getAllByRole('listitem');
    expect(unanswered).toHaveLength(3);
    expect(unanswered[0].textContent).toContain('Do you offer student discounts?');
    expect(unanswered[2].textContent).toContain('Do you sell ashwagandha?');
    expect(within(unanswered[2]).getByLabelText('Asked 3 times')).toBeTruthy();
    expect(screen.getAllByRole('link', { name: 'Add as FAQ: Do you sell ashwagandha?' })).toHaveLength(1);
    expect(screen.queryByText('Old question?')).toBeNull();
  });

  it('"Add as FAQ" opens the Store editor with the question pre-filled', async () => {
    const services = fakeServices({ signedInAs: 'owner-1' });
    withDemoLog(services);
    render(<App services={services} />);
    const link = (await screen.findByRole('link', { name: 'Add as FAQ: Do you offer student discounts?' })) as HTMLAnchorElement;
    await act(async () => {
      window.location.hash = link.getAttribute('href') ?? '';
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    await screen.findByRole('form', { name: 'Store info' });
    const questions = screen.getAllByDisplayValue('Do you offer student discounts?');
    expect(questions).toHaveLength(1);
  });

  describe('with the seeded demo log in its seeded order (ashwagandha newest)', () => {
    function withSeededLog(services: FakeServices) {
      const now = Date.now();
      services.questions.set(
        'store-1',
        DEMO_QUESTIONS.map((entry, index) => ({
          id: `seed${index}`,
          question: entry.question,
          tags: { topic: entry.topic as Topic, products: entry.products, missingProduct: entry.missingProduct },
          answered: entry.answered,
          engine: entry.engine as Engine,
          createdAt: new Date(now - (index + 1) * 3600 * 1000),
        })),
      );
    }

    it('gives each "Add as FAQ" link its own name and its own target', async () => {
      const services = fakeServices({ signedInAs: 'owner-1' });
      withSeededLog(services);
      render(<App services={services} />);
      const region = await screen.findByRole('region', { name: "Couldn't answer" });
      const rows = within(region).getAllByRole('listitem');
      const links = rows.map((row) => within(row).getByRole('link', { name: /Add as FAQ/ }));
      const names = links.map((link) => link.getAttribute('aria-label') ?? link.textContent ?? '');
      const hrefs = links.map((link) => link.getAttribute('href') ?? '');
      expect(links).toHaveLength(3);
      expect(new Set(names).size).toBe(3);
      expect(new Set(hrefs).size).toBe(3);
      rows.forEach((row, index) => {
        const question = row.querySelector('.unanswered-text')?.textContent ?? '';
        expect(names[index]).toBe(`Add as FAQ: ${question}`);
        expect(hrefs[index]).toContain(encodeURIComponent(question));
        expect(new URLSearchParams(hrefs[index].split('?')[1]).get('faq')).toBe(question);
      });
    });

    for (const question of ['Do you offer student discounts?', 'Do you sell ashwagandha?', 'Do you carry magnesium glycinate?']) {
      it(`"Add as FAQ: ${question}" pre-fills exactly that question`, async () => {
        const services = fakeServices({ signedInAs: 'owner-1' });
        withSeededLog(services);
        const user = userEvent.setup();
        render(<App services={services} />);
        const region = await screen.findByRole('region', { name: "Couldn't answer" });
        const rows = within(region).getAllByRole('listitem');
        expect(rows.map((row) => row.querySelector('.unanswered-text')?.textContent)).toEqual([
          'Do you sell ashwagandha?',
          'Do you carry magnesium glycinate?',
          'Do you offer student discounts?',
        ]);
        await user.click(within(region).getByRole('link', { name: `Add as FAQ: ${question}` }));
        await screen.findByRole('form', { name: 'Store info' });
        expect(screen.getAllByDisplayValue(question)).toHaveLength(1);
      });
    }
  });

  describe('every "Couldn\'t answer" row opens a FAQ for its own question', () => {
    const tricky = [
      'Do you offer student discounts?',
      'Do you sell ashwagandha?',
      'Do you carry magnesium glycinate?',
      'Fish oil & krill oil: which is better?',
      'Is 100% whey + creatine OK? #gains',
      'Café "Größe" – ¿tienen proteína?',
      'a=b&faq=Do you sell ashwagandha?',
      `${'Why '.repeat(60)}?`,
    ];

    function withUnanswered(services: FakeServices) {
      services.questions.set('store-1', tricky.map((question) => logged(question, 'other', 'device', false)));
    }

    for (const question of tricky) {
      it(`clicking anywhere on the row for "${question.slice(0, 40)}" pre-fills exactly that question`, async () => {
        const services = fakeServices({ signedInAs: 'owner-1' });
        withUnanswered(services);
        const user = userEvent.setup();
        render(<App services={services} />);
        const region = await screen.findByRole('region', { name: "Couldn't answer" });
        const row = within(region)
          .getAllByRole('listitem')
          .find((item) => item.querySelector('.unanswered-text')?.textContent === question);
        expect(row).toBeTruthy();
        // One link per row, named for that row's question, and nothing else in the row is clickable.
        const links = within(row as HTMLElement).getAllByRole('link');
        expect(links).toHaveLength(1);
        expect(links[0].getAttribute('aria-label')).toBe(`Add as FAQ: ${question}`);

        await user.click(within(row as HTMLElement).getByText(question));
        await screen.findByRole('form', { name: 'Store info' });
        const added = screen.getAllByDisplayValue(question);
        expect(added).toHaveLength(1);
        for (const other of tricky.filter((candidate) => candidate !== question)) {
          expect(screen.queryAllByDisplayValue(other)).toHaveLength(0);
        }
      });
    }

    it('saves the pre-filled question with the answer the owner types', async () => {
      const services = fakeServices({ signedInAs: 'owner-1' });
      withDemoLog(services);
      // A store that already saves: a name and a contact, as the seeded demo store has.
      const profile = { ...emptyStoreProfile(), name: 'Sunrise Supplements', contact: { phone: '555-0100', email: '', address: '' } };
      services.stores.set('store-1', { id: 'store-1', ownerUid: 'owner-1', profile, monthlyCloudBudget: 300 });
      const user = userEvent.setup();
      render(<App services={services} />);
      await user.click(await screen.findByRole('link', { name: 'Add as FAQ: Do you offer student discounts?' }));
      const question = await screen.findByDisplayValue('Do you offer student discounts?');
      const faq = question.closest('[role="group"]') as HTMLElement;
      await user.type(within(faq).getByRole('textbox', { name: /answer/ }), 'Yes, 10% off with a student ID.');
      await user.click(screen.getByRole('button', { name: 'Save' }));
      await screen.findByText('Saved');
      const saved = services.saveProfile.mock.calls.at(-1)?.[1];
      expect(saved?.faqs.at(-1)).toEqual({ question: 'Do you offer student discounts?', answer: 'Yes, 10% off with a student ID.' });
    });
  });

  it('shows the explaining empty state for an empty log', async () => {
    const services = fakeServices({ signedInAs: 'owner-1' });
    render(<App services={services} />);
    const empty = await screen.findByTestId('insights-empty');
    expect(empty.textContent).toContain('snippet');
    expect(empty.textContent).toContain('demo shop');
    expect(screen.queryByRole('group', { name: 'Questions' })).toBeNull();
  });

  it('deletes every question only after DELETE is typed exactly, then shows the empty state', async () => {
    const services = fakeServices({ signedInAs: 'owner-1' });
    withDemoLog(services);
    const user = userEvent.setup();
    render(<App services={services} />);
    await screen.findByRole('group', { name: 'Questions' });

    await user.click(screen.getByRole('button', { name: 'Delete all questions' }));
    const confirm = screen.getByRole('button', { name: 'Delete every question' }) as HTMLButtonElement;
    const input = screen.getByLabelText('Type DELETE to confirm');
    for (const wrong of ['delete', 'DELETE ', 'DELET']) {
      await user.clear(input);
      await user.type(input, wrong);
      expect(confirm.disabled).toBe(true);
      await user.type(input, '{Enter}');
    }
    expect(services.deleteAllQuestions).not.toHaveBeenCalled();

    await user.clear(input);
    await user.type(input, 'DELETE');
    expect(confirm.disabled).toBe(false);
    await user.click(confirm);

    expect(services.deleteAllQuestions).toHaveBeenCalledWith('store-1');
    expect(services.questions.get('store-1')).toBeUndefined();
    await screen.findByTestId('insights-empty');
    expect(screen.getByRole('status').textContent).toBe('All questions deleted.');
  });

  it('says so when deleting fails, and keeps the questions shown', async () => {
    const services = fakeServices({ signedInAs: 'owner-1' });
    withDemoLog(services);
    services.deleteAllQuestions.mockRejectedValueOnce(new Error('offline'));
    const user = userEvent.setup();
    render(<App services={services} />);
    await screen.findByRole('group', { name: 'Questions' });
    await user.click(screen.getByRole('button', { name: 'Delete all questions' }));
    await user.type(screen.getByLabelText('Type DELETE to confirm'), 'DELETE');
    await user.click(screen.getByRole('button', { name: 'Delete every question' }));
    expect((await screen.findByRole('alert')).textContent).toContain("couldn't be deleted");
    expect(screen.queryByTestId('insights-empty')).toBeNull();
  });
});
