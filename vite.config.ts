import { defineConfig } from 'vitest/config';
import solidPlugin from '@solidjs/vite-plugin';

export default defineConfig({
  plugins: [solidPlugin()],
  // Vite rewrites every asset URL to start with `base`. The default `/`
  // keeps `dev` and local `preview` working. For a GitHub Pages project
  // site (served at https://<user>.github.io/build-grow/<version>/), set
  // `VITE_BASE=/build-grow/<version>/` so the browser finds the assets.
  // Trailing slash required.
  base: process.env.VITE_BASE ?? '/',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
  server: {
    port: 3000,
  },
  test: {
    environment: 'node',
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
  },
});
