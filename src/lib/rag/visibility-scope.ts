export type StorageVisibilityScope = "internal" | "public" | "restricted";

/** Team-root files are kiosk-visible. Only `/private/` stays team-only. */
export function defaultStorageVisibilityScope(
  objectPath: string | null | undefined
): Exclude<StorageVisibilityScope, "restricted"> {
  return /\/private\//i.test(`/${objectPath ?? ""}/`) ? "internal" : "public";
}

export function resolveStorageVisibilityScope(input: {
  objectPath?: string | null;
  visibilityScope?: StorageVisibilityScope | null;
}): StorageVisibilityScope {
  if (/\/private\//i.test(`/${input.objectPath ?? ""}/`)) return "internal";
  if (input.visibilityScope === "restricted") return "restricted";
  return "public";
}
