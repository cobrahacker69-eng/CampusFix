import "server-only";
import { createClient } from "@supabase/supabase-js";
import { getPublicEnv } from "@/lib/env";

/**
 * Server-only privileged Supabase client using SUPABASE_SERVICE_ROLE_KEY.
 * Must NEVER be imported from client components or exposed to the browser.
 */
export function createSupabaseAdminClient() {
  const { supabaseUrl } = getPublicEnv();
  const serviceRoleKey =
    process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || "";

  if (
    !supabaseUrl ||
    !serviceRoleKey ||
    serviceRoleKey.includes("your-supabase-service-role-key") ||
    serviceRoleKey.includes("your-supabase-secret-key")
  ) {
    return null;
  }

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
