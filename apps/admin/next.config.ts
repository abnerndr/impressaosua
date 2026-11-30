import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  transpilePackages: ["@impressaosua/shared"],
};

export default nextConfig;
