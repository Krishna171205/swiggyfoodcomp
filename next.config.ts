import type { NextConfig } from "next";

/**
 * Cache Components is deliberately OFF. Almost every screen in Grabbit Campus is
 * per-user and live (carts, order tracking, merchant boards, dispatch), so pages
 * render dynamically on each request and stay fresh through server actions plus
 * the live-update channel. See README "Architecture".
 */
const nextConfig: NextConfig = {
  cacheComponents: false,
  // PGlite ships a WASM Postgres build and `pg` has optional native bindings:
  // load both from node_modules at runtime instead of bundling them.
  serverExternalPackages: ["@electric-sql/pglite", "pg"],
  images: {
    qualities: [70, 75, 85],
  },
  experimental: {
    // Menu photo uploads go through a server action; images are capped at 2 MB in src/server/storage.ts.
    serverActions: { bodySizeLimit: "3mb" },
  },
  // Migrations and the local auth shim are read from disk at runtime; make sure they ship with server functions.
  outputFileTracingIncludes: {
    "/**/*": ["./supabase/migrations/*.sql", "./src/server/db/*.sql"],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
