import { describe, expect, it } from "vitest";
import {
  categorySchema,
  finalizeUploadSchema,
  normalizeTags,
  prepareUploadSchema,
  resolveAllowedMimeType,
  sanitizeFileName,
  slugify,
  updateSystemSettingsSchema,
} from "@/lib/validation";

describe("validation helpers", () => {
  it("resolves valid PDF and image extensions cleanly", () => {
    expect(resolveAllowedMimeType("notes.pdf", "application/pdf")).toBe("application/pdf");
    expect(resolveAllowedMimeType("diagram.jpg", "image/jpeg")).toBe("image/jpeg");
    expect(resolveAllowedMimeType("photo.jpeg", "image/jpeg")).toBe("image/jpeg");
    expect(resolveAllowedMimeType("screen.png", "image/png")).toBe("image/png");
    expect(resolveAllowedMimeType("cover.webp", "image/webp")).toBe("image/webp");
  });

  it("rejects unsupported extensions and mismatched MIME types", () => {
    expect(resolveAllowedMimeType("payload.exe", "application/x-msdownload")).toBeNull();
    expect(resolveAllowedMimeType("script.js", "application/pdf")).toBeNull();
    expect(resolveAllowedMimeType("fake.png", "application/pdf")).toBeNull();
  });

  it("sanitizes dangerous file names and generates slugs", () => {
    expect(sanitizeFileName("../../secret file (v1).pdf")).toBe("secret_file_v1_.pdf");
    expect(slugify("Computer Science & AI!")).toBe("computer-science-ai");
  });

  it("normalizes and deduplicates tags up to 15", () => {
    const tags = normalizeTags("React, react, Next.js , , TypeScript ");
    expect(tags).toEqual(["react", "next.js", "typescript"]);
  });
});

describe("Zod schemas", () => {
  const validHash = "a".repeat(64);

  it("validates prepareUploadSchema", () => {
    const valid = prepareUploadSchema.safeParse({
      fileName: "lab-manual.pdf",
      mimeType: "application/pdf",
      fileSize: 102400,
      fileHash: validHash,
    });
    expect(valid.success).toBe(true);

    const invalidHash = prepareUploadSchema.safeParse({
      fileName: "lab-manual.pdf",
      mimeType: "application/pdf",
      fileSize: 102400,
      fileHash: "short-hash",
    });
    expect(invalidHash.success).toBe(false);
  });

  it("validates finalizeUploadSchema and rejects empty titles", () => {
    const bad = finalizeUploadSchema.safeParse({
      title: "   ",
      filePath: "user-1/doc.pdf",
      fileName: "doc.pdf",
      mimeType: "application/pdf",
      fileSize: 500,
      fileHash: validHash,
    });
    expect(bad.success).toBe(false);
  });

  it("validates categorySchema and system settings bounds", () => {
    expect(categorySchema.safeParse({ name: "Physics", color: "#2563eb" }).success).toBe(true);
    expect(categorySchema.safeParse({ name: "A", color: "blue" }).success).toBe(false);
    expect(updateSystemSettingsSchema.safeParse({ max_file_size_bytes: 100 }).success).toBe(false);
  });
});
