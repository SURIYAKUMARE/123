import { NextResponse } from "next/server";
import { getCurrentUserContext } from "@/lib/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isServiceRoleConfigured } from "@/lib/supabase/config";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(_request: Request, context: RouteContext) {
  const { id } = await context.params;
  const ctx = await getCurrentUserContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!ctx.isAdmin) {
    return NextResponse.json({ error: "Forbidden: Admin privileges required." }, { status: 403 });
  }
  if (!isServiceRoleConfigured()) {
    return NextResponse.json({ error: "Server configuration incomplete." }, { status: 500 });
  }

  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("materials")
    .update({ deleted_at: null, deleted_by: null } as never)
    .eq("id", id)
    .select("id, title")
    .maybeSingle();

  if (error || !data) {
    return NextResponse.json(
      { error: error?.message || "Material not found in recycle bin." },
      { status: error ? 500 : 404 }
    );
  }

  await admin.from("activity_logs").insert({
    user_id: ctx.userId,
    material_id: id,
    action: "restore",
    metadata: { title: (data as { title: string }).title },
  } as never);

  return NextResponse.json({ restored: true, id });
}
