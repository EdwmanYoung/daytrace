import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: [
      'src/**/*.{test,spec}.{ts,tsx,js,mjs}',
      'shared/**/*.{test,spec}.{ts,tsx,js,mjs}',
      'electron/**/*.{test,spec}.{ts,tsx,js,mjs}',
    ],
    exclude: [...configDefaults.exclude, '**/.verification/**', 'dist/**', 'release/**', 'release-win/**'],
  },
});
