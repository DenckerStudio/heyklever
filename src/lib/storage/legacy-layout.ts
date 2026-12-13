const LEGACY_ROOTS = new Set(["Public", "Private", "Members", "members"]);

export function destinationForLegacyKey(
  basePath: string,
  objectKey: string
): { dest: string; visibility: "public" | "internal" } | null {
  const prefix = basePath.endsWith("/") ? basePath : `${basePath}/`;
  if (!objectKey.startsWith(prefix)) return null;
  const rest = objectKey.slice(prefix.length);
  const parts = rest.split("/").filter(Boolean);
  const root = parts[0];
  if (!root || !LEGACY_ROOTS.has(root)) return null;
  const visibility = root === "Public" ? "public" : "internal";
  const tail = root === "Members" || root === "members" ? parts.slice(2) : parts.slice(1);
  if (tail.length === 0) return null;
  return { dest: `${prefix}${tail.join("/")}`.replace(/\/$/, ""), visibility };
}
