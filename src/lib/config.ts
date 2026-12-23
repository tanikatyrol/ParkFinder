/**
 * Decides how the app runs:
 *  - "cloud": Supabase is configured → sign-in, database and photo storage.
 *  - "local": no Supabase variables → records are kept on this device only.
 *  - "misconfigured": variables are present but wrong → explain how to fix.
 */

export type AppMode = "cloud" | "local" | "misconfigured";

export interface AppConfig {
  mode: AppMode;
  supabaseUrl: string;
  supabaseKey: string;
  problem: string | null;
}

/** Legacy keys are JWTs; read the role claim without verifying the signature. */
function jwtRole(key: string): string | null {
  const payload = key.split(".")[1];
  if (!payload) return null;
  try {
    const json = atob(payload.replace(/-/g, "+").replace(/_/g, "/"));
    return (JSON.parse(json) as { role?: string }).role ?? null;
  } catch {
    return null;
  }
}

export function resolveConfig(rawUrl: string | undefined, rawKey: string | undefined): AppConfig {
  // People often paste the REST endpoint or add a trailing slash; accept both.
  const supabaseUrl = (rawUrl ?? "").trim().replace(/\/+$/, "").replace(/\/rest\/v1$/, "");
  const supabaseKey = (rawKey ?? "").trim();
  const result = (mode: AppMode, problem: string | null = null): AppConfig => ({
    mode,
    supabaseUrl,
    supabaseKey,
    problem,
  });

  if (!supabaseUrl && !supabaseKey) return result("local");
  if (!supabaseUrl) return result("misconfigured", "NEXT_PUBLIC_SUPABASE_URL is missing.");
  if (!supabaseKey) {
    return result("misconfigured", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY is missing.");
  }
  if (!/^https:\/\//.test(supabaseUrl) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(supabaseUrl)) {
    return result(
      "misconfigured",
      "NEXT_PUBLIC_SUPABASE_URL should look like https://your-project-ref.supabase.co",
    );
  }
  if (supabaseKey.startsWith("sb_secret_") || jwtRole(supabaseKey) === "service_role") {
    return result(
      "misconfigured",
      "You used a SECRET key. It must never be public: replace it with the publishable key (sb_publishable_…) and rotate the secret key in Supabase.",
    );
  }
  return result("cloud");
}

export const config = resolveConfig(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
);

export const PHOTO_BUCKET = "parking-photos";
export const MAX_PHOTOS_PER_SESSION = 10;

/** Input length limits; the database has matching CHECK constraints. */
export const LIMITS = {
  location: 200,
  floor: 50,
  zone: 50,
  bay: 50,
  notes: 2000,
  vehicleName: 40,
  plate: 20,
} as const;
