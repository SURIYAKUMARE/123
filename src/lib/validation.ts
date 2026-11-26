import { z } from "zod";
import { ALLOWED_MIME_TYPES, EXTENSION_TO_MIME, MIME_TO_EXTENSIONS, type AllowedMimeType } from "./constants";

export function getFileExtension(fileName: string): string {
  const idx = fileName.lastIndexOf(".");
  if (idx <= 0) return "";
  return fileName.slice(idx).toLowerCase();
}

export function resolveAllowedMimeType(fileName: string, rawMimeType?: string): AllowedMimeType | null {
  const ext = getFileExtension(fileName);
  const normalizedMime = (rawMimeType || "").toLowerCase().trim();

  if ((ALLOWED_MIME_TYPES as readonly string[]).includes(normalizedMime)) {
    const typedMime = normalizedMime as AllowedMimeType;
    const validExts = MIME_TO_EXTENSIONS[typedMime];
    if (!ext || validExts.includes(ext)) {
      return typedMime;
    }
    return null;
  }

  if (ext && EXTENSION_TO_MIME[ext]) {
    return EXTENSION_TO_MIME[ext];
  }

  return null;
}

export function sanitizeFileName(fileName: string): string {
  const base = fileName.split(/[\\/]/).pop() || "material";
  const cleaned = base
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .replace(/_{2,}/g, "_")
    .slice(0, 140);
  return cleaned || "material";
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export function normalizeTags(tags: string[] | string): string[] {
  const raw = Array.isArray(tags) ? tags : tags.split(",");
  const seen = new Set<string>();
  const result: string[] = [];

  for (const tag of raw) {
    const clean = tag.trim().toLowerCase().replace(/\s+/g, " ").slice(0, 40);
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      result.push(clean);
    }
    if (result.length >= 15) break;
  }

  return result;
}

export const prepareUploadSchema = z.object({
  fileName: z.string().min(1).max(255),
  mimeType: z.enum(ALLOWED_MIME_TYPES),
  fileSize: z.number().int().positive(),
  fileHash: z.string().regex(/^[a-f0-9]{64}$/i, "Invalid SHA-256 hash"),
  allowDuplicate: z.boolean().optional().default(false),
  includeThumbnail: z.boolean().optional().default(true),
});

export const finalizeUploadSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(180),
  description: z.string().trim().max(4000).optional().default(""),
  subject: z.string().trim().max(120).optional().default(""),
  categoryId: z.string().uuid().nullable().optional().default(null),
  tags: z.array(z.string().trim().max(40)).max(15).optional().default([]),
  visibility: z.enum(["public", "private"]).optional().default("public"),
  filePath: z.string().min(5).max(500),
  thumbnailPath: z.string().min(5).max(500).nullable().optional().default(null),
  fileName: z.string().min(1).max(255),
  mimeType: z.enum(ALLOWED_MIME_TYPES),
  fileSize: z.number().int().positive(),
  fileHash: z.string().regex(/^[a-f0-9]{64}$/i),
  pageCount: z.number().int().positive().nullable().optional().default(null),
  width: z.number().int().positive().nullable().optional().default(null),
  height: z.number().int().positive().nullable().optional().default(null),
});

export const updateMaterialSchema = z.object({
  title: z.string().trim().min(1).max(180).optional(),
  description: z.string().trim().max(4000).optional(),
  subject: z.string().trim().max(120).optional(),
  categoryId: z.string().uuid().nullable().optional(),
  tags: z.array(z.string().trim().max(40)).max(15).optional(),
  visibility: z.enum(["public", "private"]).optional(),
});

export const replaceMaterialSchema = z.object({
  filePath: z.string().min(5).max(500),
  thumbnailPath: z.string().min(5).max(500).nullable().optional().default(null),
  fileName: z.string().min(1).max(255),
  mimeType: z.enum(ALLOWED_MIME_TYPES),
  fileSize: z.number().int().positive(),
  fileHash: z.string().regex(/^[a-f0-9]{64}$/i),
  changeNote: z.string().trim().max(500).optional().default("Replaced file version"),
  pageCount: z.number().int().positive().nullable().optional().default(null),
  width: z.number().int().positive().nullable().optional().default(null),
  height: z.number().int().positive().nullable().optional().default(null),
});

export const categorySchema = z.object({
  name: z.string().trim().min(2, "Category name must be at least 2 characters").max(60),
  description: z.string().trim().max(500).optional().default(""),
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, "Color must be a 6-digit hex code")
    .optional()
    .default("#4f46e5"),
});

export const updateUserPermissionsSchema = z.object({
  role: z.enum(["admin", "viewer"]).optional(),
  can_download: z.boolean().optional(),
  can_view_private: z.boolean().optional(),
  can_upload: z.boolean().optional(),
  is_active: z.boolean().optional(),
  full_name: z.string().trim().min(1).max(120).optional(),
});

export const updateSystemSettingsSchema = z.object({
  max_file_size_bytes: z
    .number()
    .int()
    .min(1024 * 1024, "Minimum file limit is 1 MB")
    .max(500 * 1024 * 1024, "Maximum file limit is 500 MB")
    .optional(),
  storage_quota_bytes: z
    .number()
    .int()
    .min(10 * 1024 * 1024, "Minimum quota is 10 MB")
    .max(1024 * 1024 * 1024 * 100, "Maximum quota is 100 GB")
    .optional(),
  allow_viewer_uploads: z.boolean().optional(),
});

export const bulkMaterialActionSchema = z.object({
  ids: z.array(z.string().uuid()).min(1).max(100),
  action: z.enum(["soft_delete", "restore", "hard_delete", "set_public", "set_private", "set_category"]),
  categoryId: z.string().uuid().nullable().optional(),
});
