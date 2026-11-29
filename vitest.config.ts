import { defineConfig, mergeConfig } from 'vitest/config';
import viteConfig from './vite.config';

export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      include: ['tests/**/*.test.{ts,tsx}'],
      // tests/rules and tests/data share the one Firestore emulator, and on it
      // a query on a collection can go unanswered for seconds while other
      // connections are writing to that collection. Side by side, one file's
      // store lookup timed out on another file's store writes, so files run
      // one at a time.
      fileParallelism: false,
    },
  }),
);
