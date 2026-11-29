// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../src/dashboard/App';
import { fakeServices } from './fakeServices';

afterEach(cleanup);

describe('the landing card', () => {
  it('shows the pitch and the Google sign-in button', () => {
    render(<App services={fakeServices()} />);
    expect(screen.getByText("Free AI helper for your shop's website, running on your visitors' devices")).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sign in with Google' })).toBeTruthy();
  });

  it('says "Local emulator mode" in the footer on the emulators only', () => {
    render(<App services={fakeServices({ emulatorMode: true })} />);
    expect(screen.getByRole('contentinfo').textContent).toBe('Local emulator mode');
    cleanup();
    render(<App services={fakeServices()} />);
    expect(screen.queryByText('Local emulator mode')).toBeNull();
  });

  it('starts sign-in when the button is clicked', async () => {
    const services = fakeServices({ emulatorMode: true });
    render(<App services={services} />);
    await userEvent.click(screen.getByRole('button', { name: 'Sign in with Google' }));
    expect(services.signIn).toHaveBeenCalledTimes(1);
  });

  it('shows at once that sign-in is starting and starts it only once however often it is clicked', async () => {
    const services = fakeServices();
    let leave!: () => void;
    services.signIn = vi.fn(() => new Promise<void>((resolve) => (leave = resolve)));
    render(<App services={services} />);
    const button = screen.getByRole('button', { name: 'Sign in with Google' });
    await userEvent.click(button);
    expect(button.textContent).toBe('Opening sign-in…');
    await userEvent.click(button);
    await userEvent.dblClick(button);
    expect(services.signIn).toHaveBeenCalledTimes(1);
    await act(async () => leave());
    expect(button.textContent).toBe('Sign in with Google');
  });

  it('works again when the owner comes Back to a page restored from the back/forward cache', async () => {
    const services = fakeServices();
    // A redirect sign-in: the page leaves, so the promise never settles.
    services.signIn = vi.fn(() => new Promise<void>(() => {}));
    render(<App services={services} />);
    const button = screen.getByRole('button', { name: 'Sign in with Google' });
    await userEvent.click(button);
    expect(button.textContent).toBe('Opening sign-in…');
    // A page shown fresh (not from the cache) changes nothing.
    act(() => {
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: false }));
    });
    expect(button.textContent).toBe('Opening sign-in…');
    act(() => {
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    });
    expect(button.textContent).toBe('Sign in with Google');
    await userEvent.click(button);
    expect(services.signIn).toHaveBeenCalledTimes(2);
  });

  it('can be clicked again after a failed attempt', async () => {
    const services = fakeServices();
    services.signIn = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('auth/network-request-failed'))
      .mockResolvedValueOnce(undefined);
    render(<App services={services} />);
    await userEvent.click(screen.getByRole('button', { name: 'Sign in with Google' }));
    await screen.findByRole('alert');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in with Google' }));
    expect(services.signIn).toHaveBeenCalledTimes(2);
  });

  it('shows Loading, never the landing card, until Auth says who is signed in, then the dashboard', async () => {
    const services = fakeServices();
    let report!: (owner: { uid: string } | null) => void;
    services.watchOwner = (listener) => {
      report = listener;
      return () => {};
    };
    render(<App services={services} />);
    expect(screen.getByRole('status').textContent).toBe('Loading…');
    expect(screen.queryByRole('button', { name: 'Sign in with Google' })).toBeNull();
    act(() => report({ uid: 'owner-1' }));
    expect(await screen.findByRole('form', { name: 'Store info' })).toBeTruthy();
  });

  it('says so in words when sign-in fails', async () => {
    const services = fakeServices();
    services.signIn = vi.fn(async () => {
      throw new Error('The popup was closed');
    });
    render(<App services={services} />);
    await userEvent.click(screen.getByRole('button', { name: 'Sign in with Google' }));
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain("Sign-in didn't work");
    expect(alert.textContent).toContain('The popup was closed');
  });

  it('says so in words when a redirect sign-in came back with an error', async () => {
    const services = fakeServices();
    services.finishSignIn = async () => {
      throw new Error('auth/network-request-failed');
    };
    render(<App services={services} />);
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain("Sign-in didn't work");
    expect(alert.textContent).toContain('auth/network-request-failed');
  });
});
