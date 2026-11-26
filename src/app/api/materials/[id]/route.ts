import { NextResponse } from "next/server";
import { getCurrentUserContext } from "@/lib/auth";
import { STORAGE_BUCKETS } from "@/lib/constants";
import { getMaterialDetail } from "@/lib/materials-service";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isServiceRoleConfigured } from "@/lib/supabase/config";
import { normalizeTags, updateMaterialSchema } from "@/lib/validation";
import type { Material } from "@/types/database";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: RouteContext) {
  const { id } = await context.params;
  const ctx = await getCurrentUserContext();
  const { searchParams } = new URL(request.url);
  const trackView = searchParams.get("trackView") === "1";

  const detail = await getMaterialDetail(id, ctx, { trackView });
  if (!detail) {
    return NextResponse.json({ error: "Material not found or access denied." }, { status: 404 });
  }

  return NextResponse.json(detail);
}

export async function PATCH(request: Request, context: RouteContext) {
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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = updateMaterialSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Validation failed" },
      { status: 400 }
    );
  }

  const updates: Record<string, unknown> = {};
  if (parsed.data.title !== undefined) updates.title = parsed.data.title;
  if (parsed.data.description !== undefined) updates.description = parsed.data.description;
  if (parsed.data.subject !== undefined) updates.subject = parsed.data.subject;
  if (parsed.data.categoryId !== undefined) updates.category_id = parsed.data.categoryId;
  if (parsed.data.tags !== undefined) updates.tags = normalizeTags(parsed.data.tags);
  if (parsed.data.visibility !== undefined) updates.visibility = parsed.data.visibility;

  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("materials")
    .update(updates as never)
    .eq("id", id)
    .select("*")
    .maybeSingle();

  if (error || !data) {
    return NextResponse.json(
      { error: error?.message || "Material not found" },
      { status: error ? 500 : 404 }
    );
  }

  await admin.from("activity_logs").insert({
    user_id: ctx.userId,
    material_id: id,
    action: "update",
    metadata: updates,
  } as never);

  const detail = await getMaterialDetail(id, ctx);
  return NextResponse.json({ material: detail?.material ?? data });
}

export async function DELETE(request: Request, context: RouteContext) {
  const { id } = await context.params;
  const ctx = await getCurrentUserContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!ctx.isAdmin) {
    return NextResponse.json({ error: "Forbidden: Only admins can delete materials." }, { status: 403 });
  }
  if (!isServiceRoleConfigured()) {
    return NextResponse.json({ error: "Server configuration incomplete." }, { status: 500 });
  }

  const { searchParams } = new URL(request.url);
  const permanent = searchParams.get("permanent") === "true";

  const admin = createSupabaseAdminClient();
  const { data: existingRow } = await admin
    .from("materials")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (!existingRow) {
    return NextResponse.json({ error: "Material not found" }, { status: 404 });
  }

  const existing = existingRow as Material;

  if (!permanent) {
    const { error: softErr } = await admin
      .from("materials")
      .update({
        deleted_at: new Date().toISOString(),
        deleted_by: ctx.userId,
      } as never)
      .eq("id", id);

    if (softErr) {
      return NextResponse.json({ error: softErr.message }, { status: 500 });
    }

    await admin.from("activity_logs").insert({
      user_id: ctx.userId,
      material_id: id,
      action: "soft_delete",
      metadata: { title: existing.title },
    } as never);

    return NextResponse.json({ deleted: true, permanent: false, id });
  }

  // Permanent deletion: remove current + all version objects from Supabase Storage first
  const { data: versions } = await admin
    .from("material_versions")
    .select("file_path, thumbnail_path")
    .eq("material_id", id);

  const filePaths = new Set<string>([existing.file_path]);
  const thumbPaths = new Set<string>();
  if (existing.thumbnail_path) thumbPaths.add(existing.thumbnail_path);

  for (const v of (versions || []) as Array<{ file_path: string; thumbnail_path: string | null }>) {
    if (v.file_path) filePaths.add(v.file_path);
    if (v.thumbnail_path) thumbPaths.add(v.thumbnail_path);
  }

  if (filePaths.size > 0) {
    await admin.storage.from(STORAGE_BUCKETS.MATERIALS).remove(Array.from(filePaths));
  }
  if (thumbPaths.size > 0) {
    await admin.storage.from(STORAGE_BUCKETS.THUMBNAILS).remove(Array.from(thumbPaths));
  }

  await admin.from("activity_logs").insert({
    user_id: ctx.userId,
    material_id: null,
    action: "hard_delete",
    metadata: { material_id: id, title: existing.title, file_name: existing.file_name },
  } as never);

  const { error: delErr } = await admin.from("materials").delete().eq("id", id);
  if (delErr) {
    return NextResponse.json({ error: delErr.message }, { status: 500 });
  }

  return NextResponse.json({ deleted: true, permanent: true, id });
}
