import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Self-contained server bundle for the Docker image (node server.js, no node_modules install).
  output: 'standalone',
  poweredByHeader: false,
  async headers() {
    return [{
      // Not on hashed static files, which Next caches as immutable.
      source: '/((?!_next/static).*)',
      headers: [
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'same-origin' },
        { key: 'Content-Security-Policy', value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'" },
        { key: 'Cache-Control', value: 'no-store' },
      ],
    }];
  },
  experimental: {
    // Server Actions accept POSTs only from these origins (CSRF protection). Behind `tailscale serve` the
    // browser origin is the public dashboard URL, which differs from the container's own host.
    serverActions: { allowedOrigins: (process.env.DASHBOARD_ALLOWED_ORIGINS ?? '').split(',').filter(Boolean) },
  },
};

export default nextConfig;
