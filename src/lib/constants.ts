export const ALLOWED_MIME_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export type AllowedMimeType = (typeof ALLOWED_MIME_TYPES)[number];

export const MIME_TO_EXTENSIONS: Record<AllowedMimeType, string[]> = {
  "application/pdf": [".pdf"],
  "image/jpeg": [".jpg", ".jpeg"],
  "image/png": [".png"],
  "image/webp": [".webp"],
};

export const EXTENSION_TO_MIME: Record<string, AllowedMimeType> = {
  ".pdf": "application/pdf",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
};

export const STORAGE_BUCKETS = {
  MATERIALS: "materials",
  THUMBNAILS: "thumbnails",
} as const;

export const DEFAULT_MAX_FILE_SIZE_BYTES =
  Number(process.env.DEFAULT_MAX_FILE_SIZE_MB || 50) * 1024 * 1024;

export const DEFAULT_STORAGE_QUOTA_BYTES =
  Number(process.env.DEFAULT_STORAGE_QUOTA_MB || 1024) * 1024 * 1024;

export const SUBJECT_SUGGESTIONS = [
  "Computer Science",
  "Data Structures",
  "Computer Networks",
  "Mathematics",
  "Physics",
  "Electrical Engineering",
  "UI/UX Design",
  "Architecture",
  "Business & Finance",
  "Research & Documentation",
] as const;
