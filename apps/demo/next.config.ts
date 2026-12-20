import type { NextConfig } from "next";
import path from "node:path";

const isPages = process.env.GITHUB_PAGES === "true";
/** GitHub Pages project URL is `/unsys-canvas/`. Next.js `basePath` has no trailing slash. */
const DEFAULT_PAGES_BASE_PATH = "/unsys-canvas/";
function nextBasePath(raw: string): string {
  return raw.replace(/\/+$/, "");
}
const basePath = nextBasePath(
  process.env.NEXT_PUBLIC_BASE_PATH || (isPages ? DEFAULT_PAGES_BASE_PATH : ""),
);

if (basePath && !process.env.NEXT_PUBLIC_BASE_PATH) {
  process.env.NEXT_PUBLIC_BASE_PATH = basePath;
}
if (isPages && !process.env.NEXT_PUBLIC_CANVAS_CHAT_CLIENT) {
  process.env.NEXT_PUBLIC_CANVAS_CHAT_CLIENT = "1";
}

const repoRoot = path.resolve(__dirname, "../..");

const nextConfig: NextConfig = {
  transpilePackages: ["unsys-canvas"],
  allowedDevOrigins: ["127.0.0.1"],
  turbopack: {
    root: repoRoot,
  },
  devIndicators: {
    position: "bottom-right",
  },
  ...(isPages
    ? {
        output: "export" as const,
        images: { unoptimized: true },
        trailingSlash: true,
        basePath,
        assetPrefix: basePath,
      }
    : {}),
};

export default nextConfig;
