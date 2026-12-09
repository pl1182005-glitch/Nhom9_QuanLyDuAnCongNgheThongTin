import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  devIndicators: false,
  transpilePackages: ['three', '@designcodeio/threeui'],
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
