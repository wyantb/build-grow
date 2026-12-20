import { defineConfig } from 'vitest/config';
import solidPlugin from '@solidjs/vite-plugin';
import { SLOW_TESTS } from './vitest.slow.js';

// The gated test suite (`npm test` / `npm run check`). Identical to
// vite.config.ts but excludes the pacing sim and the slow sim-style tests,
// which run on demand via `npm run test:pacing` and `npm run test:slow`.
export default defineConfig({
  plugins: [solidPlugin()],
  test: {
    environment: 'node',
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
    exclude: ['src/systems/__tests__/pacing.test.ts', ...SLOW_TESTS],
  },
});
