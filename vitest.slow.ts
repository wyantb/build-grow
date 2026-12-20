import { defineConfig } from 'vitest/config';
import solidPlugin from '@solidjs/vite-plugin';

// Sim-style tests that take several seconds each. They stay out of the gated
// suite (`npm test` / `npm run check`) and run on demand via `npm run test:slow`.
export const SLOW_TESTS = [
  'src/systems/__tests__/aetherUptime.test.ts',
  'src/systems/__tests__/steamEngineerBreakeven.test.ts',
  'src/systems/__tests__/steamEngineerSustainability.test.ts',
];

export default defineConfig({
  plugins: [solidPlugin()],
  test: {
    environment: 'node',
    include: SLOW_TESTS,
  },
});
