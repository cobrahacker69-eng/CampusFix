export function getPublicEnv() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const supabaseAnonKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    "";
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  const defaultCampusSlug =
    process.env.NEXT_PUBLIC_DEFAULT_CAMPUS_SLUG ?? "northbridge-polytechnic";
  const enableGoogleOAuth = process.env.NEXT_PUBLIC_ENABLE_GOOGLE_OAUTH === "true";

  const isSupabaseConfigured =
    Boolean(supabaseUrl) &&
    Boolean(supabaseAnonKey) &&
    !supabaseUrl.includes("your-project-ref") &&
    !supabaseAnonKey.includes("your-supabase-anon-key") &&
    !supabaseAnonKey.includes("your-supabase-publishable-key");

  return {
    supabaseUrl,
    supabaseAnonKey,
    appUrl,
    defaultCampusSlug,
    enableGoogleOAuth,
    isSupabaseConfigured,
  };
}
