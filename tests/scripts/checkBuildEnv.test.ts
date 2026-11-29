import { resolveConfig } from 'vite';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { checkBuildEnv } from '../../scripts/check-build-env.mjs';

const TWIN_ON = ['true', 'TRUE', 'True', ' true ', '1', 'yes', 'on', true];
const TWIN_OFF = [undefined, '', 'false', 'FALSE', ' false ', false];
const MODES = ['production', 'development', 'staging'];

describe('checkBuildEnv', () => {
  describe.each(MODES)('a build in mode %s', (mode) => {
    it.each(TWIN_ON)('fails with VITE_AI_TWIN=%j', (value) => {
      expect(() => checkBuildEnv({ command: 'build', mode, env: { VITE_AI_TWIN: value } })).toThrow(/VITE_AI_TWIN/);
    });

    it.each(TWIN_OFF)('passes with VITE_AI_TWIN=%j', (value) => {
      expect(() => checkBuildEnv({ command: 'build', mode, env: { VITE_AI_TWIN: value } })).not.toThrow();
    });
  });

  it('lets the dev server run with the twin on', () => {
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

  it('allows a production build with the twin off', async () => {
    vi.stubEnv('VITE_AI_TWIN', undefined);
    await expect(resolveConfig({ configFile, mode: 'production' }, 'build')).resolves.toBeDefined();
  });
});
