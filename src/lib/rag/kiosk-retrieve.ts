import type { SupabaseClient } from "@supabase/supabase-js";
import { kioskExpandWebhookUrl, kioskRerankWebhookUrl } from "@/lib/n8n-urls";
import { searchTeamVectors, type LiveSearchHit } from "@/lib/rag/supabase-vector-search";

const MIN_SCORE = 0.72;
const MAX_HITS = 6;
const EXPAND_TIMEOUT_MS = 12_000;
const RERANK_TIMEOUT_MS = 12_000;

interface QueryExpansion {
  keywords: string[];
  altQueries: string[];
}

function rememberHit(hits: LiveSearchHit[], seen: Set<string>, hit: LiveSearchHit) {
  if (hits.length >= MAX_HITS) return;
  const key = `${hit.fileId ?? hit.fileName}:${hit.snippet.slice(0, 48)}`;
  if (seen.has(key)) return;
  seen.add(key);
  hits.push(hit);
}

function parseExpansion(payload: unknown): QueryExpansion {
  const root = Array.isArray(payload) ? payload[0] : payload;
  const record = root && typeof root === "object" ? (root as Record<string, unknown>) : {};
  const nested =
    record.json && typeof record.json === "object"
      ? (record.json as Record<string, unknown>)
      : record;
  const keywords = Array.isArray(nested.keywords)
    ? nested.keywords.map((value) => String(value).trim()).filter((value) => value.length > 1)
    : [];
  const altQueries = Array.isArray(nested.altQueries)
    ? nested.altQueries.map((value) => String(value).trim()).filter((value) => value.length > 3)
    : [];
  return { keywords: keywords.slice(0, 6), altQueries: altQueries.slice(0, 2) };
}

async function expandQuery(query: string, language: string): Promise<QueryExpansion> {
  try {
    const response = await fetch(kioskExpandWebhookUrl(), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query, language }),
      signal: AbortSignal.timeout(EXPAND_TIMEOUT_MS),
      cache: "no-store",
    });
    if (!response.ok) return { keywords: [], altQueries: [] };
    return parseExpansion(await response.json());
  } catch (error) {
    console.warn("kiosk query expand failed:", error);
    return { keywords: [], altQueries: [] };
  }
}

async function rerankHits(
  utterance: string,
  language: string,
  candidates: LiveSearchHit[]
): Promise<LiveSearchHit[]> {
  if (candidates.length < 2) return candidates;
  try {
    const response = await fetch(kioskRerankWebhookUrl(), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        utterance,
        language,
        candidates: candidates.map((hit, index) => ({
          index,
          fileName: hit.fileName,
          snippet: hit.snippet,
          score: hit.score,
          fileId: hit.fileId,
        })),
      }),
      signal: AbortSignal.timeout(RERANK_TIMEOUT_MS),
      cache: "no-store",
    });
    if (!response.ok) return candidates;
    const payload = (await response.json()) as unknown;
    const root = Array.isArray(payload) ? payload[0] : payload;
    const record = root && typeof root === "object" ? (root as Record<string, unknown>) : {};
    const ranked = Array.isArray(record.results)
      ? record.results
      : Array.isArray(record.candidates)
        ? record.candidates
        : null;
    if (!ranked) return candidates;

    const byKey = new Map(
      candidates.map((hit) => [`${hit.fileId ?? hit.fileName}:${hit.snippet.slice(0, 48)}`, hit])
    );
    const next: LiveSearchHit[] = [];
    const seen = new Set<string>();
    for (const item of ranked) {
      if (!item || typeof item !== "object") continue;
      const row = item as Record<string, unknown>;
      const fileName = String(row.fileName ?? "");
      const snippet = String(row.snippet ?? "");
      const fileId = row.fileId ? String(row.fileId) : undefined;
      const key = `${fileId ?? fileName}:${snippet.slice(0, 48)}`;
      const original = byKey.get(key);
      if (!original) continue;
      rememberHit(next, seen, {
        ...original,
        score: typeof row.score === "number" ? row.score : original.score,
      });
    }
    for (const hit of candidates) rememberHit(next, seen, hit);
    return next.length > 0 ? next : candidates;
  } catch (error) {
    console.warn("kiosk rerank failed:", error);
    return candidates;
  }
}

export async function retrieveKioskSolutions(input: {
  admin: SupabaseClient;
  teamId: string;
  query: string;
  clientCode: string;
  allowedFileIds: string[] | null;
  language?: string;
  retry?: boolean;
}): Promise<LiveSearchHit[]> {
  const query = input.query.replace(/\s+/g, " ").trim();
  const language = input.language === "en" ? "en" : "no";
  const searchInput = {
    admin: input.admin,
    teamId: input.teamId,
    clientCode: input.clientCode,
    allowedFileIds: input.allowedFileIds,
    context: "public" as const,
    limit: 8,
  };

  const hits: LiveSearchHit[] = [];
  const seen = new Set<string>();
  const primary = await searchTeamVectors({ ...searchInput, query });
  for (const hit of primary) rememberHit(hits, seen, hit);

  if (!input.retry) {
    return hits.slice(0, MAX_HITS);
  }

  const expansion = await expandQuery(query, language);
  const variants = [
    expansion.keywords.join(" "),
    ...expansion.altQueries,
  ]
    .map((value) => value.replace(/\s+/g, " ").trim())
    .filter((value) => value.length >= 3 && value.toLowerCase() !== query.toLowerCase());

  for (const variant of variants.slice(0, 3)) {
    if (hits.some((hit) => hit.score >= MIN_SCORE) && hits.length >= 4) break;
    const extra = await searchTeamVectors({ ...searchInput, query: variant }).catch(
      (error: unknown) => {
        console.warn("kiosk retry search failed:", error);
        return [] as LiveSearchHit[];
      }
    );
    for (const hit of extra) rememberHit(hits, seen, hit);
  }

  hits.sort((a, b) => b.score - a.score);
  return rerankHits(query, language, hits.slice(0, MAX_HITS));
}

export function formatKioskAnswer(hits: LiveSearchHit[], language: "no" | "en"): string {
  if (hits.length === 0) {
    return language === "en"
      ? "I don't have enough evidence in the indexed documents to answer this."
      : "Jeg finner ikke nok treff i kunnskapsbasen til å svare på det.";
  }

  const lines = hits.slice(0, 4).map((hit) => `• ${hit.fileName}: ${hit.snippet}`);
  if (language === "en") {
    return `Based on the knowledge base:\n\n${lines.join("\n\n")}`;
  }
  return `Basert på kunnskapsbasen:\n\n${lines.join("\n\n")}`;
}
