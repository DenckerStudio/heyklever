import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { cookies } from "next/headers";
import {
  getTeamStorageContext,
  removeFolder,
  removeObject,
  resolveObjectKey,
} from "@/lib/storage/team-storage";

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const scope = searchParams.get("scope") || "public";
    const path = searchParams.get("path") || "";
    const isFolder = searchParams.get("isFolder") === "true";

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
      return NextResponse.json({ error: "Team folder not found" }, { status: 404 });
    }

    if (!path) {
      return NextResponse.json({ error: "path is required" }, { status: 400 });
    }

    const objectKey = resolveObjectKey(ctx, scope, path, session.user.id);

    if (isFolder) {
      await removeFolder(ctx, objectKey);
    } else {
      await removeObject(ctx, objectKey);
    }

    const { error: docDeleteError } = await supabaseServer
      .from("documents")
      .delete()
      .eq("team_id", teamId)
      .contains("metadata", { context: scope })
      .eq("object_path", objectKey);

    if (docDeleteError) {
      console.error("Error deleting document records:", docDeleteError);
    }

    return NextResponse.json({
      success: true,
      message: `Successfully deleted ${isFolder ? "folder" : "file"}: ${path}`,
    });
  } catch (error) {
    console.error("Delete API error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}