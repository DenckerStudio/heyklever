import { NextRequest, NextResponse } from "next/server";
import { isTeamContext, requireTeamContext } from "@/lib/connectors/team-context";
import type { ClientKnowledgeSettings } from "@/lib/knowledge/client-access";

export const dynamic = "force-dynamic";

function sanitizeKnowledge(settings: Partial<ClientKnowledgeSettings>) {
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

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const ctx = await requireTeamContext(req, { admin: true });
  if (!isTeamContext(ctx)) return ctx;
  const { id } = await context.params;
  const body = await req.json();
  const update: { name?: string; settings?: ClientKnowledgeSettings; updated_at: string } = {
    updated_at: new Date().toISOString(),
  };
  if (body.name !== undefined) {
    const name = String(body.name).trim();
    if (!name || name.length > 80) {
      return NextResponse.json({ error: "Group name is required" }, { status: 400 });
    }
    update.name = name;
  }
  if (body.settings && typeof body.settings === "object") {
    const { data: existing } = await ctx.supabase
      .from("client_desk_groups")
      .select("settings")
      .eq("id", id)
      .eq("team_id", ctx.teamId)
      .maybeSingle();
    const current = (existing?.settings ?? {}) as ClientKnowledgeSettings;
    update.settings = { ...current, ...sanitizeKnowledge(body.settings) };
  }

  const { data, error } = await ctx.supabase
    .from("client_desk_groups")
    .update(update)
    .eq("id", id)
    .eq("team_id", ctx.teamId)
    .select("id, name, settings, created_at")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ group: data });
}

export async function DELETE(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const ctx = await requireTeamContext(req, { admin: true });
  if (!isTeamContext(ctx)) return ctx;
  const { id } = await context.params;
  const { error } = await ctx.supabase.from("client_desk_groups").delete().eq("id", id).eq("team_id", ctx.teamId);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ success: true });
}
