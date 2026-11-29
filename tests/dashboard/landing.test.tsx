// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../src/dashboard/App';

afterEach(cleanup);

describe('the landing card', () => {
  it('shows the pitch and the Google sign-in button', () => {
    render(<App emulatorMode={false} onSignIn={async () => {}} />);
    expect(screen.getByText("Free AI helper for your shop's website, running on your visitors' devices")).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sign in with Google' })).toBeTruthy();
  });

  it('says "Local emulator mode" in the footer on the emulators only', () => {
    render(<App emulatorMode onSignIn={async () => {}} />);
    expect(screen.getByRole('contentinfo').textContent).toBe('Local emulator mode');
    cleanup();
    render(<App emulatorMode={false} onSignIn={async () => {}} />);
    expect(screen.queryByText('Local emulator mode')).toBeNull();
  });

  it('starts sign-in when the button is clicked', async () => {
    const onSignIn = vi.fn(async () => {});
    render(<App emulatorMode onSignIn={onSignIn} />);
    await userEvent.click(screen.getByRole('button', { name: 'Sign in with Google' }));
    expect(onSignIn).toHaveBeenCalledTimes(1);
  });

  it('says so in words when sign-in fails', async () => {
    const onSignIn = vi.fn(async () => {
      throw new Error('The popup was closed');
    });
    render(<App emulatorMode={false} onSignIn={onSignIn} />);
    await userEvent.click(screen.getByRole('button', { name: 'Sign in with Google' }));
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain("Sign-in didn't work");
    expect(alert.textContent).toContain('The popup was closed');
  });
});
