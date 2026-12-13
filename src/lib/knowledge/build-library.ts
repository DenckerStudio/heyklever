import type { ConnectorProvider } from "@/lib/connectors/types";
import {
  findIndexedMatch,
  normalizeLibraryKey,
  type IndexedLookup,
  type LibraryIndexInfo,
} from "@/lib/knowledge/library-status";

export type LibraryBinding = { path_label: string; provider: ConnectorProvider };

export type LibraryRow = {
  id: string;
  file_name: string;
  ingest_status: string;
  last_synced_at: string | null;
  last_error: string | null;
  object_path?: string | null;
  data_connector_bindings?: LibraryBinding | null;
};

function compareSyncedAt(a: LibraryRow, b: LibraryRow): number {
  const at = a.last_synced_at ? Date.parse(a.last_synced_at) : 0;
  const bt = b.last_synced_at ? Date.parse(b.last_synced_at) : 0;
  return bt - at;
}

function emptyLookup(): IndexedLookup {
  return {
    byName: new Map(),
    byRelativePath: new Map(),
    byObjectPath: new Map(),
  };
}

function lookupFromLegacyMap(indexedByDisplayName: Map<string, LibraryIndexInfo>): IndexedLookup {
  const lookup = emptyLookup();
  for (const [name, info] of indexedByDisplayName) {
    lookup.byName.set(normalizeLibraryKey(name), info);
    lookup.byRelativePath.set(normalizeLibraryKey(name), info);
  }
  return lookup;
}

/**
 * Merge connector-synced files with team storage objects and indexed document metadata.
 * Connector rows win when the same file name appears in multiple sources.
 */
export function mergeLibraryEntries(
  connectorFiles: LibraryRow[],
  indexed: Map<string, LibraryIndexInfo> | IndexedLookup,
  storageRelativePaths: string[]
): LibraryRow[] {
  const lookup: IndexedLookup =
    indexed instanceof Map ? lookupFromLegacyMap(indexed) : indexed;
  const byKey = new Map<string, LibraryRow>();

  for (const file of connectorFiles) {
    byKey.set(normalizeLibraryKey(file.file_name), file);
  }

  for (const relativePath of storageRelativePaths) {
    const displayName = relativePath;
    const baseName = relativePath.split("/").pop() || relativePath;
    const key = normalizeLibraryKey(baseName);
    if (byKey.has(key)) continue;

    const indexedMatch = findIndexedMatch(lookup, relativePath);
    byKey.set(key, {
      id: `storage:${relativePath}`,
      file_name: displayName,
      ingest_status: indexedMatch ? "indexed" : "pending",
      last_synced_at: indexedMatch?.lastIndexed ?? null,
      last_error: null,
      object_path: indexedMatch?.objectPath ?? relativePath,
      data_connector_bindings: null,
    });
  }

  for (const [displayName, info] of lookup.byName) {
    const keys = [normalizeLibraryKey(displayName)];
    if (keys.some((k) => byKey.has(k))) continue;
    byKey.set(keys[0], {
      id: `doc:${displayName}`,
      file_name: displayName,
      ingest_status: "indexed",
      last_synced_at: info.lastIndexed,
      last_error: null,
      object_path: info.objectPath ?? null,
      data_connector_bindings: null,
    });
  }

  return Array.from(byKey.values()).sort(compareSyncedAt);
}