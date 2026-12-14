import { defineConfig } from 'tsup';

// One self-contained ESM bundle: workspace packages and npm dependencies (Fastify, Zod, Prisma client,
// pg) are all compiled in, so the runtime image needs no node_modules.
export default defineConfig({
  entry: ['src/server.ts'],
  format: ['esm'],
  platform: 'node',
  target: 'node22',
  sourcemap: true,
  clean: true,
  // .mjs so the bundle runs as ESM without a package.json next to it.
  outExtension: () => ({ js: '.mjs' }),
  noExternal: [/.*/],
  // Optional native driver that pg only loads when asked to; we never ask.
  external: ['pg-native'],
  // Some bundled dependencies are CommonJS and call require().
  banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" },
});
