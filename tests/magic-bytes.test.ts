import { describe, expect, it } from "vitest";
import { detectImageMimeFromBytes, verifyMagicBytes } from "@/lib/magic-bytes";

describe("verifyMagicBytes", () => {
  it("accepts valid PDF header", () => {
    const pdfBytes = new TextEncoder().encode("%PDF-1.7\n1 0 obj\n");
    expect(verifyMagicBytes(pdfBytes, "application/pdf")).toBe(true);
  });

  it("accepts PDF header preceded by whitespace", () => {
    const pdfBytes = new TextEncoder().encode("  \r\n%PDF-1.4\n");
    expect(verifyMagicBytes(pdfBytes, "application/pdf")).toBe(true);
  });

  it("rejects disguised executable or script claiming to be PDF", () => {
    const exeBytes = new Uint8Array([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00]); // MZ header
    const htmlBytes = new TextEncoder().encode("<html><script>alert(1)</script></html>");
    expect(verifyMagicBytes(exeBytes, "application/pdf")).toBe(false);
    expect(verifyMagicBytes(htmlBytes, "application/pdf")).toBe(false);
  });

  it("accepts valid JPEG, PNG, and WEBP signatures", () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
    const webp = new Uint8Array([
      0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
    ]);

    expect(verifyMagicBytes(jpeg, "image/jpeg")).toBe(true);
    expect(verifyMagicBytes(png, "image/png")).toBe(true);
    expect(verifyMagicBytes(webp, "image/webp")).toBe(true);

    expect(detectImageMimeFromBytes(jpeg)).toBe("image/jpeg");
    expect(detectImageMimeFromBytes(png)).toBe("image/png");
    expect(detectImageMimeFromBytes(webp)).toBe("image/webp");
  });

  it("rejects mismatched MIME types and empty buffers", () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
    expect(verifyMagicBytes(jpeg, "image/png")).toBe(false);
    expect(verifyMagicBytes(jpeg, "application/pdf")).toBe(false);
    expect(verifyMagicBytes(new Uint8Array([]), "image/jpeg")).toBe(false);
  });
});
