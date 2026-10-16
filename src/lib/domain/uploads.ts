/**
 * Upload rules. Files go straight from the browser to a private Supabase
 * bucket using a short-lived signed upload URL; the server then reads the
 * first bytes of the stored object and checks the real file signature before
 * the asset is registered. Extensions and browser-reported types are never
 * trusted on their own.
 */
export const ASSET_BUCKET = "project-assets";
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB (bucket limit matches)
export const MAX_ASSETS_PER_PROJECT = 20;

export const ALLOWED_UPLOAD_TYPES = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
  "application/pdf": "pdf",
} as const;

export type AllowedMimeType = keyof typeof ALLOWED_UPLOAD_TYPES;

export const ASSET_KINDS = ["logo", "reference_image", "brand_photo", "other"] as const;
export type AssetKind = (typeof ASSET_KINDS)[number];
export const ASSET_KIND_LABELS: Record<AssetKind, string> = {
  logo: "Logo",
  reference_image: "Reference image",
  brand_photo: "Brand photo",
  other: "Other reference file",
};

export function isAllowedMimeType(value: string): value is AllowedMimeType {
  return Object.hasOwn(ALLOWED_UPLOAD_TYPES, value);
}

export interface UploadMeta {
  name: string;
  size: number;
  type: string;
}

/** Pre-upload checks on what the browser reports. Returns an error message or null. */
export function validateUploadMeta(meta: UploadMeta): string | null {
  if (!meta.name || meta.name.length > 200) return "File name is missing or too long.";
  if (!Number.isInteger(meta.size) || meta.size <= 0) return `"${meta.name}" is empty.`;
  if (meta.size > MAX_UPLOAD_BYTES) return `"${meta.name}" is larger than 10 MB.`;
  if (!isAllowedMimeType(meta.type)) {
    return `"${meta.name}" is not an allowed file type. Use PNG, JPG, WebP, GIF or PDF.`;
  }
  return null;
}

/** Detect the real file type from its leading bytes ("magic numbers"). */
export function detectFileType(bytes: Uint8Array): AllowedMimeType | null {
  const startsWith = (sig: number[], offset = 0) =>
    bytes.length >= offset + sig.length && sig.every((b, i) => bytes[offset + i] === b);
  if (startsWith([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (startsWith([0xff, 0xd8, 0xff])) return "image/jpeg";
  if (startsWith([0x47, 0x49, 0x46, 0x38, 0x37, 0x61]) || startsWith([0x47, 0x49, 0x46, 0x38, 0x39, 0x61])) {
    return "image/gif";
  }
  if (startsWith([0x52, 0x49, 0x46, 0x46]) && startsWith([0x57, 0x45, 0x42, 0x50], 8)) return "image/webp";
  if (startsWith([0x25, 0x50, 0x44, 0x46, 0x2d])) return "application/pdf";
  return null;
}

/** Storage path: projects/<projectId>/<random uuid>.<ext>. Never uses the user's file name. */
export function buildAssetPath(projectId: string, objectId: string, mime: AllowedMimeType): string {
  return `projects/${projectId}/${objectId}.${ALLOWED_UPLOAD_TYPES[mime]}`;
}

export const ASSET_PATH_PATTERN =
  /^projects\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg|webp|gif|pdf)$/;

export function projectIdFromAssetPath(path: string): string | null {
  return ASSET_PATH_PATTERN.test(path) ? path.split("/")[1] : null;
}

/** Strip path separators and control characters from a display file name. */
export function sanitizeFileName(name: string): string {
  const cleaned = name.replace(/[\u0000-\u001f\u007f/\\]/g, "_").trim();
  return cleaned.slice(0, 200) || "file";
}
