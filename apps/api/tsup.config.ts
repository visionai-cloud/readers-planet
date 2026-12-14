import { defineConfig } from 'tsup';

// One ESM bundle for the container. Workspace packages (@rp/*) are compiled in; npm dependencies stay
// external and come from node_modules (installed with `pnpm deploy --prod`).
export default defineConfig({
  entry: ['src/server.ts'],
  format: ['esm'],
  platform: 'node',
  target: 'node22',
  sourcemap: true,
  clean: true,
  noExternal: [/^@rp\//],
});
