function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function contentBlockText(value: unknown): string {
  const record = asRecord(value);
  if (!record) return typeof value === "string" ? value : "";
  if (typeof record.text === "string") return record.text;
  if (typeof record.content === "string") return record.content;
  return "";
}

export function kleverRagAnswerText(value: unknown): string {
  if (typeof value === "string") return value.replace(/\s+/g, " ").trim() ? value.trim() : "";
  if (Array.isArray(value)) {
    return value.map((item) => kleverRagAnswerText(item) || contentBlockText(item)).filter(Boolean).join("\n\n");
  }
  const record = asRecord(value);
  if (!record) return "";

  const nested =
    record.answer ??
    record.output ??
    record.message ??
    record.response ??
    record.text ??
    asRecord(record.json)?.answer ??
    asRecord(record.body)?.answer;
  if (nested !== undefined && nested !== record) {
    const fromNested = kleverRagAnswerText(nested);
    if (fromNested) return fromNested;
  }
  return contentBlockText(record).trim();
}

export function parseKleverRagResponse(payload: unknown): {
  answer: string;
  sources: unknown;
  follow_up_suggestions: unknown;
} {
  const root = Array.isArray(payload) ? payload[0] : payload;
  const record = asRecord(root) ?? {};
  const nested =
    asRecord(record.message) ??
    asRecord(record.output) ??
    asRecord(record.response) ??
    asRecord(record.json) ??
    record;

  const answer = kleverRagAnswerText(record) || kleverRagAnswerText(nested);

  return {
    answer,
    sources: nested.sources ?? record.sources,
    follow_up_suggestions: nested.follow_up_suggestions ?? record.follow_up_suggestions,
  };
}

const UNUSABLE_ANSWER =
  /rag system is temporarily unavailable|i'm processing your request|i'd be happy to help you with that|that's a great question|i can help you with that|thank you for your question/i;

export function kleverRagAnswerIsUsable(answer: string): boolean {
  const text = answer.replace(/\s+/g, " ").trim();
  if (text.length < 12) return false;
  return !UNUSABLE_ANSWER.test(text);
}
