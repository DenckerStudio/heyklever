import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { cookies } from "next/headers";
import {
  getTeamStorageContext,
  listImmediateChildren,
  resolveListPrefix,
} from "@/lib/storage/team-storage";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const scope = searchParams.get("scope") || "public";
    const path = searchParams.get("path") || "";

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
      return NextResponse.json({ files: [] });
    }

    const { storagePrefix, displayPrefix } = resolveListPrefix(
      ctx,
      scope,
      path,
      session.user.id
    );

    const listed = await listImmediateChildren(ctx, storagePrefix);

    return NextResponse.json({
      prefix: displayPrefix ? `${displayPrefix}/` : "",
      files: listed,
    });
  } catch (error) {
    console.error("List API error:", error);
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}