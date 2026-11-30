import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  transpilePackages: [
    "@impressaosua/shared",
    "@impressaosua/model-3d-viewer",
  ],
};

export default nextConfig;
