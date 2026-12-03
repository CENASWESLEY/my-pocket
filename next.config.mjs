/** @type {import('next').NextConfig} Portable static export without a configuration transpile step. */
const nextConfig = {
  output: "export",
  basePath: process.env.NEXT_PUBLIC_BASE_PATH ?? "",
  experimental: { cpus: 1 },
  trailingSlash: true,
  poweredByHeader: false,
  images: { unoptimized: true },
};

export default nextConfig;
