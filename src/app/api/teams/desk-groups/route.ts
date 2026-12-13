import { NextRequest, NextResponse } from "next/server";
import { isTeamContext, requireTeamContext } from "@/lib/connectors/team-context";
import type { ClientKnowledgeSettings } from "@/lib/knowledge/client-access";

export const dynamic = "force-dynamic";

function sanitizeKnowledge(settings: Partial<ClientKnowledgeSettings> | undefined) {
  if (!settings || typeof settings !== "object") return {};
  const next: ClientKnowledgeSettings = {};
  if (settings.fileAccessMode === "all_public" || settings.fileAccessMode === "selected_files" || settings.fileAccessMode === "selected_sources") {
    next.fileAccessMode = settings.fileAccessMode;
  }
  if (Array.isArray(settings.allowedFileIds) && settings.allowedFileIds.every((id) => typeof id === "string")) {
    next.allowedFileIds = settings.allowedFileIds;
  }
  if (Array.isArray(settings.allowedBindingIds) && settings.allowedBindingIds.every((id) => typeof id === "string")) {
    next.allowedBindingIds = settings.allowedBindingIds;
  }
  return next;
}

export async function GET(req: NextRequest) {
  const ctx = await requireTeamContext(req);
  if (!isTeamContext(ctx)) return ctx;

  const { data, error } = await ctx.supabase
    .from("client_desk_groups")
    .select("id, name, settings, created_at")
    .eq("team_id", ctx.teamId)
    .order("name");

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ groups: data ?? [] });
}

export async function POST(req: NextRequest) {
  const ctx = await requireTeamContext(req, { admin: true });
  if (!isTeamContext(ctx)) return ctx;

  const body = await req.json();
  const name = String(body.name ?? "").trim();
  if (!name || name.length > 80) {
    return NextResponse.json({ error: "Group name is required" }, { status: 400 });
  }

  const { data, error } = await ctx.supabase
    .from("client_desk_groups")
    .insert({
      team_id: ctx.teamId,
      name,
      settings: sanitizeKnowledge(body.settings),
    })
    .select("id, name, settings, created_at")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ group: data });
}
