// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from '../../../src/dashboard/App';
import { BUDGET_LABEL, BUDGET_MESSAGE, parseBudget } from '../../../src/dashboard/budget/budgetField';
import { fakeServices, type FakeServices } from '../fakeServices';

let services: FakeServices;

beforeEach(() => {
  window.history.replaceState(null, '', '/?twin=cloud#/budget');
  services = fakeServices({ signedInAs: 'owner-1' });
});

afterEach(cleanup);

async function openBudget() {
  render(<App services={services} />);
  await screen.findByRole('heading', { name: 'Budget' });
  return screen.findByTestId('budget-used');
}

const field = () => screen.getByLabelText(BUDGET_LABEL) as HTMLInputElement;

async function setBudget(text: string) {
  await userEvent.clear(field());
  if (text) await userEvent.type(field(), text);
  await userEvent.click(screen.getByRole('button', { name: 'Save' }));
}

describe('the Budget page', () => {
  it("shows this month's cloud answers used against the limit, and the budget in its field", async () => {
    const { id } = await services.openStore({ uid: 'owner-1' });
    services.usage.set(id, 7);
    const used = await openBudget();
    expect(used.textContent).toBe('7 / 300 cloud answers used');
    expect(services.loadCloudAnswersUsed).toHaveBeenCalledWith(id);
    expect(field().value).toBe('300');
  });

  it('saves a new budget, says "Saved", moves the meter, and keeps it after a reload', async () => {
    await openBudget();
    await setBudget('25');
    expect(await screen.findByText('Saved')).toBeTruthy();
    expect(services.saveMonthlyBudget).toHaveBeenCalledWith('store-1', 25);
    expect(screen.getByTestId('budget-used').textContent).toBe('0 / 25 cloud answers used');
    cleanup();
    await openBudget();
    expect(field().value).toBe('25');
  });

  it('accepts 0 and 100000', async () => {
    await openBudget();
    await setBudget('0');
    expect(await screen.findByText('Saved')).toBeTruthy();
    expect(screen.getByText('Cloud answers are off for your store.')).toBeTruthy();
    await setBudget('100000');
    expect(await screen.findByText('Saved')).toBeTruthy();
    expect(services.saveMonthlyBudget.mock.calls).toEqual([
      ['store-1', 0],
      ['store-1', 100000],
    ]);
  });

  it.each(['-1', '100001', '2.5', 'ten', '', '1e3'])('names the field inline and saves nothing for "%s"', async (text) => {
    await openBudget();
    await setBudget(text);
    const message = await screen.findByText(BUDGET_MESSAGE);
    expect(message.textContent).toContain(BUDGET_LABEL);
    expect(field().getAttribute('aria-invalid')).toBe('true');
    expect(field().getAttribute('aria-describedby')).toBe(message.id);
    expect(services.saveMonthlyBudget).not.toHaveBeenCalled();
    expect(screen.queryByText('Saved')).toBeNull();
    expect(services.stores.get('store-1')?.monthlyCloudBudget).toBe(300);
  });

  it('says what went wrong when the save itself fails', async () => {
    services.saveMonthlyBudget.mockRejectedValueOnce(new Error('offline'));
    await openBudget();
    await setBudget('40');
    expect((await screen.findByRole('alert')).textContent).toContain('Nothing was saved');
    expect(screen.queryByText('Saved')).toBeNull();
  });
});

describe('parseBudget', () => {
  it('reads whole numbers from 0 to 100000, spaces around them ignored', () => {
    expect(parseBudget('0')).toEqual({ value: 0 });
    expect(parseBudget(' 300 ')).toEqual({ value: 300 });
    expect(parseBudget('100000')).toEqual({ value: 100000 });
    for (const bad of ['', ' ', '-0', '+5', '100001', '1.0', '1,000', '0x10', 'Infinity']) {
      expect(parseBudget(bad)).toEqual({ error: BUDGET_MESSAGE });
    }
  });
});
