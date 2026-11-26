import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { getCurrentUserContext, getSystemSettings } from "@/lib/auth";
import { STORAGE_BUCKETS } from "@/lib/constants";
import { checkRateLimit, getClientIdentifier } from "@/lib/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isServiceRoleConfigured } from "@/lib/supabase/config";
import { getTotalStorageUsedBytes } from "@/lib/materials-service";
import {
  prepareUploadSchema,
  resolveAllowedMimeType,
  sanitizeFileName,
} from "@/lib/validation";

export async function POST(request: Request) {
  const clientIp = getClientIdentifier(request.headers);
  const rate = checkRateLimit(`prepare-upload:${clientIp}`, 40, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many upload requests. Please wait a moment and try again." },
      {
        status: 429,
        headers: { "Retry-After": String(rate.retryAfterSeconds) },
      }
    );
  }

  const ctx = await getCurrentUserContext();
  if (!ctx) {
    return NextResponse.json({ error: "Authentication required to upload files." }, { status: 401 });
  }
  if (!ctx.canUpload) {
    return NextResponse.json(
      { error: "Forbidden: You do not have permission to upload materials." },
      { status: 403 }
    );
  }
  if (!isServiceRoleConfigured()) {
    return NextResponse.json(
      { error: "Server storage configuration is incomplete (missing SUPABASE_SERVICE_ROLE_KEY)." },
      { status: 500 }
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
  }

  const parsed = prepareUploadSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid file metadata" },
      { status: 400 }
    );
  }

  const { fileName, mimeType, fileSize, fileHash, allowDuplicate, includeThumbnail } = parsed.data;

  // Validate extension vs MIME type consistency
  const resolvedMime = resolveAllowedMimeType(fileName, mimeType);
  if (!resolvedMime || resolvedMime !== mimeType) {
    return NextResponse.json(
      { error: "Unsupported or mismatched file extension and MIME type. Allowed: PDF, JPG, JPEG, PNG, WEBP." },
      { status: 400 }
    );
  }

  const settings = await getSystemSettings();
  if (fileSize > settings.max_file_size_bytes) {
    return NextResponse.json(
      {
        error: `File exceeds configured upload limit of ${Math.round(
          settings.max_file_size_bytes / (1024 * 1024)
        )} MB.`,
      },
      { status: 413 }
    );
  }

  const storageUsed = await getTotalStorageUsedBytes();
  if (storageUsed + fileSize > settings.storage_quota_bytes) {
    return NextResponse.json(
      {
        error: "Storage quota exceeded. Please free space or ask an administrator to increase the storage quota.",
        code: "QUOTA_EXCEEDED",
        storageUsedBytes: storageUsed,
        storageQuotaBytes: settings.storage_quota_bytes,
      },
      { status: 507 }
    );
  }

  const admin = createSupabaseAdminClient();

  // Duplicate file detection by SHA-256 hash among active materials
  if (!allowDuplicate) {
    const { data: existing } = await admin
      .from("materials")
      .select("id, title, file_name, created_at")
      .eq("file_hash", fileHash.toLowerCase())
      .is("deleted_at", null)
      .limit(1)
      .maybeSingle();

    if (existing) {
      return NextResponse.json(
        {
          error: "A matching file already exists in the library.",
          code: "DUPLICATE_FILE",
          duplicate: existing,
        },
        { status: 409 }
      );
    }
  }

  const uuid = randomUUID();
  const safeName = sanitizeFileName(fileName);
  const ownerFolder = ctx.userId || "library";
  const filePath = `${ownerFolder}/${uuid}-${safeName}`;
  const thumbnailPath = includeThumbnail ? `${ownerFolder}/${uuid}-thumb.webp` : null;

  const { data: fileUploadData, error: fileSignError } = await admin.storage
    .from(STORAGE_BUCKETS.MATERIALS)
    .createSignedUploadUrl(filePath);

  if (fileSignError || !fileUploadData) {
    return NextResponse.json(
      { error: fileSignError?.message || "Failed to initialize cloud upload URL." },
      { status: 500 }
    );
  }

  let thumbnailUpload: { signedUrl: string; token: string; path: string } | null = null;
  if (thumbnailPath) {
    const { data: thumbSignData, error: thumbSignError } = await admin.storage
      .from(STORAGE_BUCKETS.THUMBNAILS)
      .createSignedUploadUrl(thumbnailPath);

    if (!thumbSignError && thumbSignData) {
      thumbnailUpload = {
        signedUrl: thumbSignData.signedUrl,
        token: thumbSignData.token,
        path: thumbnailPath,
      };
    }
  }

  return NextResponse.json({
    fileUpload: {
      signedUrl: fileUploadData.signedUrl,
      token: fileUploadData.token,
      path: filePath,
    },
    thumbnailUpload,
    maxFileSizeBytes: settings.max_file_size_bytes,
  });
}
