import { NextRequest, NextResponse } from "next/server";
import { isTeamContext, requireTeamContext } from "@/lib/connectors/team-context";

export async function GET(req: NextRequest) {
  const ctx = await requireTeamContext(req);
  if (!isTeamContext(ctx)) return ctx;

  const status = req.nextUrl.searchParams.get("status");
  let query = ctx.supabase
    .from("data_connector_files")
    .select("*, data_connector_bindings(path_label, provider)")
    .eq("team_id", ctx.teamId)
    .is("deleted_at", null)
    .order("last_synced_at", { ascending: false, nullsFirst: false })
    .limit(200);

  if (status) query = query.eq("ingest_status", status);

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const { data: runs } = await ctx.supabase
    .from("data_connector_runs")
    .select("*")
    .eq("team_id", ctx.teamId)
    .order("started_at", { ascending: false })
    .limit(8);

  return NextResponse.json({ files: data ?? [], runs: runs ?? [] });
}
