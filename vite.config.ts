import { resolve } from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { buildEnvCheck } from './scripts/check-build-env.mjs';
import { emulatorHostsDefine } from './scripts/emulator-hosts.mjs';

/**
 * On the dev server /widget.js loads the widget source, so a page installs the
 * widget with the same script tag it uses against the built dist/widget.js.
 */
function serveWidgetInDev(): Plugin {
  return {
    name: 'shop-helper-widget-dev',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/widget.js', (_request, response) => {
        response.setHeader('Content-Type', 'text/javascript');
        response.end('import("/src/widget/entry.ts");\n');
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), buildEnvCheck(), serveWidgetInDev()],
  define: emulatorHostsDefine(),
  // The dev server finds the packages to pre-bundle by crawling the pages, and
  // no page imports the widget (it arrives through /widget.js). Unlisted, its
  // Firebase packages are bundled late against a second copy of the Firebase
  // app core, and the first load of a page with the widget fails.
  optimizeDeps: {
    entries: ['index.html', 'demo/index.html', 'src/widget/entry.ts'],
  },
  server: {
    host: '127.0.0.1',
    port: Number(process.env.PORT) || 5173,
    strictPort: true,
  },
  build: {
    rollupOptions: {
      input: {
        dashboard: resolve(import.meta.dirname, 'index.html'),
        demo: resolve(import.meta.dirname, 'demo/index.html'),
      },
    },
  },
});
