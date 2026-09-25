import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Senza questo Next risale fino alla home, dove c'e' un altro lockfile.
  outputFileTracingRoot: path.resolve(process.cwd()),
};

export default nextConfig;
