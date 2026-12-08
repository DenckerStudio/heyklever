import { QdrantClient } from "@qdrant/js-client-rest";

const DEFAULT_QDRANT_URL = "https://qdrant.heyklever.app";
const DEFAULT_COLLECTION = "documents";

export interface LiveSearchHit {
  fileName: string;
  snippet: string;
  score: number;
}

interface VectorParams {
  size?: number;
}

function resolveQdrantUrl(): string {
  const configured = process.env.QDRANT_URL?.trim();
  if (!configured || /localhost|127\.0\.0\.1/.test(configured)) {
    return DEFAULT_QDRANT_URL;
  }
  return configured;
}

function vectorSize(params: unknown): number {
  if (!params || typeof params !== "object") return 3072;
  const record = params as VectorParams & Record<string, VectorParams>;
  if (typeof record.size === "number" && record.size > 0) return record.size;
  const named = Object.values(record).find(
    (value) => value && typeof value === "object" && typeof value.size === "number"
  );
  return named?.size && named.size > 0 ? named.size : 3072;
}

async function embedQuery(text: string, dimensions: number): Promise<number[]> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error("OPENAI_API_KEY is not configured");
  }

  const model = dimensions > 1536 ? "text-embedding-3-large" : "text-embedding-3-small";
  const response = await fetch("https://api.openai.com/v1/embeddings", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      input: text.slice(0, 8000),
      dimensions,
    }),
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Embedding failed (${response.status}): ${detail.slice(0, 180)}`);
  }

  const payload = (await response.json()) as {
    data?: Array<{ embedding?: number[] }>;
  };
  const embedding = payload.data?.[0]?.embedding;
  if (!embedding || embedding.length !== dimensions) {
    throw new Error("Embedding response did not match the collection size");
  }
  return embedding;
}

function matchesAllowedFile(payload: Record<string, unknown>, allowedFileIds: string[] | null): boolean {
  if (!allowedFileIds) return true;
  if (allowedFileIds.length === 0) return false;
  const metadata = (payload.metadata ?? {}) as Record<string, unknown>;
  const candidates = [payload.file_id, payload.id, metadata.file_id, metadata.id, metadata.document_id]
    .filter((value) => value !== undefined && value !== null)
    .map((value) => String(value));
  return candidates.some((id) => allowedFileIds.includes(id));
}

export async function searchTeamVectors(input: {
  teamId: string;
  query: string;
  context?: "public" | "private";
  limit?: number;
  allowedFileIds?: string[] | null;
}): Promise<LiveSearchHit[]> {
  const collection = process.env.QDRANT_COLLECTION_NAME || DEFAULT_COLLECTION;
  const client = new QdrantClient({
    url: resolveQdrantUrl(),
    apiKey: process.env.QDRANT_API_KEY || undefined,
    checkCompatibility: false,
    headers: { "User-Agent": "HeyKleverLiveSearch/1.0" },
  });

  const info = await client.getCollection(collection);
  const size = vectorSize(info.config?.params?.vectors);
  const embedding = await embedQuery(input.query, size);
  const context = input.context ?? "public";

  const hits = await client.search(collection, {
    vector: embedding,
    limit: input.limit ?? 4,
    filter: {
      must: [
        { key: "team_id", match: { value: input.teamId } },
        { key: "context", match: { value: context } },
      ],
    },
    with_payload: true,
  });

  return hits
    .map((hit) => {
      const payload = (hit.payload ?? {}) as Record<string, unknown>;
      if (!matchesAllowedFile(payload, input.allowedFileIds ?? null)) return null;
      const content = String(payload.content ?? "");
      return {
        fileName: String(payload.file_name || "Dokument"),
        snippet: content.replace(/\s+/g, " ").trim().slice(0, 280),
        score: hit.score ?? 0,
      };
    })
    .filter((hit): hit is LiveSearchHit => hit !== null && hit.snippet.length > 0);
}
