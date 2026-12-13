const TOPDESK_KBI = /^\s*KBI\s+\d+/i;
const TOPDESK_CHANGED = /endret\s+.+\s+av\s+/i;
const AUTHOR_LINE = /^\s*(beskrivelse|description)\s*$/i;

export function sanitizeChunkForModel(text: string): string {
  const normalized = text.replace(/\r\n/g, "\n").trim();
  const lines = normalized.split("\n");
  const kept: string[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      if (kept.length > 0 && kept[kept.length - 1] !== "") kept.push("");
      continue;
    }
    if (TOPDESK_KBI.test(trimmed)) continue;
    if (TOPDESK_CHANGED.test(trimmed)) continue;
    if (/^\s*Endret\s+\d/i.test(trimmed) && /av\s+\p{L}/iu.test(trimmed)) continue;
    if (AUTHOR_LINE.test(trimmed)) continue;
    kept.push(trimmed);
  }

  return kept
    .join(" ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

export function friendlyDocumentTitle(fileName: string): string {
  const base = fileName.split("/").pop() ?? fileName;
  const withoutExt = base.replace(/\.(pdf|docx?|md|txt)$/i, "");
  const cleaned = withoutExt
    .replace(/_frid(\.pdf)?$/i, "")
    .replace(/_/g, " ")
  .replace(/\s+/g, " ")
    .trim();
  return cleaned || "Dokument";
}

export function buildGuideContext(
  chunks: Array<{ content: string; fileName: string }>,
  maxChars: number,
): string {
  let used = 0;
  const parts: string[] = [];
  for (let i = 0; i < chunks.length; i++) {
    const sanitized = sanitizeChunkForModel(chunks[i].content);
    if (!sanitized) continue;
    const label = friendlyDocumentTitle(chunks[i].fileName);
    const block = `[${i + 1}] (${label})\n${sanitized}`;
    if (used + block.length > maxChars) {
      const remaining = maxChars - used - 20;
      if (remaining > 200) {
        parts.push(`${block.slice(0, remaining)}…`);
      }
      break;
    }
    parts.push(block);
    used += block.length + 2;
  }
  return parts.join("\n\n");
}