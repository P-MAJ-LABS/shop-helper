import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

const eslint = new ESLint({ cwd: process.cwd() });

/** Files this project wrote: `npm run lint` must read every one. */
const LINTED = [
  'src/firebase/env.ts',
  'src/dashboard/App.tsx',
  'src/widget/entry.ts',
  'src/a-module-added-later/deep/inside/file.ts',
  'tests/firebase/env.test.ts',
  'tests/a-folder-added-later/thing.test.tsx',
  'scripts/check-build-env.mjs',
  'scripts/dev-all.mjs',
  'scripts/emulator-hosts.mjs',
  'scripts/seed-demo.mjs',
  'scripts/with-emulators.mjs',
  'eslint.config.js',
  'vite.config.ts',
  'vite.widget.config.ts',
  'vitest.config.ts',
];

/**
 * Files a tool leaves in the folder, or that were copied in with the project.
 * None is this project's code, so none may fail `npm run lint`, whatever the
 * folder is called, however deep the file sits and whatever its extension.
 */
const NOT_LINTED = [
  'dist/widget.js',
  'dist/assets/dashboard-abc123.js',
  '.skeptic/probe-browser.mjs',
  '.skeptic/dist/assets/index.js',
  '.skeptic/mut/src/firebase/env.ts',
  '.cache/thing.js',
  '.firebase/hosting.cache.js',
  'coverage/lcov-report/sorter.js',
  'build/out.cjs',
  'tmp/scratch.ts',
  'a folder with spaces/probe.mjs',
  'Scratch/UPPER.JS',
  'src-backup/firebase/env.ts',
  'tests-old/env.test.ts',
  'node_modules/some-package/index.js',
  'scratch.mjs',
  'probe.ts',
  'scripts/check-structure.mjs',
  'scripts/code-size.mjs',
  'scripts/a-check-copied-in-later.mjs',
];

describe('what npm run lint reads', () => {
  it.each(LINTED)('lints %s', async (file) => {
    expect(await eslint.isPathIgnored(file)).toBe(false);
  });

  it.each(NOT_LINTED)('leaves %s alone', async (file) => {
    expect(await eslint.isPathIgnored(file)).toBe(true);
  });
});
