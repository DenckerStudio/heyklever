import { NextRequest, NextResponse } from "next/server";
import { isTeamContext, requireTeamContext } from "@/lib/connectors/team-context";
import {
  listTeamStorageObjectFiles,
  mergeConnectorAndStorageFiles,
} from "@/lib/connectors/team-inventory";
import { getTeamStorageContext } from "@/lib/storage/team-storage";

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

  const { data: docRows } = await ctx.supabase
    .from("documents")
    .select("metadata")
    .eq("metadata->>team_id", ctx.teamId)
    .limit(2000);
  const indexedCanonicalIds = new Set<string>();
  for (const row of docRows ?? []) {
    const meta = row.metadata as Record<string, unknown> | null;
    if (!meta) continue;
    for (const key of ["file_id", "object_path", "objectPath"] as const) {
      const value = meta[key];
      if (typeof value === "string" && value.length > 0) indexedCanonicalIds.add(value);
    }
  }

  const storageCtx = await getTeamStorageContext(ctx.teamId);
  const storageFiles = storageCtx ? await listTeamStorageObjectFiles(storageCtx) : [];
  const merged = mergeConnectorAndStorageFiles(
    ctx.teamId,
    data ?? [],
    storageFiles,
    indexedCanonicalIds
  );
  const files = status ? merged.filter((file) => file.ingest_status === status) : merged;

  const { data: runs } = await ctx.supabase
    .from("data_connector_runs")
    .select("*")
    .eq("team_id", ctx.teamId)
    .order("started_at", { ascending: false })
    .limit(8);

  return NextResponse.json({ files, runs: runs ?? [] });
}
