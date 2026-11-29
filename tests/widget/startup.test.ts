// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { startWidgetFirebase } from '../../src/firebase/widget';
import { startWidget } from '../../src/widget/start';
import { showStartupNotice } from '../../src/widget/startupNotice';
import { BROKEN_BUILDS } from '../startupFixtures';

const notices = () => [...document.querySelectorAll('[data-shop-helper="startup-error"]')];
const alertText = (host: Element) => host.shadowRoot?.querySelector('[role="alert"]')?.textContent ?? '';

afterEach(() => {
  for (const host of notices()) host.remove();
  vi.unstubAllEnvs();
});

describe('a widget build that cannot start', () => {
  describe.each(BROKEN_BUILDS)('$name', ({ env, names }) => {
    it('throws at start-up', () => {
      expect(() => startWidgetFirebase(env)).toThrow(names);
    });

    it('shows the reason on the page and leaves no error uncaught in the host page', () => {
      expect(() => startWidget(env)).not.toThrow();

      expect(notices()).toHaveLength(1);
      expect(alertText(notices()[0])).toContain("Shop Helper can't start");
      expect(alertText(notices()[0])).toContain(names);
    });
  });

  it('is what the widget script does when the build has no settings', async () => {
    vi.stubEnv('VITE_USE_EMULATORS', '');
    vi.stubEnv('VITE_RECAPTCHA_ENTERPRISE_SITE_KEY', '');

    await expect(import('../../src/widget/entry')).resolves.toBeDefined();

    expect(notices()).toHaveLength(1);
    expect(alertText(notices()[0])).toContain('VITE_RECAPTCHA_ENTERPRISE_SITE_KEY');
  });
});

describe('the start-up notice', () => {
  it('keeps its text and styles inside a shadow root, away from the host page', () => {
    const stylesBefore = document.querySelectorAll('style, link[rel="stylesheet"]').length;
    showStartupNotice('The reason, in words.');

    const [host] = notices();
    expect(host.textContent).toBe('');
    expect(host.shadowRoot?.querySelector('style')).not.toBeNull();
    expect(alertText(host)).toContain('The reason, in words.');
    expect(document.querySelectorAll('style, link[rel="stylesheet"]')).toHaveLength(stylesBefore);
  });

  it('shows a message with markup in it as text', () => {
    showStartupNotice('<img src=x onerror=alert(1)> & "quotes"');

    const [host] = notices();
    expect(host.shadowRoot?.querySelector('img')).toBeNull();
    expect(alertText(host)).toContain('<img src=x onerror=alert(1)> & "quotes"');
  });

  it('waits for the page body when the script runs in the head', () => {
    const body = document.body;
    body.remove();
    try {
      expect(() => showStartupNotice('Loaded from the head.')).not.toThrow();
      expect(notices()).toHaveLength(0);
    } finally {
      document.documentElement.append(body);
    }
    document.dispatchEvent(new Event('DOMContentLoaded'));

    expect(notices()).toHaveLength(1);
    expect(alertText(notices()[0])).toContain('Loaded from the head.');
  });
});

describe('a widget on the emulators', () => {
  it('starts without any App Check settings and shows no notice', () => {
    expect(() => startWidget({ VITE_USE_EMULATORS: 'true' })).not.toThrow();
    expect(notices()).toHaveLength(0);
  });
});
