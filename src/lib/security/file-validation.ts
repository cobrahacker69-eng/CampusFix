/**
 * Magic-byte and size verification for uploaded image files.
 * Never trusts client-supplied Content-Type or filename extension alone.
 */

export const ALLOWED_IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export type AllowedImageMimeType = (typeof ALLOWED_IMAGE_MIME_TYPES)[number];

export const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_AVATAR_BYTES = 2 * 1024 * 1024; // 2 MB

export interface ValidatedImageFile {
  ok: true;
  detectedMime: AllowedImageMimeType;
  extension: "jpg" | "png" | "webp";
  sizeBytes: number;
}

export interface InvalidImageFile {
  ok: false;
  error: string;
}

/**
 * Inspects file header magic bytes to determine true image format.
 */
export function detectImageMimeFromBytes(bytes: Uint8Array): AllowedImageMimeType | null {
  if (bytes.length < 12) return null;

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }

  // WEBP: "RIFF" .... "WEBP"
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }

  return null;
}

export function validateUploadedImage(
  buffer: ArrayBuffer,
  claimedMime: string,
  maxBytes = MAX_ATTACHMENT_BYTES
): ValidatedImageFile | InvalidImageFile {
  if (buffer.byteLength === 0) {
    return { ok: false, error: "Uploaded file is empty." };
  }
  if (buffer.byteLength > maxBytes) {
    const maxMb = (maxBytes / (1024 * 1024)).toFixed(1);
    return { ok: false, error: `File exceeds maximum allowed size of ${maxMb} MB.` };
  }

  const bytes = new Uint8Array(buffer.slice(0, 16));
  const detectedMime = detectImageMimeFromBytes(bytes);
  if (!detectedMime) {
    return {
      ok: false,
      error: "Invalid image format. Only verified JPEG, PNG, and WEBP images are permitted.",
    };
  }

  if (
    claimedMime &&
    !ALLOWED_IMAGE_MIME_TYPES.includes(claimedMime as AllowedImageMimeType)
  ) {
    return { ok: false, error: "Unsupported MIME type." };
  }

  const extension =
    detectedMime === "image/jpeg" ? "jpg" : detectedMime === "image/png" ? "png" : "webp";

  return {
    ok: true,
    detectedMime,
    extension,
    sizeBytes: buffer.byteLength,
  };
}
