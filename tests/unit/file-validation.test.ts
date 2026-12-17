import { describe, expect, it } from "vitest";
import {
  detectImageMimeFromBytes,
  MAX_AVATAR_BYTES,
  validateUploadedImage,
} from "@/lib/security/file-validation";

describe("image magic-byte and size validation", () => {
  it("accepts genuine PNG magic bytes", () => {
    const bytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 1]);
    expect(detectImageMimeFromBytes(bytes)).toBe("image/png");
    const res = validateUploadedImage(bytes.buffer, "image/png");
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.detectedMime).toBe("image/png");
      expect(res.extension).toBe("png");
    }
  });

  it("accepts genuine JPEG magic bytes", () => {
    const bytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1]);
    const res = validateUploadedImage(bytes.buffer, "image/jpeg");
    expect(res.ok).toBe(true);
  });

  it("rejects spoofed HTML/SVG masquerading as image/png", () => {
    const text = new TextEncoder().encode("<svg onload=alert(1)>");
    const res = validateUploadedImage(text.buffer, "image/png");
    expect(res.ok).toBe(false);
  });

  it("rejects oversized avatar uploads", () => {
    const big = new Uint8Array(MAX_AVATAR_BYTES + 10);
    big.set([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
    const res = validateUploadedImage(big.buffer, "image/jpeg", MAX_AVATAR_BYTES);
    expect(res.ok).toBe(false);
  });
});
