import type { DriveItem } from "@/components/drive/types";

/** Id used in desk/kiosk `allowedFileIds` (matches FileAccessSelector storage ids). */
export function notebookKnowledgeFileId(file: DriveItem): string {
  return file.id || file.path || file.name;
}

export function fileIncludesKnowledgeId(allowedIds: string[] | undefined, file: DriveItem): boolean {
  const id = notebookKnowledgeFileId(file);
  const ids = allowedIds ?? [];
  return ids.includes(id) || ids.includes(file.name) || (file.path ? ids.includes(file.path) : false);
}