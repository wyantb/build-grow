import { defineConfig } from 'vitest/config';
import solidPlugin from '@solidjs/vite-plugin';

// Sim-style tests that take several seconds each. They stay out of the
// default suite (`npm test` / `npm run check` / `test:watch` / a bare
// `vitest run`, all driven by vite.config.ts) and run on demand via
// `npm run test:slow`.
export const SLOW_TESTS = [
  'src/systems/__tests__/aetherUptime.test.ts',
  'src/systems/__tests__/steamEngineerBreakeven.test.ts',
  'src/systems/__tests__/steamEngineerSustainability.test.ts',
];

// The pacing sim test. Excluded from the default suite for the same reason
// as the slow tests (balance is in flux); run on demand via
// `npm run test:pacing`. It needs its own config so the default suite's
// `exclude` does not silence the explicit CLI path.
export const PACING_TESTS = [
  'src/systems/__tests__/pacing.test.ts',
];

export default defineConfig({
  plugins: [solidPlugin()],
  test: {
    environment: 'node',
    include: SLOW_TESTS,
  },
});
