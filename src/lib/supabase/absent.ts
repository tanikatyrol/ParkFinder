/** Stands in for @supabase/supabase-js in builds without accounts (see next.config.ts). */
export function createClient(): never {
  throw new Error("Supabase is not configured.");
}
