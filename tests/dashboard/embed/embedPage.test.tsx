// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../../src/dashboard/App';
import { embedSnippet, resolveWidgetOrigin } from '../../../src/dashboard/embed/snippet';
import { fakeServices } from '../fakeServices';

beforeEach(() => {
  window.history.replaceState(null, '', '/?twin=cloud#/embed');
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('the embed snippet', () => {
  it('is the one script tag with the widget origin and the store ID', () => {
    expect(embedSnippet('https://shop-helper.web.app', 'abc123')).toBe(
      '<script src="https://shop-helper.web.app/widget.js" data-store-id="abc123" async></script>',
    );
  });

  it('uses VITE_WIDGET_ORIGIN, without a trailing slash, or the dashboard origin when unset', () => {
    expect(resolveWidgetOrigin('https://shop-helper.web.app/', 'http://127.0.0.1:5173')).toBe('https://shop-helper.web.app');
    expect(resolveWidgetOrigin('  ', 'http://127.0.0.1:5173')).toBe('http://127.0.0.1:5173');
  });
});

describe('the Embed page', () => {
  it('shows the exact snippet for the owner\'s store and copies it with "Copied"', async () => {
    const services = fakeServices({ signedInAs: 'owner-1' });
    const user = userEvent.setup();
    const writeText = vi.fn(async () => {});
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    render(<App services={services} />);

    const box = (await screen.findByLabelText('Your snippet')) as HTMLTextAreaElement;
    const expected = '<script src="https://widget.example.test/widget.js" data-store-id="store-1" async></script>';
    expect(box.value).toBe(expected);
    expect(box.readOnly).toBe(true);

    await user.click(screen.getByRole('button', { name: 'Copy' }));
    expect(writeText).toHaveBeenCalledWith(expected);
    expect(screen.getByText('Copied')).toBeTruthy();
  });

  it('says so in words when copying fails, and never says Copied', async () => {
    const services = fakeServices({ signedInAs: 'owner-1' });
    const user = userEvent.setup();
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: vi.fn(async () => Promise.reject(new Error('denied'))) },
      configurable: true,
    });
    render(<App services={services} />);
    await screen.findByLabelText('Your snippet');
    await user.click(screen.getByRole('button', { name: 'Copy' }));
    expect(screen.getByRole('alert').textContent).toContain("Couldn't copy");
    expect(screen.queryByText('Copied')).toBeNull();
  });

  it('starts the live preview for the saved store with the page query, and takes it away on leaving', async () => {
    const services = fakeServices({ signedInAs: 'owner-1' });
    const unmount = vi.fn();
    services.mountPreview = vi.fn(() => unmount);
    render(<App services={services} />);

    const frame = await screen.findByTestId('embed-preview');
    expect(services.mountPreview).toHaveBeenCalledWith(frame, 'store-1', '?twin=cloud');

    await act(async () => {
      window.location.hash = '#/store';
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    expect(unmount).toHaveBeenCalled();
  });
});
