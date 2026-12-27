import type { NextConfig } from "next";

// A browser Supabase client must never be built with administrative credentials.
const clientKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
if (
  clientKey.startsWith("sb_secret_") ||
  (clientKey.split(".").length === 3 &&
    JSON.parse(Buffer.from(clientKey.split(".")[1], "base64url").toString())
      .role !== "anon")
) {
  throw new Error(
    "Use a Supabase publishable or legacy anon key for the web client.",
  );
}

const nextConfig: NextConfig = {
  devIndicators: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "no-referrer" },
          {
            key: "Content-Security-Policy",
            value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'",
          },
        ],
      },
      {
        source: "/sw.js",
        headers: [
          {
            key: "Cache-Control",
            value: "no-cache, no-store, must-revalidate",
          },
        ],
      },
    ];
  },
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  partialPrefetching: true,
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
