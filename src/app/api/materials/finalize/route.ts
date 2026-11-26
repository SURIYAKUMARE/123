import { NextResponse } from "next/server";
import { getCurrentUserContext, getSystemSettings } from "@/lib/auth";
import { STORAGE_BUCKETS } from "@/lib/constants";
import { checkRateLimit, getClientIdentifier } from "@/lib/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isServiceRoleConfigured } from "@/lib/supabase/config";
import {
  enrichMaterials,
  verifyStoredFileObject,
} from "@/lib/materials-service";
import { finalizeUploadSchema, normalizeTags } from "@/lib/validation";
import type { Material } from "@/types/database";

export async function POST(request: Request) {
  const clientIp = getClientIdentifier(request.headers);
  const rate = checkRateLimit(`finalize-upload:${clientIp}`, 40, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded. Try again shortly." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } }
    );
  }

  const ctx = await getCurrentUserContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!ctx.canUpload) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (!isServiceRoleConfigured()) {
    return NextResponse.json({ error: "Server configuration incomplete." }, { status: 500 });
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const parsed = finalizeUploadSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid material metadata" },
      { status: 400 }
    );
  }

  const input = parsed.data;
  const expectedPrefix = `${ctx.userId || "library"}/`;
  if (!input.filePath.startsWith(expectedPrefix)) {
    return NextResponse.json({ error: "Invalid storage object ownership path." }, { status: 403 });
  }
  if (input.thumbnailPath && !input.thumbnailPath.startsWith(expectedPrefix)) {
    return NextResponse.json({ error: "Invalid thumbnail ownership path." }, { status: 403 });
  }

  const admin = createSupabaseAdminClient();
  const settings = await getSystemSettings();

  // Server-side magic-bytes & byte-size validation on the primary file
  const fileVerification = await verifyStoredFileObject(
    STORAGE_BUCKETS.MATERIALS,
    input.filePath,
    input.mimeType,
    settings.max_file_size_bytes
  );

  if (!fileVerification.valid) {
    await admin.storage.from(STORAGE_BUCKETS.MATERIALS).remove([input.filePath]);
    if (input.thumbnailPath) {
      await admin.storage.from(STORAGE_BUCKETS.THUMBNAILS).remove([input.thumbnailPath]);
    }
    return NextResponse.json(
      { error: fileVerification.reason || "Uploaded file failed server-side validation." },
      { status: 400 }
    );
  }

  // Server-side verification on generated thumbnail if present
  let verifiedThumbnailPath: string | null = input.thumbnailPath ?? null;
  if (verifiedThumbnailPath) {
    const thumbCheckWebp = await verifyStoredFileObject(
      STORAGE_BUCKETS.THUMBNAILS,
      verifiedThumbnailPath,
      "image/webp",
      5 * 1024 * 1024
    );
    const thumbCheckPng = thumbCheckWebp.valid
      ? thumbCheckWebp
      : await verifyStoredFileObject(
          STORAGE_BUCKETS.THUMBNAILS,
          verifiedThumbnailPath,
          "image/png",
          5 * 1024 * 1024
        );
    const thumbCheckJpg = thumbCheckPng.valid
      ? thumbCheckPng
      : await verifyStoredFileObject(
          STORAGE_BUCKETS.THUMBNAILS,
          verifiedThumbnailPath,
          "image/jpeg",
          5 * 1024 * 1024
        );

    if (!thumbCheckJpg.valid) {
      await admin.storage.from(STORAGE_BUCKETS.THUMBNAILS).remove([verifiedThumbnailPath]);
      verifiedThumbnailPath = null;
    }
  }

  // Non-admins can upload only if permitted; private visibility allowed for all uploaders
  const fileType = input.mimeType === "application/pdf" ? "pdf" : "image";
  const cleanTags = normalizeTags(input.tags);

  const { data: createdRow, error: insertError } = await admin
    .from("materials")
    .insert({
      title: input.title,
      description: input.description,
      subject: input.subject,
      file_name: input.fileName,
      file_path: input.filePath,
      thumbnail_path: verifiedThumbnailPath,
      file_type: fileType,
      mime_type: input.mimeType,
      file_size: fileVerification.actualSize || input.fileSize,
      file_hash: input.fileHash.toLowerCase(),
      page_count: input.pageCount,
      width: input.width,
      height: input.height,
      category_id: input.categoryId,
      uploaded_by: ctx.userId,
      tags: cleanTags,
      visibility: input.visibility,
      current_version: 1,
    } as never)
    .select("*")
    .single();

  if (insertError || !createdRow) {
    await admin.storage.from(STORAGE_BUCKETS.MATERIALS).remove([input.filePath]);
    if (verifiedThumbnailPath) {
      await admin.storage.from(STORAGE_BUCKETS.THUMBNAILS).remove([verifiedThumbnailPath]);
    }
    return NextResponse.json(
      { error: insertError?.message || "Failed to save material record in PostgreSQL." },
      { status: 500 }
    );
  }

  const material = createdRow as Material;

  await Promise.all([
    admin.from("material_versions").insert({
      material_id: material.id,
      version_number: 1,
      file_name: material.file_name,
      file_path: material.file_path,
      thumbnail_path: material.thumbnail_path,
      mime_type: material.mime_type,
      file_size: material.file_size,
      file_hash: material.file_hash,
      change_note: "Initial upload",
      uploaded_by: ctx.userId,
    } as never),
    admin.from("activity_logs").insert({
      user_id: ctx.userId,
      material_id: material.id,
      action: "upload",
      metadata: {
        file_type: material.file_type,
        file_size: material.file_size,
        visibility: material.visibility,
      },
    } as never),
  ]);

  const enriched = await enrichMaterials([material], ctx);
  return NextResponse.json({ material: enriched[0] }, { status: 201 });
}
