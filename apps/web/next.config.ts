import type { NextConfig } from 'next';
import { fileURLToPath } from 'node:url';

// Book covers live in Supabase Storage's public bucket. next/image only resizes images from hosts listed at build
// time, so COVERS_BASE_URL must be set for the build as well as at runtime (lib/covers.ts).
const covers = process.env.COVERS_BASE_URL ? new URL(process.env.COVERS_BASE_URL) : null;

const config: NextConfig = {
  // Self-contained server for the Docker image (docs/ARCHITECTURE.md §2).
  output: 'standalone',
  // Trace files from the monorepo root so workspace packages end up in the standalone build.
  outputFileTracingRoot: fileURLToPath(new URL('../..', import.meta.url)),
  transpilePackages: ['@rp/shared'],
  poweredByHeader: false,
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
  // In production Caddy sends /api to the API container. In development, Next forwards it.
  async rewrites() {
    if (process.env.NODE_ENV !== 'development') return [];
    return [
      { source: '/api/:path*', destination: `${process.env.API_INTERNAL_URL ?? 'http://localhost:4000'}/api/:path*` },
    ];
  },
};

export default config;
