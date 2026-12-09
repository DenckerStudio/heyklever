import { NextRequest, NextResponse } from "next/server";
import { isTeamContext, requireTeamContext } from "@/lib/connectors/team-context";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { syncBinding } from "@/lib/connectors/sync";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const ctx = await requireTeamContext(req);
  if (!isTeamContext(ctx)) return ctx;
  const { id } = await params;
  const body = (await req.json()) as {
    enabled?: boolean;
    visibilityScope?: "internal" | "public" | "restricted";
    pathLabel?: string;
    syncNow?: boolean;
  };

  const updates: Record<string, unknown> = {};
  if (typeof body.enabled === "boolean") updates.enabled = body.enabled;
  if (body.visibilityScope) updates.visibility_scope = body.visibilityScope;
  if (body.pathLabel) updates.path_label = body.pathLabel;

  const { data, error } = await createSupabaseAdminClient()
    .from("data_connector_bindings")
    .update(updates)
    .eq("id", id)
    .eq("team_id", ctx.teamId)
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  let sync = null;
  if (body.syncNow) {
    sync = await syncBinding(createSupabaseAdminClient(), id);
  }

  return NextResponse.json({ binding: data, sync });
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const ctx = await requireTeamContext(req);
  if (!isTeamContext(ctx)) return ctx;
  const { id } = await params;

  const { error } = await createSupabaseAdminClient()
    .from("data_connector_bindings")
    .delete()
    .eq("id", id)
    .eq("team_id", ctx.teamId);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
