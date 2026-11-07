/** @type {import('next').NextConfig} Portable static export without a configuration transpile step. */
const nextConfig = {
  output: "export",
  distDir: ".next-production",
  experimental: { cpus: 1 },
  trailingSlash: true,
  poweredByHeader: false,
  images: { unoptimized: true },
};

export default nextConfig;
