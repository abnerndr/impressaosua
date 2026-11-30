import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: [
    "@impressaosua/shared",
    "@impressaosua/model-3d-viewer",
  ],
};

export default nextConfig;
