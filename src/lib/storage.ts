import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { ASSET_BUCKET, detectFileType, MAX_UPLOAD_BYTES } from "@/lib/domain/uploads";

/**
 * Read the first bytes of an uploaded object and its real size without
 * downloading the whole file (HTTP Range request on a short-lived signed URL).
 */
export async function inspectStoredObject(path: string): Promise<{ mime: ReturnType<typeof detectFileType>; size: number } | null> {
  const admin = createAdminClient();
  const { data, error } = await admin.storage.from(ASSET_BUCKET).createSignedUrl(path, 60);
  if (error || !data) return null;
  const res = await fetch(data.signedUrl, { headers: { Range: "bytes=0-31" }, cache: "no-store" });
  if (!res.ok) return null;
  const bytes = new Uint8Array(await res.arrayBuffer()).slice(0, 32);
  const range = res.headers.get("content-range"); // "bytes 0-31/12345"
  const total = range ? Number(range.split("/")[1]) : Number(res.headers.get("content-length"));
  if (!Number.isFinite(total) || total <= 0 || total > MAX_UPLOAD_BYTES) return { mime: null, size: total || 0 };
  return { mime: detectFileType(bytes), size: total };
}

export async function removeStoredObjects(paths: string[]): Promise<{ removed: number; error?: string }> {
  if (paths.length === 0) return { removed: 0 };
  const admin = createAdminClient();
  const { data, error } = await admin.storage.from(ASSET_BUCKET).remove(paths);
  return { removed: data?.length ?? 0, error: error?.message };
}
