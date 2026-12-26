import type { NextConfig } from "next";

// Used to version the service worker cache, so every new deployment refreshes it.
const buildId = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 8) ?? Date.now().toString(36);

// Without Supabase settings the app never talks to Supabase, so don't ship its library.
const accounts = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
);

/** The only places the app may load from or talk to. */
function contentSecurityPolicy() {
  const supabase = URL.parse(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "")?.origin;
  const dev = process.env.NODE_ENV !== "production";
  return [
    "default-src 'self'",
    // Next.js puts small inline scripts in static pages; `next dev` also needs eval.
    `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data: https://tile.openstreetmap.org",
    ["connect-src 'self'", supabase, supabase?.replace(/^http/, "ws")].filter(Boolean).join(" "),
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    // Only block framing on Vercel, so local tools and preview panes can still embed the app.
    ...(process.env.VERCEL ? ["frame-ancestors 'none'"] : []),
  ].join("; ");
}

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // The microphone is allowed for ParkFinder itself, for speaking notes instead of typing them.
  { key: "Permissions-Policy", value: "camera=(self), geolocation=(self), microphone=(self)" },
  { key: "Content-Security-Policy", value: contentSecurityPolicy() },
];

const nextConfig: NextConfig = {
  // Keep `next dev` from adding AI-assistant files to the repository.
  agentRules: false,
  env: {
    NEXT_PUBLIC_BUILD_ID: buildId,
  },
  turbopack: {
    resolveAlias: accounts ? {} : { "@supabase/supabase-js": "./src/lib/supabase/absent.ts" },
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      { source: "/(.*)", headers: securityHeaders },
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
        ],
      },
    ];
  },
};

export default nextConfig;
