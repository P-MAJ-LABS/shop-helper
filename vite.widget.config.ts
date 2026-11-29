import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import { buildEnvCheck } from './scripts/check-build-env.mjs';
import { emulatorHostsDefine } from './scripts/emulator-hosts.mjs';

// The widget is one classic script a shop pastes into its page: a single IIFE
// file, added to the dist/ the page build already wrote.
export default defineConfig({
  plugins: [buildEnvCheck()],
  define: emulatorHostsDefine(),
  build: {
    emptyOutDir: false,
    copyPublicDir: false,
    lib: {
      entry: resolve(import.meta.dirname, 'src/widget/entry.ts'),
      formats: ['iife'],
      name: 'ShopHelperWidget',
      fileName: () => 'widget.js',
    },
  },
});
