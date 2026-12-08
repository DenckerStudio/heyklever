import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { cookies } from "next/headers";
import {
  getTeamStorageContext,
  resolveObjectKey,
  uploadEmptyFile,
} from "@/lib/storage/team-storage";

export async function POST(req: NextRequest) {
  try {
    const { scope = "public", path = "", folderName } = await req.json();
    if (!folderName || typeof folderName !== "string") {
      return NextResponse.json({ error: "folderName is required" }, { status: 400 });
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
      return NextResponse.json({ error: "Team folder not found" }, { status: 404 });
    }

    const folderRelative = [path, folderName].filter(Boolean).join("/");
    const folderKey = resolveObjectKey(ctx, scope, folderRelative, session.user.id);
    const keepPath = `${folderKey}/.keep`;

    try {
      await uploadEmptyFile(ctx, keepPath);
      return NextResponse.json({ success: true, folderPath: folderRelative });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown error";
      console.error("Error creating folder in storage:", error);
      return NextResponse.json({ error: message }, { status: 500 });
    }
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}