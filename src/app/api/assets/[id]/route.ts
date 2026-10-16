import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getActionUser } from "@/lib/auth/session";
import { ASSET_BUCKET } from "@/lib/domain/uploads";

/**
 * Opens a private project file. Both the asset row and the storage object are
 * read with the signed-in user's client, so RLS (not this code) decides
 * access. The response is a redirect to a 60-second signed URL.
 */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/assets/[id]">) {
  const { id } = await ctx.params;
  const user = await getActionUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  if (!z.uuid().safeParse(id).success) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const supabase = await createClient();
  const { data: asset } = await supabase
    .from("project_assets")
    .select("storage_path, original_name")
    .eq("id", id)
    .maybeSingle();
  if (!asset) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const download = request.nextUrl.searchParams.get("download") === "1";
  const { data, error } = await supabase.storage
    .from(ASSET_BUCKET)
    .createSignedUrl(asset.storage_path, 60, download ? { download: asset.original_name } : undefined);
  if (error || !data) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const response = NextResponse.redirect(data.signedUrl, 302);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
