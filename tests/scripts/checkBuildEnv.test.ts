import { resolveConfig } from 'vite';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { checkBuildEnv, REQUIRED_OUTSIDE_EMULATORS } from '../../scripts/check-build-env.mjs';

const TWIN_ON = ['true', 'TRUE', 'True', ' true ', '1', 'yes', 'on', true];
const TWIN_OFF = [undefined, '', 'false', 'FALSE', ' false ', false];
const MODES = ['production', 'development', 'staging'];

/** Every setting a build for a real project needs, filled in. */
const REAL_PROJECT: Record<string, string> = Object.fromEntries(REQUIRED_OUTSIDE_EMULATORS.map((name: string) => [name, 'set']));

describe('checkBuildEnv', () => {
  describe.each(MODES)('a build in mode %s', (mode) => {
    it.each(TWIN_ON)('fails with VITE_AI_TWIN=%j', (value) => {
      expect(() => checkBuildEnv({ command: 'build', mode, env: { ...REAL_PROJECT, VITE_AI_TWIN: value } })).toThrow(/VITE_AI_TWIN/);
    });

    it.each(TWIN_OFF)('passes with VITE_AI_TWIN=%j', (value) => {
      expect(() => checkBuildEnv({ command: 'build', mode, env: { ...REAL_PROJECT, VITE_AI_TWIN: value } })).not.toThrow();
    });

    // Without these the app throws at start-up in every visitor's browser,
    // and the build used to succeed anyway.
    it.each(REQUIRED_OUTSIDE_EMULATORS)('fails when %s is missing or blank', (name: string) => {
      expect(() => checkBuildEnv({ command: 'build', mode, env: { ...REAL_PROJECT, [name]: undefined } })).toThrow(name);
      expect(() => checkBuildEnv({ command: 'build', mode, env: { ...REAL_PROJECT, [name]: '  ' } })).toThrow(name);
    });

    it('names every missing setting at once', () => {
      expect(() => checkBuildEnv({ command: 'build', mode, env: {} })).toThrow(REQUIRED_OUTSIDE_EMULATORS.join(', '));
    });

    it('lets a non-production build for the emulators leave them out, and refuses a production one', () => {
      const build = () => checkBuildEnv({ command: 'build', mode, env: { ...REAL_PROJECT, VITE_USE_EMULATORS: 'true' } });
      if (mode === 'production') expect(build).toThrow(/VITE_USE_EMULATORS/);
      else expect(build).not.toThrow();
    });
  });

  it('lets the dev server run with the twin on and nothing else set', () => {
    expect(() => checkBuildEnv({ command: 'serve', mode: 'development', env: { VITE_AI_TWIN: 'true' } })).not.toThrow();
  });
});

describe.each(['vite.config.ts', 'vite.widget.config.ts'])('%s', (configFile) => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each(MODES)('refuses a %s build with VITE_AI_TWIN=true', async (mode) => {
    vi.stubEnv('VITE_AI_TWIN', 'true');
    await expect(resolveConfig({ configFile, mode }, 'build')).rejects.toThrow(/VITE_AI_TWIN/);
  });

  it('allows a production build with the twin off and every setting present', async () => {
    vi.stubEnv('VITE_AI_TWIN', undefined);
    vi.stubEnv('VITE_USE_EMULATORS', 'false');
    for (const name of REQUIRED_OUTSIDE_EMULATORS) vi.stubEnv(name, 'set');
    await expect(resolveConfig({ configFile, mode: 'production' }, 'build')).resolves.toBeDefined();
  });

  it('refuses a production build with a setting missing', async () => {
    vi.stubEnv('VITE_USE_EMULATORS', 'false');
    for (const name of REQUIRED_OUTSIDE_EMULATORS) vi.stubEnv(name, 'set');
    vi.stubEnv('VITE_RECAPTCHA_ENTERPRISE_SITE_KEY', '');
    await expect(resolveConfig({ configFile, mode: 'staging' }, 'build')).rejects.toThrow(/VITE_RECAPTCHA_ENTERPRISE_SITE_KEY/);
  });
});
