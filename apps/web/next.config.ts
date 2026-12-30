import type { NextConfig } from 'next';
import { fileURLToPath } from 'node:url';

// Book covers live in Supabase Storage's public bucket. next/image only resizes images from hosts listed at build
// time, so the covers URL is a build setting: it is baked into the app (`env` below) as well as the allow-list, and
// the two always agree. A runtime value is ignored; building without one gives every book a fallback cover.
const coversBaseUrl = process.env.COVERS_BASE_URL ?? '';
const covers = coversBaseUrl ? new URL(coversBaseUrl) : null;

const config: NextConfig = {
  // Self-contained server for the Docker image (docs/ARCHITECTURE.md §2).
  output: 'standalone',
  // Trace files from the monorepo root so workspace packages end up in the standalone build.
  outputFileTracingRoot: fileURLToPath(new URL('../..', import.meta.url)),
  transpilePackages: ['@rp/shared'],
  poweredByHeader: false,
  env: { COVERS_BASE_URL: coversBaseUrl },
  images: {
    remotePatterns: covers
      ? [
          {
            protocol: covers.protocol === 'http:' ? 'http' : 'https',
            hostname: covers.hostname,
            port: covers.port,
            pathname: covers.pathname.replace(/\/*$/, '/**'),
          },
        ]
      : [],
  },
  reactStrictMode: true,
  // app/global-not-found.tsx: addresses with no page are drawn by the server. e2e/empty.spec.ts notices if an upgrade of
  // Next.js changes it.
  experimental: { globalNotFound: true },
  // The home page's films (lib/hero-film.ts): their names carry a version, so a browser keeps them for a year.
  async headers() {
    return [
      { source: '/art/:file*', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
    ];
  },
  // Behind Caddy (Compose, production) /api goes straight to the API and never reaches Next. Anywhere else (pnpm dev,
  // a plain `next start` as in the e2e tests) Next forwards it, so the browser can call /api (search suggestions).
  async rewrites() {
    return [
      { source: '/api/:path*', destination: `${process.env.API_INTERNAL_URL ?? 'http://localhost:4000'}/api/:path*` },
    ];
  },
};

export default config;
