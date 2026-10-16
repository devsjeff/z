import { describe, expect, it } from "vitest";
import {
  ASSET_PATH_PATTERN,
  buildAssetPath,
  detectFileType,
  projectIdFromAssetPath,
  sanitizeFileName,
  validateUploadMeta,
} from "@/lib/domain/uploads";

const bytes = (...b: number[]) => new Uint8Array(b);
const ascii = (s: string) => new TextEncoder().encode(s);

describe("upload validation", () => {
  it("accepts allowed types within the size limit", () => {
    expect(validateUploadMeta({ name: "logo.png", size: 2048, type: "image/png" })).toBeNull();
    expect(validateUploadMeta({ name: "brief.pdf", size: 5_000_000, type: "application/pdf" })).toBeNull();
  });

  it("rejects executables, SVG, HTML, empty and oversized files", () => {
    expect(validateUploadMeta({ name: "setup.exe", size: 100, type: "application/x-msdownload" })).toMatch(/not an allowed/);
    expect(validateUploadMeta({ name: "logo.svg", size: 100, type: "image/svg+xml" })).toMatch(/not an allowed/);
    expect(validateUploadMeta({ name: "page.html", size: 100, type: "text/html" })).toMatch(/not an allowed/);
    expect(validateUploadMeta({ name: "empty.png", size: 0, type: "image/png" })).toMatch(/empty/);
    expect(validateUploadMeta({ name: "huge.jpg", size: 11 * 1024 * 1024, type: "image/jpeg" })).toMatch(/10 MB/);
  });

  it("detects real file types from magic bytes", () => {
    expect(detectFileType(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0))).toBe("image/png");
    expect(detectFileType(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe("image/jpeg");
    expect(detectFileType(ascii("GIF89a....."))).toBe("image/gif");
    expect(detectFileType(ascii("RIFF\0\0\0\0WEBPVP8 "))).toBe("image/webp");
    expect(detectFileType(ascii("%PDF-1.7"))).toBe("application/pdf");
  });

  it("does not trust extensions: a renamed executable or HTML file is unrecognised", () => {
    expect(detectFileType(ascii("MZ\x90\0\x03"))).toBeNull(); // Windows .exe renamed to .png
    expect(detectFileType(ascii("<html><script>"))).toBeNull();
    expect(detectFileType(ascii("<svg onload=alert(1)>"))).toBeNull();
    expect(detectFileType(bytes(0x89, 0x50))).toBeNull(); // truncated
  });

  it("builds storage paths from ids, never from the user's file name", () => {
    const project = "11111111-2222-3333-4444-555555555555";
    const object = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";
    const path = buildAssetPath(project, object, "image/jpeg");
    expect(path).toBe(`projects/${project}/${object}.jpg`);
    expect(ASSET_PATH_PATTERN.test(path)).toBe(true);
    expect(projectIdFromAssetPath(path)).toBe(project);
    expect(projectIdFromAssetPath(`projects/${project}/../../secrets.png`)).toBeNull();
    expect(projectIdFromAssetPath(`projects/${project}/${object}.exe`)).toBeNull();
  });

  it("sanitises display names", () => {
    expect(sanitizeFileName("../../etc/passwd")).toBe(".._.._etc_passwd");
    expect(sanitizeFileName("a\u0000b.png")).toBe("a_b.png");
    expect(sanitizeFileName("")).toBe("file");
  });
});
