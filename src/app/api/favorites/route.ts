import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUserContext } from "@/lib/auth";
import { canUserReadMaterial } from "@/lib/materials-service";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isServiceRoleConfigured } from "@/lib/supabase/config";
import type { Material } from "@/types/database";

const toggleFavoriteSchema = z.object({
  materialId: z.string().uuid(),
});

export async function POST(request: Request) {
  const ctx = await getCurrentUserContext();
  if (!ctx) {
    return NextResponse.json({ error: "Workspace unavailable." }, { status: 401 });
  }
  if (!isServiceRoleConfigured()) {
    return NextResponse.json({ error: "Server configuration incomplete." }, { status: 500 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = toggleFavoriteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid materialId" }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  const { data: materialRow } = await admin
    .from("materials")
    .select("*")
    .eq("id", parsed.data.materialId)
    .maybeSingle();

  if (!materialRow || !canUserReadMaterial(materialRow as Material, ctx)) {
    return NextResponse.json({ error: "Material not found or inaccessible." }, { status: 404 });
  }

  const clientKey = ctx.clientKey || "shared-library";

  const { data: existing } = await admin
    .from("favorites")
    .select("id")
    .eq("client_key", clientKey)
    .eq("material_id", parsed.data.materialId)
    .maybeSingle();

  if (existing) {
    await admin
      .from("favorites")
      .delete()
      .eq("id", (existing as { id: string }).id);
    return NextResponse.json({ favorited: false });
  }

  const { error } = await admin.from("favorites").insert({
    user_id: ctx.userId ?? null,
    client_key: clientKey,
    material_id: parsed.data.materialId,
  } as never);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ favorited: true });
}
