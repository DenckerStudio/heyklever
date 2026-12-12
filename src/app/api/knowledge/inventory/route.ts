import { NextRequest, NextResponse } from "next/server";
import { isTeamContext, requireTeamContext } from "@/lib/connectors/team-context";
import { getTeamStorageContext, listImmediateChildren } from "@/lib/storage/team-storage";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const ctx = await requireTeamContext(req);
  if (!isTeamContext(ctx)) return ctx;

  const { data: bindings, error: bindingError } = await ctx.supabase
    .from("data_connector_bindings")
    .select("id, path_label, provider, enabled, visibility_scope")
    .eq("team_id", ctx.teamId);

  const { data: files, error: fileError } = await ctx.supabase
    .from("data_connector_files")
    .select("binding_id, ingest_status")
    .eq("team_id", ctx.teamId)
    .is("deleted_at", null)
    .limit(1000);

  const bindingFileCounts: Record<string, number> = {};
  const librarySummary = { total: 0, indexed: 0, pending: 0, error: 0 };
  for (const file of files ?? []) {
    const bindingId = String(file.binding_id);
    bindingFileCounts[bindingId] = (bindingFileCounts[bindingId] ?? 0) + 1;
    librarySummary.total += 1;
    if (file.ingest_status === "indexed" || file.ingest_status === "updated" || file.ingest_status === "skipped") {
      librarySummary.indexed += 1;
    } else if (file.ingest_status === "error") {
      librarySummary.error += 1;
    } else {
      librarySummary.pending += 1;
    }
  }

  const storageFolders: { name: string; path: string }[] = [];
  const storageFiles: { name: string; path: string; visibilityScope: string }[] = [];
  const storage = await getTeamStorageContext(ctx.teamId);
  if (storage) {
    const listed = await listImmediateChildren(storage, `${storage.basePath}/`);
    const visibility = new Map<string, string>();
    const { data: docs, error: docsError } = await storage.admin
      .from("documents")
      .select("metadata")
      .eq("metadata->>team_id", ctx.teamId)
      .limit(500);
    if (docsError) {
      console.error("knowledge inventory documents", { teamId: ctx.teamId, message: docsError.message });
    }
    for (const doc of docs ?? []) {
      const meta = doc.metadata as Record<string, unknown> | null;
      const name = typeof meta?.file_name === "string" ? meta.file_name : "";
      const scope = typeof meta?.visibility_scope === "string" ? meta.visibility_scope : "";
      if (name && scope) visibility.set(name, scope);
    }
    for (const item of listed) {
      if (item.name === ".keep" || item.name.startsWith(".")) continue;
      if (item.type === "folder") {
        storageFolders.push({ name: item.name, path: item.name });
      } else {
        storageFiles.push({
          name: item.name,
          path: item.name,
          visibilityScope: visibility.get(item.name) || "internal",
        });
      }
    }
  }

  return NextResponse.json({
    bindings: bindings ?? [],
    bindingFileCounts,
    librarySummary,
    storageFolders,
    storageFiles,
    errors: [bindingError?.message, fileError?.message].filter(Boolean),
  });
}
