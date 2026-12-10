import type { NextConfig } from "next";
import { resolve } from "node:path";

const nextConfig: NextConfig = {
  agentRules: false,
  headers: async()=>[{source:"/_next/static/media/:font(.*\\.ttf)",headers:[{key:"Access-Control-Allow-Origin",value:"*"}]}],
  rewrites: async () => [{
    source: "/assets/organization-logo/:slug/:file",
    destination: "/api-local/licensing/public-logo/:slug/:file",
  }],
  output: "standalone",
  outputFileTracingRoot: resolve(__dirname, "../.."),
  outputFileTracingIncludes: { "/web/usage-guide": ["../../docs/user-guides/screenshots/website/*.webp"] },
  distDir: process.env.TASK20_NEXT_DIST_DIR || ".next",
  experimental: {
    extensionAlias: { ".js": [".ts", ".tsx", ".js"] },
  },
  pageExtensions: ["page.tsx", "page.ts", "js"],
  typescript: {
    tsconfigPath: process.env.TASK20_NEXT_TSCONFIG || "next.tsconfig.json",
  },
};

export default nextConfig;
