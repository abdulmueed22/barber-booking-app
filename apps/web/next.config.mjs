import path from 'node:path';
import { fileURLToPath } from 'node:url';
import nextEnv from '@next/env';

// One root .env for the whole monorepo in local dev (Vercel uses dashboard variables).
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
nextEnv.loadEnvConfig(repoRoot);

const apiUrl = process.env.API_URL ?? 'http://localhost:4000';

/** @type {import('next').NextConfig} */
const nextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  transpilePackages: ['@barber/shared'],
  // Shop photos are Cloudinary assets (ARCHITECTURE §9). Cloudinary resizes them, so next/image
  // builds Cloudinary URLs per width instead of using the Next.js optimizer (faster LCP).
  images: {
    loader: 'custom',
    loaderFile: './src/lib/cloudinary-loader.ts',
    remotePatterns: [{ protocol: 'https', hostname: 'res.cloudinary.com', pathname: '/**' }],
  },
  turbopack: {
    root: repoRoot,
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
  // The browser only talks to this origin; /api/* is proxied to Express so cookies stay first-party.
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${apiUrl}/api/:path*` }];
  },
};

export default nextConfig;
