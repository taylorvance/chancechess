import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react-swc';

export default defineConfig({
  // Relative assets work on a custom domain and under any GitHub Pages subpath.
  base: './',
  plugins: [react()],
  server: { allowedHosts: ['tvmini', '.localhost'] },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'scripts/**/*.test.mjs'],
  },
});
