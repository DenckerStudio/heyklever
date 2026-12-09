export type StorageVisibilityScope = "internal" | "public" | "restricted";

/**
 * Raw uploads stay off the kiosk until a reviewed how-to is published.
 * Only an explicit canonical article may be public or restricted.
 */
export function resolveStorageVisibilityScope(input: {
  objectPath?: string | null;
  visibilityScope?: StorageVisibilityScope | null;
  canonicalArticle?: boolean;
}): StorageVisibilityScope {
  if (/\/private\//i.test(`/${input.objectPath ?? ""}/`)) return "internal";
  if (!input.canonicalArticle) return "internal";
  if (input.visibilityScope === "restricted") return "restricted";
  if (input.visibilityScope === "internal") return "internal";
  return "public";
}
