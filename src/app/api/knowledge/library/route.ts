import { NextRequest, NextResponse } from "next/server";
import { isTeamContext, requireTeamContext } from "@/lib/connectors/team-context";
import { mergeLibraryEntries, type LibraryRow } from "@/lib/knowledge/build-library";
import {
  normalizeLibraryKey,
  relativePathFromObjectPath,
  type IndexedLookup,
  type LibraryIndexInfo,
} from "@/lib/knowledge/library-status";
import { getTeamStorageContext, listAllObjectKeysUnderPrefix } from "@/lib/storage/team-storage";

export const dynamic = "force-dynamic";

function storageRelativePath(basePath: string, objectKey: string): string | null {
  const normalizedBase = basePath.replace(/\/$/, "");
  if (!objectKey.startsWith(`${normalizedBase}/`)) return null;
  const rel = objectKey.slice(normalizedBase.length + 1);
  if (!rel || rel.endsWith(".keep") || rel.includes("/.keep")) return null;
  return rel;
}

function setLookup(map: Map<string, LibraryIndexInfo>, key: string, info: LibraryIndexInfo) {
  const normalized = normalizeLibraryKey(key);
  const existing = map.get(normalized);
  if (!existing || (info.lastIndexed && info.lastIndexed > existing.lastIndexed)) {
    map.set(normalized, info);
  }
}

export async function GET(req: NextRequest) {
  const ctx = await requireTeamContext(req);
  if (!isTeamContext(ctx)) return ctx;

  const { data: connectorRows, error: connectorError } = await ctx.supabase
    .from("data_connector_files")
    .select("*, canonical_file_id, data_connector_bindings(path_label, provider)")
    .eq("team_id", ctx.teamId)
    .is("deleted_at", null)
    .order("last_synced_at", { ascending: false, nullsFirst: false })
    .limit(500);

  if (connectorError) {
    return NextResponse.json({ error: connectorError.message }, { status: 500 });
  }

  const { data: docRows, error: docError } = await ctx.supabase
    .from("documents")
    .select("metadata, created_at")
    .eq("metadata->>team_id", ctx.teamId)
    .limit(2000);

  if (docError) {
    console.error("knowledge library documents", { teamId: ctx.teamId, message: docError.message });
  }

  const lookup: IndexedLookup = {
    byName: new Map(),
    byRelativePath: new Map(),
    byObjectPath: new Map(),
  };

  for (const row of docRows ?? []) {
    const meta = (row.metadata as Record<string, unknown> | null) ?? {};
    const fileName = typeof meta.file_name === "string" ? meta.file_name : "";
    const objectPath = typeof meta.object_path === "string" ? meta.object_path : "";
    const updated =
      (typeof meta.updated_at === "string" ? meta.updated_at : null) ??
      (typeof row.created_at === "string" ? row.created_at : null) ??
      "";
    const info: LibraryIndexInfo = { lastIndexed: updated, objectPath: objectPath || undefined };
    if (fileName) setLookup(lookup.byName, fileName, info);
    if (objectPath) {
      setLookup(lookup.byObjectPath, objectPath, info);
      setLookup(lookup.byRelativePath, relativePathFromObjectPath(objectPath, ctx.teamId), info);
    }
  }

  const storageRelativePaths: string[] = [];
  const storage = await getTeamStorageContext(ctx.teamId);
  if (storage) {
    try {
      const keys = await listAllObjectKeysUnderPrefix(storage, `${storage.basePath}/`);
      for (const key of keys) {
        const rel = storageRelativePath(storage.basePath, key);
        if (rel) storageRelativePaths.push(rel);
      }
    } catch (err) {
      console.error("knowledge library storage list", {
        teamId: ctx.teamId,
        message: err instanceof Error ? err.message : String(err),
      });
    }
  }

  const connectorFiles = ((connectorRows ?? []) as Array<LibraryRow & { canonical_file_id?: string }>).map(
    (file) => ({
      ...file,
      object_path: file.object_path ?? file.canonical_file_id ?? null,
    })
  );
  const files = mergeLibraryEntries(connectorFiles, lookup, storageRelativePaths);

  const { data: runs } = await ctx.supabase
    .from("data_connector_runs")
    .select("*")
    .eq("team_id", ctx.teamId)
    .order("started_at", { ascending: false })
    .limit(8);

  return NextResponse.json({ files, runs: runs ?? [] });
}