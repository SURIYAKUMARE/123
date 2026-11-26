import { AllowedMimeType } from "./constants";

/**
 * Inspects binary magic bytes to ensure the uploaded file actually matches its declared MIME type.
 * Protects against spoofed extensions or disguised executables.
 */
export function verifyMagicBytes(bytes: Uint8Array, declaredMime: AllowedMimeType): boolean {
  if (bytes.length < 4) return false;

  switch (declaredMime) {
    case "application/pdf": {
      // PDF spec allows leading whitespace/BOM before %PDF- within first 1024 bytes
      const head = new TextDecoder("ascii", { fatal: false }).decode(
        bytes.subarray(0, Math.min(bytes.length, 1024))
      );
      return head.includes("%PDF-");
    }
    case "image/jpeg": {
      // JPEG starts with FF D8 FF
      return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    }
    case "image/png": {
      // PNG signature: 89 50 4E 47 0D 0A 1A 0A
      return (
        bytes.length >= 8 &&
        bytes[0] === 0x89 &&
        bytes[1] === 0x50 &&
        bytes[2] === 0x4e &&
        bytes[3] === 0x47 &&
        bytes[4] === 0x0d &&
        bytes[5] === 0x0a &&
        bytes[6] === 0x1a &&
        bytes[7] === 0x0a
      );
    }
    case "image/webp": {
      // WEBP container: "RIFF" at 0..3 and "WEBP" at 8..11
      return (
        bytes.length >= 12 &&
        bytes[0] === 0x52 &&
        bytes[1] === 0x49 &&
        bytes[2] === 0x46 &&
        bytes[3] === 0x46 &&
        bytes[8] === 0x57 &&
        bytes[9] === 0x45 &&
        bytes[10] === 0x42 &&
        bytes[11] === 0x50
      );
    }
    default:
      return false;
  }
}

export function detectImageMimeFromBytes(bytes: Uint8Array): "image/jpeg" | "image/png" | "image/webp" | null {
  if (verifyMagicBytes(bytes, "image/webp")) return "image/webp";
  if (verifyMagicBytes(bytes, "image/png")) return "image/png";
  if (verifyMagicBytes(bytes, "image/jpeg")) return "image/jpeg";
  return null;
}
