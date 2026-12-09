import { searchTeamVectors } from "@/lib/rag/live-vector-search";
import { KIOSK_MIN_COSINE } from "@/lib/rag/kiosk-score";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export interface MatchedDocument {
  fileId: string;
  fileName: string;
  snippet: string;
  similarity: number;
}

const COVERAGE_THRESHOLD = KIOSK_MIN_COSINE;

export async function matchExistingDocuments(input: {
  teamId: string;
  query: string;
  topics?: string[];
  limit?: number;
}): Promise<{ matches: MatchedDocument[]; coverageScore: number }> {
  const query = [input.query, ...(input.topics ?? [])].filter(Boolean).join(" ").trim();
  if (!query) return { matches: [], coverageScore: 0 };

  const matches: MatchedDocument[] = [];

  try {
    const admin = createSupabaseAdminClient();
    const hits = await searchTeamVectors({
      admin,
      teamId: input.teamId,
      query,
      context: "private",
      limit: input.limit ?? 6,
    });
    for (const hit of hits) {
      matches.push({
        fileId: hit.fileName,
        fileName: hit.fileName,
        snippet: hit.snippet,
        similarity: hit.score,
      });
    }
  } catch (error) {
    console.warn("Vector knowledge match failed, falling back to FTS:", error);
  }

  if (matches.length === 0) {
    const admin = createSupabaseAdminClient();
    const { data } = await admin.rpc("search_documents", {
      query_text: query,
      team_uuid: input.teamId,
      ctx: "private",
      folder: null,
      limit_count: input.limit ?? 6,
    });
    for (const row of data ?? []) {
      matches.push({
        fileId: row.file_name,
        fileName: row.file_name,
        snippet: row.content_snippet,
        similarity: Number(row.score ?? 0),
      });
    }
  }

  const coverageScore = matches.reduce((max, item) => Math.max(max, item.similarity), 0);
  return { matches, coverageScore };
}

export function shouldImproveExisting(coverageScore: number): boolean {
  return coverageScore >= COVERAGE_THRESHOLD;
}

export function dedupeKeyFor(input: {
  teamId: string;
  targetFileId?: string | null;
  documentName: string;
}): string {
  const raw = (input.targetFileId || input.documentName || "unknown")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `${input.teamId}:${raw || "unknown"}`;
}
