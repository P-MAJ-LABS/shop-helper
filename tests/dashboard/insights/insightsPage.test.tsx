// @vitest-environment jsdom
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from '../../../src/dashboard/App';
import type { LoggedQuestion } from '../../../src/data/questionEntry';
import type { Engine, Topic } from '../../../src/shared/types';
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
