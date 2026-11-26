import { createClient } from "@supabase/supabase-js";
import { getSupabasePublicConfig, isServiceRoleConfigured } from "./config";

let adminClient: ReturnType<typeof createClient> | null = null;

/**
 * Server-only Supabase client using SUPABASE_SERVICE_ROLE_KEY.
 * Never import or invoke from client components.
 */
export function createSupabaseAdminClient() {
  if (typeof window !== "undefined") {
    throw new Error("Security violation: createSupabaseAdminClient cannot run in the browser.");
  }
  if (!isServiceRoleConfigured()) {
    throw new Error(
      "SUPABASE_SERVICE_ROLE_KEY is missing or invalid. Configure it in server environment variables."
    );
  }
  if (!adminClient) {
    const { url } = getSupabasePublicConfig();
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
    adminClient = createClient(url, serviceKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
  }
  return adminClient;
}
