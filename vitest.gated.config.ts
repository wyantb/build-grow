import { defineConfig } from 'vitest/config';
import solidPlugin from '@solidjs/vite-plugin';

// The gated test suite (`npm test` / `npm run check`). Identical to
// vite.config.ts but excludes the pacing sim, which is a long-running
// balance model run on demand via `npm run test:pacing` instead.
export default defineConfig({
  plugins: [solidPlugin()],
  test: {
    environment: 'node',
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
    exclude: ['src/systems/__tests__/pacing.test.ts'],
  },
});
