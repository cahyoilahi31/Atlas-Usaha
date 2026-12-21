/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '*.tile.openstreetmap.org',
      },
      {
        protocol: 'https',
        hostname: '*.basemaps.cartocdn.com',
      },
    ],
  },
  eslint: {
    // Disable ESLint during build for now - use `npm run lint` separately
    ignoreDuringBuilds: true,
  },
  output: 'standalone',
  outputFileTracingRoot: __dirname,
};

module.exports = nextConfig;
