// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../../src/dashboard/App';
import { embedSnippet, resolveWidgetOrigin } from '../../../src/dashboard/embed/snippet';
import { fakeServices } from '../fakeServices';

const expected = '<script src="https://widget.example.test/widget.js" data-store-id="store-1" async></script>';

function stubClipboard(writeText: (() => Promise<void>) | undefined) {
  Object.defineProperty(navigator, 'clipboard', {
    value: writeText ? { writeText } : undefined,
    configurable: true,
  });
}

function stubExecCommand(result: boolean | Error) {
  const execCommand = vi.fn(() => {
    if (result instanceof Error) throw result;
    return result;
  });
  Object.defineProperty(document, 'execCommand', { value: execCommand, configurable: true });
  return execCommand;
}

/** user-event installs its own clipboard on setup, so the browser stubs go in after it. */
async function renderEmbedAndCopy(stubBrowser: () => void) {
  const user = userEvent.setup();
  stubBrowser();
  render(<App services={fakeServices({ signedInAs: 'owner-1' })} />);
  await screen.findByText('Your snippet');
  await user.click(screen.getByRole('button', { name: 'Copy' }));
}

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
  it("shows the exact snippet for the owner's store as text on the page, labelled Your snippet", async () => {
    render(<App services={fakeServices({ signedInAs: 'owner-1' })} />);
    const block = await screen.findByTestId('embed-snippet');
    expect(block.textContent).toBe(expected);
    expect(document.body.textContent).toContain(expected);
    expect(screen.getByLabelText('Your snippet')).toBe(block);
  });

  it('says Copied when the Clipboard API writes the snippet', async () => {
    const writeText = vi.fn(async () => {});
    let execCommand = stubExecCommand(false);
    await renderEmbedAndCopy(() => {
      stubClipboard(writeText);
      execCommand = stubExecCommand(false);
    });
    expect(writeText).toHaveBeenCalledWith(expected);
    expect(execCommand).not.toHaveBeenCalled();
    expect(screen.getByText('Copied')).toBeTruthy();
  });

  it('falls back to copying the selected snippet when the Clipboard API refuses', async () => {
    let execCommand = stubExecCommand(true);
    await renderEmbedAndCopy(() => {
      stubClipboard(vi.fn(async () => Promise.reject(new Error('denied'))));
      execCommand = stubExecCommand(true);
    });
    expect(execCommand).toHaveBeenCalledWith('copy');
    expect(window.getSelection()?.toString()).toBe(expected);
    expect(screen.getByText('Copied')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('copies the selected snippet when there is no Clipboard API', async () => {
    let execCommand = stubExecCommand(true);
    await renderEmbedAndCopy(() => {
      stubClipboard(undefined);
      execCommand = stubExecCommand(true);
    });
    expect(execCommand).toHaveBeenCalledWith('copy');
    expect(screen.getByText('Copied')).toBeTruthy();
  });

  it('says so in words when both ways of copying fail, and never says Copied', async () => {
    await renderEmbedAndCopy(() => {
      stubClipboard(vi.fn(async () => Promise.reject(new Error('denied'))));
      stubExecCommand(false);
    });
    expect(screen.getByRole('alert').textContent).toBe("Couldn't copy. Select the snippet and copy it yourself.");
    expect(screen.queryByText('Copied')).toBeNull();
  });

  it('says so too when the browser throws on the fallback copy', async () => {
    await renderEmbedAndCopy(() => {
      stubClipboard(undefined);
      stubExecCommand(new Error('not supported'));
    });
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
