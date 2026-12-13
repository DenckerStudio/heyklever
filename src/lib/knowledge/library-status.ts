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