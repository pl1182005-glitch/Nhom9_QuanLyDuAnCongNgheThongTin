import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  basePath: '/admin',
  trailingSlash: true,
  output: 'export',
  images: {
    unoptimized: true,
  },
  reactStrictMode: true,
};

export default nextConfig;
