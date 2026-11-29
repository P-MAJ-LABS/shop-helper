import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default defineConfig(
  {
    // Lint what this project wrote and nothing else: anything a tool leaves in
    // the folder (build output, a reviewer's scratch folder, a coverage report)
    // is then never linted, whatever it is called. scripts/ also holds the
    // structure checks copied in with the project, so its files are named.
    ignores: [
      '*',
      '!src/',
      '!tests/',
      '!scripts/',
      '!*.config.{js,ts}',
      'scripts/*',
      '!scripts/check-build-env.mjs',
      '!scripts/dev-all.mjs',
      '!scripts/emulator-hosts.mjs',
      '!scripts/seed-demo.mjs',
      '!scripts/with-emulators.mjs',
    ],
  },
  js.configs.recommended,
  tseslint.configs.recommended,
  { files: ['src/**'], languageOptions: { globals: globals.browser } },
  { files: ['src/dashboard/**'], extends: [reactHooks.configs.flat.recommended] },
  { files: ['scripts/**', '*.config.{js,ts}'], languageOptions: { globals: globals.node } },
);
