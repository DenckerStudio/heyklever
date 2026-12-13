import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export interface LiveSearchHit {
  fileName: string;
  snippet: string;
  score: number;
}

export type SearchVisibility = "client" | "team";

const DEFAULT_EMBED_URL = "https://n8n.heyklever.app/webhook/kiosk-embed";
const EMBED_TIMEOUT_MS = 8_000;
const EMBED_DIMENSIONS = 768;

type DocumentRow = {
  content?: string | null;
  metadata?: unknown;
  similarity?: number | null;
};

function n8nBaseUrl(): string {
  const configured = process.env.N8N_KIOSK_EMBED_WEBHOOK_URL?.trim();
  if (configured) return configured;
  const base = process.env.N8N_BASE_URL?.trim().replace(/\/$/, "");
  return base ? `${base}/webhook/kiosk-embed` : DEFAULT_EMBED_URL;
}

function asRecord(value: unknown): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return {};
}

function snippetFrom(content: string): string {
  return content.replace(/\s+/g, " ").trim().slice(0, 280);
}

function fileIdsFromMetadata(payload: Record<string, unknown>): string[] {
  const metadata = asRecord(payload.metadata);
  return [payload.file_id, payload.id, payload.object_path, payload.file_name, metadata.file_id, metadata.id, metadata.object_path, metadata.file_name]
    .filter((value) => value !== undefined && value !== null)
    .map((value) => String(value));
}

export function matchesAllowedFile(payload: Record<string, unknown>, allowedFileIds: string[] | null): boolean {
  if (!allowedFileIds) return true;
  if (allowedFileIds.length === 0) return false;
  const allowed = new Set(allowedFileIds);
  return fileIdsFromMetadata(payload).some((id) => {
    if (allowed.has(id)) return true;
    const base = id.split("/").pop();
    return Boolean(base && allowed.has(base));
  });
}

export function isClientVisible(metadata: Record<string, unknown>): boolean {
  const scope = typeof metadata.visibility_scope === "string" ? metadata.visibility_scope : "internal";
  return scope === "public" || scope === "restricted";
}

function resolveVisibility(input: { context?: "public" | "private"; visibility?: SearchVisibility }): SearchVisibility {
  if (input.visibility) return input.visibility;
  if (input.context === "private") return "team";
  return "client";
}

function assertNever(value: never): never {
  throw new Error(`Unhandled search visibility: ${String(value)}`);
}

function visibilityFilter(visibility: SearchVisibility): Record<string, string> {
  switch (visibility) {
    case "client":
      return { visibility_scope: "client" };
    case "team":
      return { visibility_scope: "team" };
    default:
      return assertNever(visibility);
  }
}

function toHit(row: DocumentRow, score: number): LiveSearchHit | null {
  const content = String(row.content ?? "").trim();
  if (!content) return null;
  const metadata = asRecord(row.metadata);
  const fileName = typeof metadata.file_name === "string" && metadata.file_name ? metadata.file_name : "Dokument";
  return { fileName, snippet: snippetFrom(content), score };
}

function escapeIlike(term: string): string {
  return term.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_");
}

export function keywordTerms(query: string): string[] {
  return query
    .trim()
    .split(/\s+/)
    .map((term) => term.replace(/[^\p{L}\p{N}-]+/gu, ""))
    .filter((term) => term.length >= 3)
    .slice(0, 5);
}

export function keywordScore(content: string, terms: string[]): number {
  if (terms.length === 0) return 0;
  const lower = content.toLowerCase();
  let hits = 0;
  for (const term of terms) {
    if (lower.includes(term.toLowerCase())) hits += 1;
  }
  return hits / terms.length;
}

async function embedQuery(text: string): Promise<number[] | null> {
  try {
    const response = await fetch(n8nBaseUrl(), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: text.slice(0, 8000), query: text.slice(0, 8000) }),
      signal: AbortSignal.timeout(EMBED_TIMEOUT_MS),
    });
    if (!response.ok) return null;
    const payload = (await response.json()) as { embedding?: unknown };
    const embedding = payload.embedding;
    if (!Array.isArray(embedding) || embedding.length !== EMBED_DIMENSIONS) return null;
    if (!embedding.every((value) => typeof value === "number")) return null;
    return embedding as number[];
  } catch {
    return null;
  }
}

function isBetterHit(next: LiveSearchHit, existing: LiveSearchHit): boolean {
  if (next.score !== existing.score) return next.score > existing.score;
  return next.snippet.length > existing.snippet.length;
}

function dedupeHits(hits: LiveSearchHit[], limit: number): LiveSearchHit[] {
  const byFile = new Map<string, LiveSearchHit>();
  for (const hit of hits) {
    const existing = byFile.get(hit.fileName);
    if (!existing || isBetterHit(hit, existing)) byFile.set(hit.fileName, hit);
  }
  return [...byFile.values()].sort((a, b) => b.score - a.score).slice(0, limit);
}

export async function searchTeamVectors(input: {
  teamId: string;
  query: string;
  context?: "public" | "private";
  visibility?: SearchVisibility;
  limit?: number;
  allowedFileIds?: string[] | null;
}): Promise<LiveSearchHit[]> {
  const limit = input.limit ?? 4;
  const visibility = resolveVisibility(input);
  const admin = createSupabaseAdminClient();
  const embedding = await embedQuery(input.query);

  let rows: DocumentRow[] = [];
  if (embedding) {
    const { data, error } = await admin.rpc("match_documents", {
      query_embedding: embedding,
      match_count: Math.max(limit * 4, 12),
      filter: { team_id: input.teamId, ...visibilityFilter(visibility) },
    });
    if (error) {
      console.error("match_documents live search", { teamId: input.teamId, message: error.message });
    } else {
      rows = (data ?? []) as DocumentRow[];
    }
  }

  if (rows.length === 0) {
    const terms = keywordTerms(input.query);
    const primary = terms[0];
    if (!primary) return [];
    const { data, error } = await admin
      .from("documents")
      .select("content, metadata")
      .eq("metadata->>team_id", input.teamId)
      .ilike("content", `%${escapeIlike(primary)}%`)
      .limit(40);
    if (error) {
      console.error("keyword live search", { teamId: input.teamId, message: error.message });
      return [];
    }
    rows = (data ?? []).map((row) => ({
      ...row,
      similarity: keywordScore(String(row.content ?? ""), terms),
    }));
  }

  const hits: LiveSearchHit[] = [];
  for (const row of rows) {
    const metadata = asRecord(row.metadata);
    if (visibility === "client" && !isClientVisible(metadata)) continue;
    if (!matchesAllowedFile({ ...metadata, metadata }, input.allowedFileIds ?? null)) continue;
    const score = typeof row.similarity === "number" ? row.similarity : 0;
    const hit = toHit(row, score);
    if (hit) hits.push(hit);
  }

  return dedupeHits(hits, limit);
}
