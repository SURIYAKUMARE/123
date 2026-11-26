import { NextResponse } from "next/server";
import { isServiceRoleConfigured, isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function GET() {
  const configured = isSupabaseConfigured();
  const serviceConfigured = isServiceRoleConfigured();

  if (!configured) {
    return NextResponse.json(
      {
        status: "unconfigured",
        supabaseConfigured: false,
        serviceRoleConfigured: false,
      },
      { status: 200 }
    );
  }

  let dbHealthy = false;
  if (serviceConfigured) {
    try {
      const admin = createSupabaseAdminClient();
      const { error } = await admin.from("system_settings").select("id").limit(1);
      dbHealthy = !error;
    } catch {
      dbHealthy = false;
    }
  }

  return NextResponse.json({
    status: dbHealthy ? "ok" : "degraded",
    supabaseConfigured: configured,
    serviceRoleConfigured: serviceConfigured,
    databaseConnected: dbHealthy,
    timestamp: new Date().toISOString(),
  });
}
