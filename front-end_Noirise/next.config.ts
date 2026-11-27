import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  transpilePackages: ["@kitchenflow/ui"],
  async rewrites() {
    const apiTarget = process.env.API_INTERNAL_URL;
    if (!apiTarget) {
      throw new Error("API_INTERNAL_URL must be configured for the Noirise frontend");
    }
    return [
      {
        source: "/api/v1/:path*",
        destination: `${apiTarget.replace(/\/$/, "")}/api/v1/:path*`,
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
