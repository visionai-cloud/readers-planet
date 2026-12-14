import type { NextConfig } from 'next';
import { fileURLToPath } from 'node:url';

const config: NextConfig = {
  // Self-contained server for the Docker image (docs/ARCHITECTURE.md §2).
  output: 'standalone',
  // Trace files from the monorepo root so workspace packages end up in the standalone build.
  outputFileTracingRoot: fileURLToPath(new URL('../..', import.meta.url)),
  transpilePackages: ['@rp/shared'],
  poweredByHeader: false,
  reactStrictMode: true,
  // In production Caddy sends /api to the API container. In development, Next forwards it.
  async rewrites() {
    if (process.env.NODE_ENV !== 'development') return [];
    return [
      { source: '/api/:path*', destination: `${process.env.API_INTERNAL_URL ?? 'http://localhost:4000'}/api/:path*` },
    ];
  },
};

export default config;
