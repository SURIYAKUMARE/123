import { NextResponse } from "next/server";
import { getCurrentUserContext } from "@/lib/auth";
import { STORAGE_BUCKETS } from "@/lib/constants";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isServiceRoleConfigured } from "@/lib/supabase/config";
import { bulkMaterialActionSchema } from "@/lib/validation";
import type { Material } from "@/types/database";

export async function POST(request: Request) {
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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = bulkMaterialActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid bulk request" },
      { status: 400 }
    );
  }

  const { ids, action, categoryId } = parsed.data;
  const admin = createSupabaseAdminClient();

  if (action === "soft_delete") {
    const { error } = await admin
      .from("materials")
      .update({ deleted_at: new Date().toISOString(), deleted_by: ctx.userId } as never)
      .in("id", ids);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  } else if (action === "restore") {
    const { error } = await admin
      .from("materials")
      .update({ deleted_at: null, deleted_by: null } as never)
      .in("id", ids);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  } else if (action === "set_public" || action === "set_private") {
    const visibility = action === "set_public" ? "public" : "private";
    const { error } = await admin
      .from("materials")
      .update({ visibility } as never)
      .in("id", ids);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  } else if (action === "set_category") {
    const { error } = await admin
      .from("materials")
      .update({ category_id: categoryId ?? null } as never)
      .in("id", ids);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  } else if (action === "hard_delete") {
    const [{ data: mats }, { data: vers }] = await Promise.all([
      admin.from("materials").select("id, file_path, thumbnail_path").in("id", ids),
      admin.from("material_versions").select("file_path, thumbnail_path").in("material_id", ids),
    ]);

    const filePaths = new Set<string>();
    const thumbPaths = new Set<string>();
    for (const m of (mats || []) as Array<Pick<Material, "file_path" | "thumbnail_path">>) {
      if (m.file_path) filePaths.add(m.file_path);
      if (m.thumbnail_path) thumbPaths.add(m.thumbnail_path);
    }
    for (const v of (vers || []) as Array<{ file_path: string; thumbnail_path: string | null }>) {
      if (v.file_path) filePaths.add(v.file_path);
      if (v.thumbnail_path) thumbPaths.add(v.thumbnail_path);
    }

    if (filePaths.size > 0) {
      await admin.storage.from(STORAGE_BUCKETS.MATERIALS).remove(Array.from(filePaths));
    }
    if (thumbPaths.size > 0) {
      await admin.storage.from(STORAGE_BUCKETS.THUMBNAILS).remove(Array.from(thumbPaths));
    }

    const { error } = await admin.from("materials").delete().in("id", ids);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, count: ids.length, action });
}
