// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../../src/dashboard/App';
import { demoStoreProfile } from '../../../src/shared/fixtures';
import { STORE_LIMITS } from '../../../src/shared/storeSchema';
import { fakeServices, type FakeServices } from '../fakeServices';

let services: FakeServices;

beforeEach(() => {
  window.history.replaceState(null, '', '/?twin=device#/store');
  services = fakeServices({ signedInAs: 'owner-1' });
});

afterEach(cleanup);

async function openEditor() {
  render(<App services={services} />);
  return screen.findByRole('form', { name: 'Store info' });
}

/** Unmounts and mounts again with the same stored data: what a reload does. */
async function reload() {
  cleanup();
  return openEditor();
}

const label = (name: string) => screen.getByLabelText(name) as HTMLInputElement;

async function type(name: string, text: string) {
  await userEvent.clear(label(name));
  if (text) await userEvent.type(label(name), text);
}

describe('the Store editor', () => {
  it('opens for a first sign-in with an empty profile and the default budget', async () => {
    await openEditor();
    expect(services.openStore).toHaveBeenCalledWith({ uid: 'owner-1' });
    const [store] = services.stores.values();
    expect(store.monthlyCloudBudget).toBe(300);
    expect(label('Store name').value).toBe('');
    expect(label('Accent colour').value).toBe('#2E8B57');
  });

  it('saves every field, says "Saved", and shows the saved values after a reload', async () => {
    await openEditor();
    await type('Store name', 'Corner Shop');
    await type('Short description', 'Fresh snacks');
    await type('Hours', 'Mon–Fri 8–6');
    await type('Phone', '555-0100');
    await type('Email', 'hi@corner.test');
    await type('Address', '1 Elm St');
    await userEvent.click(screen.getByRole('button', { name: 'Add product' }));
    await type('Product 1 name', 'Granola');
    await type('Product 1 price', '$4.50');
    await type('Product 1 description', 'Oat granola');
    await userEvent.click(screen.getByLabelText('In stock'));
    await userEvent.click(screen.getByRole('button', { name: 'Add FAQ' }));
    await type('FAQ 1 question', 'Do you deliver?');
    await type('FAQ 1 answer', 'Yes, nearby.');
    await type('Shipping policy', 'Local only');
    await type('Returns policy', '7 days');
    await type('Other policies', 'No pets');
    await type('Accent colour', '#123ABC');
    await type('Greeting', 'Hello there!');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect((await screen.findByRole('status')).textContent).toBe('Saved');
    const expected = {
      name: 'Corner Shop',
      description: 'Fresh snacks',
      hours: 'Mon–Fri 8–6',
      contact: { phone: '555-0100', email: 'hi@corner.test', address: '1 Elm St' },
      products: [{ name: 'Granola', price: '$4.50', description: 'Oat granola', inStock: false }],
      faqs: [{ question: 'Do you deliver?', answer: 'Yes, nearby.' }],
      policies: { shipping: 'Local only', returns: '7 days', other: 'No pets' },
      accentColor: '#123ABC',
      greeting: 'Hello there!',
    };
    expect(services.saveProfile).toHaveBeenCalledWith('store-1', expected);
    expect(screen.getByTestId('store-name').textContent).toBe('Corner Shop');

    await reload();
    expect(label('Store name').value).toBe('Corner Shop');
    expect(label('Product 1 price').value).toBe('$4.50');
    expect((screen.getByLabelText('In stock') as HTMLInputElement).checked).toBe(false);
    expect(label('FAQ 1 answer').value).toBe('Yes, nearby.');
    expect(label('Other policies').value).toBe('No pets');
    expect(label('Greeting').value).toBe('Hello there!');
  });

  it('names each invalid field inline and saves nothing until they are fixed', async () => {
    await openEditor();
    await type('Accent colour', 'green');
    await userEvent.click(screen.getByRole('button', { name: 'Add FAQ' }));
    await userEvent.click(label('FAQ 1 answer'));
    await userEvent.paste('x'.repeat(STORE_LIMITS.faqAnswer + 1));
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    const summary = await screen.findByRole('alert');
    expect(summary.textContent).toContain('Store name is required.');
    expect(summary.textContent).toContain('Contact needs at least one of phone, email or address.');
    expect(summary.textContent).toContain('Accent colour must be a hex colour');
    expect(summary.textContent).toContain('FAQ 1 answer is too long');
    // Each message also sits beside its own field.
    expect(label('Store name').getAttribute('aria-invalid')).toBe('true');
    expect(document.getElementById(label('Store name').getAttribute('aria-describedby') ?? '')?.textContent).toBe(
      'Store name is required.',
    );
    expect(services.saveProfile).not.toHaveBeenCalled();
    expect(screen.getByRole('status').textContent).toBe('Unsaved changes');

    await type('Store name', 'Fixed Shop');
    await type('Email', 'a@b.test');
    await type('Accent colour', '#2E8B57');
    await type('FAQ 1 answer', 'Short now');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect((await screen.findByRole('status')).textContent).toBe('Saved');
    expect(services.saveProfile).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('says what went wrong when the save itself fails', async () => {
    services.saveProfile.mockRejectedValueOnce(new Error('permission-denied'));
    await openEditor();
    await type('Store name', 'Shop');
    await type('Phone', '1');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Nothing was saved');
    expect(alert.textContent).toContain('permission-denied');
    expect(screen.getByRole('status').textContent).toBe('Unsaved changes');
  });

  it('keeps Save in a bar pinned to the bottom of the editor card', async () => {
    const form = await openEditor();
    const bar = screen.getByTestId('save-bar');
    expect(bar.parentElement).toBe(form);
    expect(form.lastElementChild).toBe(bar);
    expect(within(bar).getByRole('button', { name: 'Save' })).toBeTruthy();
    expect(bar.className).toBe('save-bar');
  });

  it('shows "Unsaved changes" after an edit and "Saved" once saved', async () => {
    await openEditor();
    expect(screen.getByRole('status').textContent).toBe('');
    await type('Store name', 'Corner Shop');
    expect(screen.getByRole('status').textContent).toBe('Unsaved changes');
    await type('Phone', '555-0100');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect((await screen.findByText('Saved')).getAttribute('role')).toBe('status');
    expect(screen.getByRole('status').textContent).toBe('Saved');
    // Editing back to what is saved is not an unsaved change.
    await type('Store name', 'Corner Sho');
    expect(screen.getByRole('status').textContent).toBe('Unsaved changes');
    await type('Store name', 'Corner Shop');
    expect(screen.getByRole('status').textContent).not.toBe('Unsaved changes');
  });

  it('asks before leaving with unsaved changes, and "Leave without saving" leaves', async () => {
    await openEditor();
    await userEvent.click(screen.getByRole('link', { name: 'Insights' }));
    // Nothing unsaved: the link just goes.
    expect(window.location.hash).toBe('#/insights');
    await userEvent.click(screen.getByRole('link', { name: 'Store' }));
    await screen.findByRole('form', { name: 'Store info' });

    await type('Store name', 'Half typed');
    await userEvent.click(screen.getByRole('link', { name: 'Embed' }));
    expect(window.location.hash).toBe('#/store');
    expect(screen.getByRole('alert').textContent).toContain('You have unsaved changes. Save them first, or leave without saving.');
    expect(screen.getByRole('button', { name: 'Save and continue' })).toBeTruthy();

    await userEvent.click(screen.getByRole('button', { name: 'Leave without saving' }));
    expect(window.location.hash).toBe('#/embed');
    expect(services.saveProfile).not.toHaveBeenCalled();
    expect(screen.queryByRole('form', { name: 'Store info' })).toBeNull();
  });

  it('"Save and continue" saves, then goes where the owner was headed', async () => {
    await openEditor();
    await type('Store name', 'Corner Shop');
    await userEvent.click(screen.getByRole('link', { name: 'Budget' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save and continue' }));
    // Validation still applies: no contact yet, so nothing is saved and the editor stays.
    expect(services.saveProfile).not.toHaveBeenCalled();
    expect(window.location.hash).toBe('#/store');
    expect(screen.getAllByRole('alert').some((alert) => alert.textContent?.includes('Contact needs at least one of phone, email or address.'))).toBe(true);

    await type('Phone', '555-0100');
    await userEvent.click(screen.getByRole('link', { name: 'Budget' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save and continue' }));
    await waitFor(() => expect(window.location.hash).toBe('#/budget'));
    expect(services.saveProfile).toHaveBeenCalledTimes(1);
    expect(services.saveProfile.mock.calls[0][1]).toMatchObject({ name: 'Corner Shop', contact: { phone: '555-0100' } });
    expect(screen.getByTestId('store-name').textContent).toBe('Corner Shop');
  });

  it('adds a new FAQ with a question pre-filled from Insights, after the existing ones', async () => {
    const first = await openEditor();
    expect(first).toBeTruthy();
    const [store] = services.stores.values();
    services.stores.set(store.id, { ...store, profile: demoStoreProfile() });
    cleanup();
    window.history.replaceState(null, '', `/?twin=device#/store?faq=${encodeURIComponent('Do you sell ashwagandha?')}`);
    await openEditor();

    expect(label('FAQ 4 question').value).toBe('Do you sell ashwagandha?');
    expect(label('FAQ 4 answer').value).toBe('');
    expect(label('FAQ 1 question').value).toBe('Do you offer free shipping?');
    // The hash drops the question so a reload does not add it twice; the query string stays.
    expect(window.location.hash).toBe('#/store');
    expect(window.location.search).toBe('?twin=device');

    await type('FAQ 4 answer', 'Not yet.');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect((await screen.findByRole('status')).textContent).toBe('Saved');
    expect(services.saveProfile.mock.calls[0][1].faqs).toHaveLength(4);
    expect(services.saveProfile.mock.calls[0][1].faqs[3]).toEqual({ question: 'Do you sell ashwagandha?', answer: 'Not yet.' });
  });

  it('"Save and continue" after "Add as FAQ" lands on the page the owner picked, with its hash', async () => {
    await openEditor();
    const [store] = services.stores.values();
    services.stores.set(store.id, { ...store, profile: demoStoreProfile() });
    cleanup();
    window.history.replaceState(null, '', `/?twin=device#/store?faq=${encodeURIComponent('Do you offer student discounts?')}`);
    await openEditor();
    await type('FAQ 4 answer', 'Yes, 10% off with a student ID.');
    await userEvent.click(screen.getByRole('link', { name: 'Budget' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save and continue' }));
    await waitFor(() => expect(screen.queryByRole('form', { name: 'Store info' })).toBeNull());
    expect(window.location.hash).toBe('#/budget');
    expect(services.saveProfile.mock.calls[0][1].faqs[3]).toEqual({
      question: 'Do you offer student discounts?',
      answer: 'Yes, 10% off with a student ID.',
    });
  });

  it('gives every field a unique, stable name and a label, for any number of product and FAQ rows', async () => {
    for (const rows of [0, 1, 3]) {
      cleanup();
      const form = await openEditor();
      for (let row = 0; row < rows; row += 1) {
        await userEvent.click(screen.getByRole('button', { name: 'Add product' }));
        await userEvent.click(screen.getByRole('button', { name: 'Add FAQ' }));
      }
      const controls = Array.from(form.querySelectorAll<HTMLInputElement>('input, textarea, select'));
      const names = controls.map((control) => control.getAttribute('name') ?? '');
      expect(names.every((name) => name.length > 0)).toBe(true);
      expect(new Set(names).size).toBe(names.length);
      for (const control of controls) {
        expect(control.id).not.toBe('');
        const labels = Array.from(control.labels ?? []);
        expect(labels.length, `label for ${control.name}`).toBeGreaterThan(0);
        expect(labels.some((l) => (l.textContent ?? '').trim().length > 0)).toBe(true);
      }
      const expected = ['name', 'description', 'hours', 'greeting', 'phone', 'email', 'address', 'accentColor',
        'policies.shipping', 'policies.returns', 'policies.other'];
      for (let row = 0; row < rows; row += 1) {
        expected.push(`products.${row}.name`, `products.${row}.price`, `products.${row}.description`,
          `products.${row}.inStock`, `faqs.${row}.question`, `faqs.${row}.answer`);
      }
      for (const name of expected) expect(names, name).toContain(name);
      // A field's name finds the same input its label does.
      expect(form.querySelector('[name="phone"]')).toBe(label('Phone'));
      expect(form.querySelector('[name="accentColor"]')).toBe(label('Accent colour'));
      if (rows > 0) {
        expect(form.querySelector(`[name="faqs.${rows - 1}.question"]`)).toBe(label(`FAQ ${rows} question`));
        const stock = form.querySelector<HTMLInputElement>(`[name="products.${rows - 1}.inStock"]`);
        expect(stock?.type).toBe('checkbox');
        expect(within(screen.getByRole('group', { name: `Product ${rows}` })).getByLabelText('In stock')).toBe(stock);
      }
      for (const button of ['Save', 'Add FAQ', 'Add product']) {
        expect(screen.getByRole('button', { name: button })).toBeTruthy();
      }
    }
  });

  it('removes a product row', async () => {
    await openEditor();
    await userEvent.click(screen.getByRole('button', { name: 'Add product' }));
    expect(screen.getByRole('group', { name: 'Product 1' })).toBeTruthy();
    await userEvent.click(within(screen.getByRole('group', { name: 'Product 1' })).getByRole('button', { name: 'Remove product 1' }));
    expect(screen.queryByRole('group', { name: 'Product 1' })).toBeNull();
  });
});

describe('a store that cannot be opened', () => {
  it('says so in words', async () => {
    services.openStore = vi.fn(async () => {
      throw new Error('unavailable');
    });
    render(<App services={services} />);
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain("Your store couldn't be opened");
    expect(alert.textContent).toContain('unavailable');
  });
});
