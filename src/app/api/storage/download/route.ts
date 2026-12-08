import { NextRequest } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { cookies } from "next/headers";
import {
  downloadObject,
  findObjectByFileName,
  getTeamStorageContext,
  resolveObjectKey,
} from "@/lib/storage/team-storage";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const scope = searchParams.get("scope") || "public";
  const path = searchParams.get("path") || "";

  const supabaseServer = await createSupabaseServerClient();
  const { data: session } = await supabaseServer.auth.getUser();
  if (!session.user) {
    return new Response("Unauthorized", { status: 401 });
  }

  const cookieStore = await cookies();
  const teamId = cookieStore.get("team_id")?.value || "";

  if (!teamId) {
    return new Response("No team context", { status: 400 });
  }

  const ctx = await getTeamStorageContext(teamId);
  if (!ctx) {
    return new Response("Not found", { status: 404 });
  }

  if (!path) {
    return new Response("path is required", { status: 400 });
  }

  let objectKey = resolveObjectKey(ctx, scope, path, session.user.id);
  const fileName = path.split("/").pop() || "file";
  const ext = fileName.split(".").pop()?.toLowerCase() || "";
  let contentType = "application/octet-stream";
  const disposition = "inline";

  if (ext === "pdf") contentType = "application/pdf";
  else if (ext === "png") contentType = "image/png";
  else if (ext === "jpg" || ext === "jpeg") contentType = "image/jpeg";
  else if (ext === "gif") contentType = "image/gif";
  else if (ext === "txt") contentType = "text/plain";
  else if (ext === "html") contentType = "text/html";

  let { data: blob, error } = await downloadObject(ctx, objectKey);

  if ((error || !blob) && !path.includes("/")) {
    const found = await findObjectByFileName(ctx, path);
    if (found) {
      objectKey = found;
      const retry = await downloadObject(ctx, objectKey);
      blob = retry.data;
      error = retry.error;
    }
  }

  if (error || !blob) {
    return new Response(error?.message || "Download failed", { status: 404 });
  }

  return new Response(blob, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Content-Disposition": `${disposition}; filename="${encodeURIComponent(fileName)}"`,
      "Cache-Control": "public, max-age=3600",
    },
  });
}