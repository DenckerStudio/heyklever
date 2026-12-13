export type LibraryIndexInfo = {
  lastIndexed: string;
  objectPath?: string;
};

export type IndexedLookup = {
  byName: Map<string, LibraryIndexInfo>;
  byRelativePath: Map<string, LibraryIndexInfo>;
  byObjectPath: Map<string, LibraryIndexInfo>;
};

export function normalizeLibraryKey(name: string): string {
  return name.trim().toLowerCase();
}

export function relativePathFromObjectPath(objectPath: string, teamId: string): string {
  const prefix = `teams/${teamId}/`;
  if (objectPath.startsWith(prefix)) return objectPath.slice(prefix.length);
  const slash = objectPath.indexOf("/");
  if (slash === -1) return objectPath;
  return objectPath.slice(slash + 1);
}

export function findIndexedMatch(
  lookup: IndexedLookup,
  relativePath: string
): LibraryIndexInfo | undefined {
  const baseName = relativePath.split("/").pop() || relativePath;
  return (
    lookup.byRelativePath.get(normalizeLibraryKey(relativePath)) ??
    lookup.byName.get(normalizeLibraryKey(baseName)) ??
    lookup.byObjectPath.get(normalizeLibraryKey(relativePath))
  );
}

/** Production langchain `documents` has id/content/metadata/embedding — not created_at or team_id. */
export const DOCUMENTS_INDEX_SELECT = "metadata" as const;

export type DocumentIndexRow = {
  metadata?: unknown;
};

function setLookup(map: Map<string, LibraryIndexInfo>, key: string, info: LibraryIndexInfo) {
  const normalized = normalizeLibraryKey(key);
  const existing = map.get(normalized);
  if (!existing || (info.lastIndexed && info.lastIndexed > existing.lastIndexed)) {
    map.set(normalized, info);
  }
}

function asRecord(value: unknown): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return {};
}

export function indexedLookupFromDocumentRows(
  rows: DocumentIndexRow[],
  teamId: string
): IndexedLookup {
  const lookup: IndexedLookup = {
    byName: new Map(),
    byRelativePath: new Map(),
    byObjectPath: new Map(),
  };

  for (const row of rows) {
    const meta = asRecord(row.metadata);
    const fileName = typeof meta.file_name === "string" ? meta.file_name : "";
    const objectPath = typeof meta.object_path === "string" ? meta.object_path : "";
    const updated = typeof meta.updated_at === "string" ? meta.updated_at : "";
    const info: LibraryIndexInfo = { lastIndexed: updated, objectPath: objectPath || undefined };
    if (fileName) setLookup(lookup.byName, fileName, info);
    if (objectPath) {
      setLookup(lookup.byObjectPath, objectPath, info);
      setLookup(lookup.byRelativePath, relativePathFromObjectPath(objectPath, teamId), info);
    }
  }

  return lookup;
}

const INDEXED_STATUSES = new Set(["indexed", "updated", "skipped"]);

export function libraryNeedsReindex(status: string): boolean {
  return !INDEXED_STATUSES.has(status);
}

export function markdownLibraryName(originalName: string): string {
  const trimmed = originalName.trim();
  const lastDot = trimmed.lastIndexOf(".");
  const stem = lastDot > 0 ? trimmed.slice(0, lastDot) : trimmed;
  return `${stem}.md`;
}

export function detectUploadQualityIssues(markdown: string): string[] {
  const issues: string[] = [];
  const trimmed = markdown.trim();
  if (trimmed.length < 80) {
    issues.push("The Markdown is too short to be useful. Add the missing steps from the original file.");
  }
  if (!/^#\s+\S/m.test(trimmed)) {
    issues.push("Add a title heading so desks can find this article.");
  }
  const looksLikeFilenameOnly = trimmed.split("\n").filter((line) => line.trim()).length <= 2;
  if (looksLikeFilenameOnly) {
    issues.push("Almost no text was extracted. Paste or type the source content, then save.");
  }
  return issues;
}