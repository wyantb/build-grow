import { defineConfig } from 'vitest/config';
import solidPlugin from '@solidjs/vite-plugin';
import { PACING_TESTS } from './vitest.slow.js';

// The pacing sim (`npm run test:pacing`). It has its own config so the
// default suite's `exclude` in vite.config.ts does not silence the explicit
// path the script passes.
export default defineConfig({
  plugins: [solidPlugin()],
  test: {
    environment: 'node',
    include: PACING_TESTS,
  },
});
