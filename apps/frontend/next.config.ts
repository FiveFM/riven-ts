import path from "node:path";
import { z } from "zod";

import type { NextConfig } from "next";

const monorepoRoot = path.join(import.meta.dirname, "../..");

const isTestProxyEnabled = z
  .stringbool()
  .default(false)
  .parse(process.env["ENABLE_TEST_PROXY"]);

/** Read from `.env.development` too, as Next.js loads it before this file. */
const isMockingEnabled = z
  .stringbool()
  .default(false)
  .parse(process.env.ENABLE_MOCKS);

export default {
  output: "standalone",
  poweredByHeader: false,
  // Next.js won't infer the monorepo root when it's also the home directory (e.g. `/app` in Docker)
  turbopack: { root: monorepoRoot },
  outputFileTracingRoot: monorepoRoot,
  experimental: {
    authInterrupts: true,
    testProxy: isTestProxyEnabled,
    typedEnv: true,
    optimizePackageImports: [
      "lucide-react",
      "es-toolkit",
      "luxon",
      "recharts",
      "radix-ui",
      "@base-ui/react",
      "react-use",
      "@apollo/client",
    ],
  },
  // The dev tools indicator covers the sidebar's logout button, intercepting clicks in the e2e tests
  ...(isTestProxyEnabled && { devIndicators: false }),
  // Passes the server's `ENABLE_MOCKS` down to client code, so the browser starts its mock worker too
  env: { ENABLE_MOCKS: String(isMockingEnabled) },
  cacheComponents: true,
  partialPrefetching: true,
  typedRoutes: true,
  images: {
    formats: ["image/avif", "image/webp"],
    minimumCacheTTL: 2_592_000,
    deviceSizes: [640, 750, 828, 1080, 1200, 1920],
    imageSizes: [64, 128, 256, 384],
    remotePatterns: [
      new URL("https://s4.anilist.co/file/anilistcdn/media/anime/cover/**"),
      new URL("https://images.pexels.com/photos/**"),
      new URL("https://image.tmdb.org/t/p/**"),
      new URL("https://artworks.thetvdb.com/**"),
    ],
  },
  typescript: {
    tsconfigPath: "tsconfig.app.json",
    ignoreBuildErrors: true,
  },
  headers() {
    return [
      {
        source: "/rating-logos/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
    ];
  },
  redirects() {
    return [
      {
        source: "/setup",
        destination: "/setup/welcome",
        permanent: false,
      },
    ];
  },
} satisfies NextConfig;
