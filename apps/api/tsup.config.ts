import { defineConfig } from 'tsup';

// One self-contained ESM bundle: workspace packages and npm dependencies (Fastify, Zod, Prisma client,
// pg) are all compiled in, so the runtime image needs no node_modules.
export default defineConfig({
  // The server, the background worker, and the staff-account script (so the first account is made on the server,
  // not from a laptop).
  entry: ['src/server.ts', 'src/worker.ts', 'src/scripts/create-staff.ts'],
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
  // Some bundled dependencies are CommonJS and call require(). Renamed on import: bundled ESM code (Sentry) imports
  // createRequire under its own name, and two of the same name in one file won't load.
  banner: {
    js: "import { createRequire as __rpCreateRequire } from 'node:module'; const require = __rpCreateRequire(import.meta.url);",
  },
});
