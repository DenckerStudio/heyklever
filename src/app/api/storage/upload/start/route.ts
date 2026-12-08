import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { cookies } from "next/headers";
import {
  createSignedUpload,
  getTeamStorageContext,
  resolveObjectKey,
} from "@/lib/storage/team-storage";

export async function POST(req: NextRequest) {
  try {
    const { fileName, fileSize, contentType, scope = "public", path = "" } = await req.json();

    if (!fileName || !fileSize || !contentType) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    const supabaseServer = await createSupabaseServerClient();
    const { data: session } = await supabaseServer.auth.getUser();
    if (!session.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const cookieStore = await cookies();
    const teamId = cookieStore.get("team_id")?.value || "";
    if (!teamId) {
      return NextResponse.json({ error: "No team context" }, { status: 400 });
    }

    const ctx = await getTeamStorageContext(teamId);
    if (!ctx) {
      return NextResponse.json(
        {
          error: "Team folder not found. Please create a team folder first.",
          teamId,
          details: "No supabase_storage folder exists for this team",
        },
        { status: 404 }
      );
    }

    const relativeFile = path ? `${path}/${fileName}`.replace(/^\/+/, "") : fileName;
    const objectKey = resolveObjectKey(ctx, scope, relativeFile, session.user.id);

    try {
      const signed = await createSignedUpload(ctx, objectKey, 900);

      return NextResponse.json({
        uploadUrl: signed.signedUrl,
        path: objectKey,
        bucketId: ctx.bucket,
        token: signed.token,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      console.error("Error generating signed upload URL:", err);
      return NextResponse.json(
        {
          error: "Failed to generate upload URL",
          details: message,
        },
        { status: 500 }
      );
    }
  } catch (error) {
    console.error("Upload API error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}