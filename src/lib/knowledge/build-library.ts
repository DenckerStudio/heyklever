import type { ConnectorProvider } from "@/lib/connectors/types";

export type LibraryBinding = { path_label: string; provider: ConnectorProvider };

export type LibraryRow = {
  id: string;
  file_name: string;
  ingest_status: string;
  last_synced_at: string | null;
  last_error: string | null;
  data_connector_bindings?: LibraryBinding | null;
};

function normalizeFileKey(name: string): string {
  return name.trim().toLowerCase();
}

function compareSyncedAt(a: LibraryRow, b: LibraryRow): number {
  const at = a.last_synced_at ? Date.parse(a.last_synced_at) : 0;
  const bt = b.last_synced_at ? Date.parse(b.last_synced_at) : 0;
  return bt - at;
}

/**
 * Merge connector-synced files with team storage objects and indexed document metadata.
 * Connector rows win when the same file name appears in multiple sources.
 */
export function mergeLibraryEntries(
  connectorFiles: LibraryRow[],
  indexedByDisplayName: Map<string, { lastIndexed: string }>,
  storageRelativePaths: string[]
): LibraryRow[] {
  const byKey = new Map<string, LibraryRow>();

  for (const file of connectorFiles) {
    byKey.set(normalizeFileKey(file.file_name), file);
  }

  for (const relativePath of storageRelativePaths) {
    const displayName = relativePath;
    const baseName = relativePath.split("/").pop() || relativePath;
    const key = normalizeFileKey(baseName);
    if (byKey.has(key)) continue;

    const indexed =
      indexedByDisplayName.get(displayName) ?? indexedByDisplayName.get(baseName);
    byKey.set(key, {
      id: `storage:${relativePath}`,
      file_name: displayName,
      ingest_status: indexed ? "indexed" : "pending",
      last_synced_at: indexed?.lastIndexed ?? null,
      last_error: null,
      data_connector_bindings: null,
    });
  }

  for (const [displayName, info] of indexedByDisplayName) {
    const baseName = displayName.split("/").pop() || displayName;
    const keys = [normalizeFileKey(displayName), normalizeFileKey(baseName)];
    if (keys.some((k) => byKey.has(k))) continue;
    byKey.set(keys[0], {
      id: `doc:${displayName}`,
      file_name: displayName,
      ingest_status: "indexed",
      last_synced_at: info.lastIndexed,
      last_error: null,
      data_connector_bindings: null,
    });
  }

  return Array.from(byKey.values()).sort(compareSyncedAt);
}