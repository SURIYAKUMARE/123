import { NextResponse } from "next/server";
import { getCurrentUserContext } from "@/lib/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isServiceRoleConfigured } from "@/lib/supabase/config";
import { updateUserPermissionsSchema } from "@/lib/validation";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  const { id } = await context.params;
  const ctx = await getCurrentUserContext();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!ctx.isAdmin) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  if (!isServiceRoleConfigured()) {
    return NextResponse.json({ error: "Server configuration incomplete." }, { status: 500 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = updateUserPermissionsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Validation failed" },
      { status: 400 }
    );
  }

  // Prevent admin from deactivating or demoting themselves
  if (id === ctx.userId) {
    if (parsed.data.role === "viewer" || parsed.data.is_active === false) {
      return NextResponse.json(
        { error: "You cannot demote or deactivate your own administrator account." },
        { status: 400 }
      );
    }
  }

  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("profiles")
    .update(parsed.data as never)
    .eq("id", id)
    .select("*")
    .maybeSingle();

  if (error || !data) {
    return NextResponse.json(
      { error: error?.message || "User not found" },
      { status: error ? 500 : 404 }
    );
  }

  return NextResponse.json({ user: data });
}
