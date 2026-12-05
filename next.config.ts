import type { NextConfig } from "next";
import path from "node:path";

const nextConfig: NextConfig = {
  // Native / browser-automation packages must stay outside the server bundle.
  serverExternalPackages: ["better-sqlite3", "playwright", "playwright-core"],
  outputFileTracingRoot: path.join(__dirname),
  turbopack: { root: path.join(__dirname) },
  devIndicators: false,
};

export default nextConfig;
