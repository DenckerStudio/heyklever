import { createHash } from "crypto";
import type { TeamStorageContext } from "@/lib/storage/team-storage";

export interface TeamStorageInventoryItem {
  objectPath: string;
  fileName: string;
  updatedAt: string | null;
}

function stableId(objectPath: string): string {
  const hex = createHash("sha256").update(objectPath).digest("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

export function inventoryRowId(objectPath: string): string {
  return stableId(objectPath);
}

/** All file objects under the team storage root (recursive). */
export async function listTeamStorageObjectFiles(
  ctx: TeamStorageContext,
  prefix = ctx.basePath
): Promise<TeamStorageInventoryItem[]> {
  const out: TeamStorageInventoryItem[] = [];
  const root = prefix.replace(/\/$/, "") || ctx.basePath;

  async function walk(dir: string): Promise<void> {
    const { data, error } = await ctx.admin.storage.from(ctx.bucket).list(dir, { limit: 500 });
    if (error || !data) return;
    for (const item of data) {
      if (item.name === ".keep" || item.name === ".emptyFolderPlaceholder") continue;
      const objectPath = `${dir}/${item.name}`.replace(/\/+/g, "/");
      if (item.id === null) {
        await walk(objectPath);
        continue;
      }
      out.push({
        objectPath,
        fileName: item.name,
        updatedAt: item.updated_at ?? null,
      });
    }
  }

  await walk(root);
  return out.sort((a, b) => a.fileName.localeCompare(b.fileName, "no"));
}

export interface MergedKnowledgeFile {
  id: string;
  team_id: string;
  file_name: string;
  canonical_file_id: string;
  ingest_status: string;
  last_synced_at: string | null;
  last_error: string | null;
  data_connector_bindings: { path_label: string; provider: string } | null;
  source: "connector" | "storage";
}

type ConnectorFileRow = {
  id: string;
  team_id: string;
  file_name: string;
  canonical_file_id: string;
  ingest_status: string;
  last_synced_at: string | null;
  last_error: string | null;
  data_connector_bindings?: { path_label: string; provider: string } | null;
};

export function mergeConnectorAndStorageFiles(
  teamId: string,
  connectorFiles: ConnectorFileRow[],
  storageFiles: TeamStorageInventoryItem[],
  indexedCanonicalIds: ReadonlySet<string> = new Set()
): MergedKnowledgeFile[] {
  const byPath = new Map<string, MergedKnowledgeFile>();

  for (const row of connectorFiles) {
    const path = row.canonical_file_id;
    if (!path) continue;
    byPath.set(path, {
      id: row.id,
      team_id: row.team_id,
      file_name: row.file_name,
      canonical_file_id: path,
      ingest_status: row.ingest_status,
      last_synced_at: row.last_synced_at,
      last_error: row.last_error,
      data_connector_bindings: row.data_connector_bindings ?? null,
      source: "connector",
    });
  }

  for (const item of storageFiles) {
    if (byPath.has(item.objectPath)) continue;
    byPath.set(item.objectPath, {
      id: inventoryRowId(item.objectPath),
      team_id: teamId,
      file_name: item.fileName,
      canonical_file_id: item.objectPath,
      ingest_status: indexedCanonicalIds.has(item.objectPath) ? "indexed" : "pending",
      last_synced_at: item.updatedAt,
      last_error: null,
      data_connector_bindings: null,
      source: "storage",
    });
  }

  return [...byPath.values()].sort((a, b) => {
    const aTime = a.last_synced_at ? Date.parse(a.last_synced_at) : 0;
    const bTime = b.last_synced_at ? Date.parse(b.last_synced_at) : 0;
    return bTime - aTime || a.file_name.localeCompare(b.file_name, "no");
  });
}