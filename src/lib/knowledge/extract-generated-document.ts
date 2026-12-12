export function extractGeneratedDocument(result: unknown): string {
  if (!result) return "";
  if (typeof result === "string") return result;

  if (typeof result === "object" && result !== null) {
    const record = result as Record<string, unknown>;
    if (typeof record.document === "string") return record.document;
    if (typeof record.documentation_content === "string") return record.documentation_content;
    if (typeof record.output === "string") return record.output;
    if (typeof record.content === "string") return record.content;

    if (Array.isArray(result) && result.length > 0) {
      return extractGeneratedDocument(result[0]);
    }

    if (record.json && typeof record.json === "object") {
      return extractGeneratedDocument(record.json);
    }
    if (record.data && typeof record.data === "object") {
      return extractGeneratedDocument(record.data);
    }
  }

  return "";
}

export function extractMarkdownTitle(content: string): string {
  const titleMatch = content.match(/^#\s+(.+)$/m);
  if (titleMatch) {
    return titleMatch[1].trim();
  }
  const firstLine = content.split("\n")[0]?.replace(/^#+\s*/, "").trim();
  return firstLine?.substring(0, 50) || "Untitled Document";
}
