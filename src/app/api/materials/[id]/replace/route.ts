import { NextResponse } from "next/server";
import { getCurrentUserContext, getSystemSettings } from "@/lib/auth";
import { STORAGE_BUCKETS } from "@/lib/constants";
import { getMaterialDetail, verifyStoredFileObject } from "@/lib/materials-service";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isServiceRoleConfigured } from "@/lib/supabase/config";
import { replaceMaterialSchema } from "@/lib/validation";
import type { Material } from "@/types/database";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  const { id } = await context.params;
  const ctx = await getCurrentUserContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!ctx.isAdmin) {
    return NextResponse.json({ error: "Forbidden: Only admins can replace material files." }, { status: 403 });
  }
  if (!isServiceRoleConfigured()) {
    return NextResponse.json({ error: "Server configuration incomplete." }, { status: 500 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const parsed = replaceMaterialSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid replacement payload" },
      { status: 400 }
    );
  }

  const input = parsed.data;
  const expectedPrefix = `${ctx.userId || "library"}/`;
  if (!input.filePath.startsWith(expectedPrefix)) {
    return NextResponse.json({ error: "Invalid object path" }, { status: 403 });
  }

  const admin = createSupabaseAdminClient();
  const { data: existingRow } = await admin
    .from("materials")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (!existingRow) {
    await admin.storage.from(STORAGE_BUCKETS.MATERIALS).remove([input.filePath]);
    return NextResponse.json({ error: "Material not found" }, { status: 404 });
  }

  const existing = existingRow as Material;
  const settings = await getSystemSettings();

  const fileCheck = await verifyStoredFileObject(
    STORAGE_BUCKETS.MATERIALS,
    input.filePath,
    input.mimeType,
    settings.max_file_size_bytes
  );

  if (!fileCheck.valid) {
    await admin.storage.from(STORAGE_BUCKETS.MATERIALS).remove([input.filePath]);
    if (input.thumbnailPath) {
      await admin.storage.from(STORAGE_BUCKETS.THUMBNAILS).remove([input.thumbnailPath]);
    }
    return NextResponse.json(
      { error: fileCheck.reason || "Replacement file failed server validation." },
      { status: 400 }
    );
  }

  const nextVersion = existing.current_version + 1;
  const nextFileType = input.mimeType === "application/pdf" ? "pdf" : "image";

  const { error: versionErr } = await admin.from("material_versions").insert({
    material_id: id,
    version_number: nextVersion,
    file_name: input.fileName,
    file_path: input.filePath,
    thumbnail_path: input.thumbnailPath,
    mime_type: input.mimeType,
    file_size: fileCheck.actualSize || input.fileSize,
    file_hash: input.fileHash.toLowerCase(),
    change_note: input.changeNote,
    uploaded_by: ctx.userId,
  } as never);

  if (versionErr) {
    return NextResponse.json({ error: versionErr.message }, { status: 500 });
  }

  const { error: updateErr } = await admin
    .from("materials")
    .update({
      file_name: input.fileName,
      file_path: input.filePath,
      thumbnail_path: input.thumbnailPath,
      file_type: nextFileType,
      mime_type: input.mimeType,
      file_size: fileCheck.actualSize || input.fileSize,
      file_hash: input.fileHash.toLowerCase(),
      page_count: input.pageCount,
      width: input.width,
      height: input.height,
      current_version: nextVersion,
    } as never)
    .eq("id", id);

  if (updateErr) {
    return NextResponse.json({ error: updateErr.message }, { status: 500 });
  }

  await admin.from("activity_logs").insert({
    user_id: ctx.userId,
    material_id: id,
    action: "replace",
    metadata: { version: nextVersion, change_note: input.changeNote },
  } as never);

  const detail = await getMaterialDetail(id, ctx);
  return NextResponse.json(detail);
}
