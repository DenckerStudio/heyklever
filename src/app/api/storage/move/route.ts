import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { cookies } from "next/headers";
import {
  getTeamStorageContext,
  moveObject,
  resolveObjectKey,
} from "@/lib/storage/team-storage";

export async function POST(req: NextRequest) {
  try {
    const { scope = "public", path = "", targetPath = "" } = await req.json();
    if (!path || !targetPath) {
      return NextResponse.json({ error: "path and targetPath are required" }, { status: 400 });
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

    const sourceFull = resolveObjectKey(ctx, scope, path, session.user.id);
    const targetFull = resolveObjectKey(ctx, scope, targetPath, session.user.id);

    try {
      await moveObject(ctx, sourceFull, targetFull);
      return NextResponse.json({ success: true, path: targetFull });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Move failed";
      console.error("Error moving in storage:", error);
      return NextResponse.json({ error: message }, { status: 500 });
    }
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}