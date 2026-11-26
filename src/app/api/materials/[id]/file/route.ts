import { NextResponse } from "next/server";
import { getCurrentUserContext } from "@/lib/auth";
import { STORAGE_BUCKETS } from "@/lib/constants";
import { canUserReadMaterial } from "@/lib/materials-service";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isServiceRoleConfigured } from "@/lib/supabase/config";
import type { Material } from "@/types/database";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: RouteContext) {
  const { id } = await context.params;
  if (!isServiceRoleConfigured()) {
    return NextResponse.json({ error: "Storage unavailable" }, { status: 500 });
  }

  const ctx = await getCurrentUserContext();
  const admin = createSupabaseAdminClient();
  const { data: row } = await admin
    .from("materials")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (!row) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const material = row as Material;
  if (!canUserReadMaterial(material, ctx)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { data: signed, error } = await admin.storage
    .from(STORAGE_BUCKETS.MATERIALS)
    .createSignedUrl(material.file_path, 3600);

  if (error || !signed?.signedUrl) {
    return NextResponse.json({ error: "Preview unavailable" }, { status: 404 });
  }

  return NextResponse.redirect(signed.signedUrl, {
    headers: {
      "Cache-Control": "private, max-age=300",
    },
  });
}
