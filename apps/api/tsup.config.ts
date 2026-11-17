import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/server.ts'],
  format: ['esm'],
  target: 'node22',
  platform: 'node',
  outDir: 'dist',
  clean: true,
  // The shared package is TypeScript source only, so bundle it into the API build.
  noExternal: ['@barber/shared'],
});
