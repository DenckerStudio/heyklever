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
    const { scope = "public", path = "", newName } = await req.json();
    if (!path || !newName) {
      return NextResponse.json({ error: "path and newName are required" }, { status: 400 });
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

    const oldFullPath = resolveObjectKey(ctx, scope, path, session.user.id);
    const parent = path.split("/").slice(0, -1).join("/");
    const newRelative = parent ? `${parent}/${newName}` : newName;
    const newFullPath = resolveObjectKey(ctx, scope, newRelative, session.user.id);

    try {
      await moveObject(ctx, oldFullPath, newFullPath);
      return NextResponse.json({ success: true, path: newFullPath });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Rename failed";
      console.error("Error renaming in storage:", error);
      return NextResponse.json({ error: message }, { status: 500 });
    }
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}