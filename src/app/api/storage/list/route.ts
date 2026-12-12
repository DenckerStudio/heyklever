import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { cookies } from "next/headers";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  getTeamStorageContext,
  listImmediateChildren,
  resolveListPrefix,
  type ListedStorageFile,
} from "@/lib/storage/team-storage";

type ListedWithVisibility = ListedStorageFile & { visibilityScope: string };

function matchesVisibility(scope: string, filter: string): boolean {
  if (!filter || filter === "all") return true;
  if (filter === "private" || filter === "internal") return scope === "internal" || scope === "private";
  return scope === filter;
}

async function attachVisibility(
  admin: SupabaseClient,
  teamId: string,
  listed: ListedStorageFile[]
): Promise<ListedWithVisibility[]> {
  const names = listed.filter((item) => item.type === "file").map((item) => item.name);
  const byName = new Map<string, string>();
  if (names.length > 0) {
    const { data, error } = await admin
      .from("documents")
      .select("metadata")
      .eq("metadata->>team_id", teamId)
      .limit(500);
    if (error) {
      console.error("storage list visibility lookup", { teamId, message: error.message });
    }
    for (const doc of data ?? []) {
      const meta = doc.metadata as Record<string, unknown> | null;
      const name = typeof meta?.file_name === "string" ? meta.file_name : "";
      const scope = typeof meta?.visibility_scope === "string" ? meta.visibility_scope : "";
      if (name && scope) byName.set(name, scope);
    }
  }
  return listed.map((item) => ({
    ...item,
    visibilityScope: item.type === "folder" ? "all" : byName.get(item.name) || "internal",
  }));
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const scope = searchParams.get("scope") || "public";
    const path = searchParams.get("path") || "";
    const visibility = searchParams.get("visibility") || "all";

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
    const withVisibility = await attachVisibility(ctx.admin, teamId, listed);
    const files = withVisibility.filter((item) => item.type === "folder" || matchesVisibility(item.visibilityScope, visibility));

    return NextResponse.json({
      prefix: displayPrefix ? `${displayPrefix}/` : "",
      files,
    });
  } catch (error) {
    console.error("List API error:", error);
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}