import { kioskEmbedWebhookUrl } from "@/lib/n8n-urls";

const EMBED_MODEL = process.env.OLLAMA_EMBED_MODEL?.trim() || "embeddinggemma:latest";
const LOCAL_EMBED_TIMEOUT_MS = 8_000;
const N8N_EMBED_TIMEOUT_MS = 90_000;

function ollamaBaseUrl(): string | null {
  const configured = process.env.OLLAMA_BASE_URL?.trim().replace(/\/+$/, "");
  return configured || null;
}

function readEmbedding(payload: unknown): number[] | null {
  if (!payload || typeof payload !== "object") return null;
  const record = payload as Record<string, unknown>;
  if (Array.isArray(record.embedding) && record.embedding.every((value) => typeof value === "number")) {
    return record.embedding as number[];
  }
  const nested = Array.isArray(record.embeddings) ? record.embeddings[0] : null;
  if (Array.isArray(nested) && nested.every((value) => typeof value === "number")) {
    return nested as number[];
  }
  const data = Array.isArray(record.data) ? record.data[0] : null;
  if (data && typeof data === "object" && Array.isArray((data as { embedding?: unknown }).embedding)) {
    const embedding = (data as { embedding: unknown[] }).embedding;
    if (embedding.every((value) => typeof value === "number")) return embedding as number[];
  }
  return null;
}

async function embedViaOllama(text: string): Promise<number[] | null> {
  const base = ollamaBaseUrl();
  if (!base) return null;

  const attempts: Array<{ url: string; body: Record<string, unknown> }> = [
    { url: `${base}/api/embeddings`, body: { model: EMBED_MODEL, prompt: text } },
    { url: `${base}/api/embed`, body: { model: EMBED_MODEL, input: text } },
  ];

  for (const attempt of attempts) {
    try {
      const response = await fetch(attempt.url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(attempt.body),
        signal: AbortSignal.timeout(LOCAL_EMBED_TIMEOUT_MS),
        cache: "no-store",
      });
      if (!response.ok) continue;
      const embedding = readEmbedding(await response.json());
      if (embedding && embedding.length > 0) return embedding;
    } catch (error) {
      console.warn("Ollama embedding attempt failed:", attempt.url, error);
    }
  }
  return null;
}

async function embedViaN8n(text: string): Promise<number[]> {
  const response = await fetch(kioskEmbedWebhookUrl(), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, query: text, model: EMBED_MODEL }),
    signal: AbortSignal.timeout(N8N_EMBED_TIMEOUT_MS),
    cache: "no-store",
  });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Kiosk embed webhook failed (${response.status}): ${detail.slice(0, 180)}`);
  }
  const embedding = readEmbedding(await response.json());
  if (!embedding || embedding.length === 0) {
    throw new Error("Kiosk embed webhook did not return an embedding");
  }
  return embedding;
}

export async function embedQueryText(text: string): Promise<number[]> {
  const input = text.replace(/\s+/g, " ").trim().slice(0, 8000);
  if (!input) throw new Error("Cannot embed an empty query");

  const local = await embedViaOllama(input);
  if (local && local.length > 0) return local;
  return embedViaN8n(input);
}
