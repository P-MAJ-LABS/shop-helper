// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mountDashboard } from '../../src/dashboard/mount';
import { startDashboardFirebase } from '../../src/firebase/dashboard';
import { BROKEN_BUILDS } from '../startupFixtures';

let container: HTMLElement;

beforeEach(() => {
  container = document.createElement('div');
  container.id = 'root';
  document.body.append(container);
});

afterEach(() => {
  container.remove();
  vi.unstubAllEnvs();
});

describe('a dashboard build that cannot start', () => {
  describe.each(BROKEN_BUILDS)('$name', ({ env, names }) => {
    it('throws at start-up', () => {
      expect(() => startDashboardFirebase(env)).toThrow(names);
    });

    it('shows the reason on the page and leaves no error uncaught', async () => {
      expect(() => mountDashboard(container, env)).not.toThrow();

      const alert = await screen.findByRole('alert');
      expect(alert.textContent).toContain("Shop Helper can't start");
      expect(alert.textContent).toContain(names);
      expect(screen.queryByRole('button', { name: 'Sign in with Google' })).toBeNull();
    });
  });

  it('is what the page script does when the build has no settings', async () => {
    vi.stubEnv('VITE_USE_EMULATORS', '');
    vi.stubEnv('VITE_RECAPTCHA_ENTERPRISE_SITE_KEY', '');

    await expect(import('../../src/dashboard/main')).resolves.toBeDefined();

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain("Shop Helper can't start");
    expect(alert.textContent).toContain('VITE_RECAPTCHA_ENTERPRISE_SITE_KEY');
  });
});

describe('a dashboard on the emulators', () => {
  it('shows the landing card and the emulator footer without any App Check settings', async () => {
    mountDashboard(container, { VITE_USE_EMULATORS: 'true' });

    expect(await screen.findByRole('button', { name: 'Sign in with Google' })).toBeTruthy();
    expect(screen.getByRole('contentinfo').textContent).toBe('Local emulator mode');
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
