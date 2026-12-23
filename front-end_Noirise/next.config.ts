import path from "node:path";
import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";

const configDir = path.dirname(fileURLToPath(import.meta.url));

const nextConfig: NextConfig = {
  reactStrictMode: true,
  transpilePackages: ["@noirise/ui"],
  webpack(config) {
    config.resolve = config.resolve ?? {};
    config.resolve.alias = {
      ...(config.resolve.alias ?? {}),
      "@": configDir,
    };
    return config;
  },
  async rewrites() {
    const apiTarget = process.env.API_INTERNAL_URL;
    if (!apiTarget) {
      throw new Error("API_INTERNAL_URL must be configured for the Noirise frontend");
    }
    return [
      {
        source: "/api/:path*",
        destination: `${apiTarget.replace(/\/$/, "")}/:path*`,
      },
      {
        source: "/media/:path*",
        destination: `${apiTarget.replace(/\/$/, "")}/media/:path*`,
      },
    ];
  },
  experimental: {
    agentUpgrade: "security",
  },
};

export default nextConfig;
