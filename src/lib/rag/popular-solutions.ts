import type { SupabaseClient } from "@supabase/supabase-js";
import { searchTeamVectors, type LiveSearchHit } from "@/lib/rag/live-vector-search";

const LOOKBACK_MS = 90 * 24 * 60 * 60 * 1000;
const ANALYTICS_LIMIT = 200;
const TOP_QUERIES = 5;
const MAX_HITS = 6;

function rememberHit(hits: LiveSearchHit[], seen: Set<string>, hit: LiveSearchHit) {
  if (hits.length >= MAX_HITS) return;
  const key = `${hit.fileName}:${hit.snippet.slice(0, 48)}`;
  if (seen.has(key)) return;
  seen.add(key);
  hits.push(hit);
}

export async function findPopularSolutions(input: {
  admin: SupabaseClient;
  teamId: string;
  language: string;
  allowedFileIds: string[] | null;
  clientCode?: string | null;
}): Promise<LiveSearchHit[]> {
  const since = new Date(Date.now() - LOOKBACK_MS).toISOString();
  const { data, error } = await input.admin
    .from("search_analytics")
    .select("query_text")
    .eq("team_id", input.teamId)
    .eq("context", "public")
    .eq("was_successful", true)
    .eq("is_nonsense", false)
    .gte("created_at", since)
    .order("created_at", { ascending: false })
    .limit(ANALYTICS_LIMIT);

  if (error) {
    console.error("popular solutions analytics:", error);
  }

  const counts = new Map<string, { query: string; count: number }>();
  for (const row of data ?? []) {
    const query = String(row.query_text ?? "").replace(/\s+/g, " ").trim();
    if (query.length < 8) continue;
    const key = query.toLowerCase();
    const existing = counts.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      counts.set(key, { query, count: 1 });
    }
  }

  const topQueries = [...counts.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, TOP_QUERIES)
    .map((entry) => entry.query);

  const hits: LiveSearchHit[] = [];
  const seen = new Set<string>();
  const batches = await Promise.all(
    topQueries.map((query) =>
      searchTeamVectors({
        admin: input.admin,
        teamId: input.teamId,
        query,
        context: "public",
        limit: 1,
        allowedFileIds: input.allowedFileIds,
        clientCode: input.clientCode,
      }).catch((err: unknown) => {
        console.error("popular vector search:", err);
        return [] as LiveSearchHit[];
      })
    )
  );

  for (const batch of batches) {
    for (const hit of batch) rememberHit(hits, seen, hit);
  }

  if (hits.length < 3) {
    const fallbackQuery =
      input.language === "en" ? "common questions and solutions" : "vanlige spørsmål og løsninger";
    const fallback = await searchTeamVectors({
      admin: input.admin,
      teamId: input.teamId,
      query: fallbackQuery,
      context: "public",
      limit: 4,
      allowedFileIds: input.allowedFileIds,
      clientCode: input.clientCode,
    }).catch((err: unknown) => {
      console.error("popular fallback search:", err);
      return [] as LiveSearchHit[];
    });
    for (const hit of fallback) rememberHit(hits, seen, hit);
  }

  return hits;
}
