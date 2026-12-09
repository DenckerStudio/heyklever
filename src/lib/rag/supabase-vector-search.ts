import type { SupabaseClient } from "@supabase/supabase-js";
import { embedQueryText } from "@/lib/rag/ollama-embeddings";

export interface LiveSearchHit {
  fileName: string;
  snippet: string;
  score: number;
  fileId?: string;
}

interface MatchDocumentRow {
  id?: number | string;
  content?: string | null;
  metadata?: Record<string, unknown> | null;
  similarity?: number | null;
}

function snippetFromContent(content: string): string {
  const frontmatter = content.match(/---\r?\n[\s\S]*?\r?\n---\r?\n?/);
  const body = frontmatter
    ? content.slice((frontmatter.index ?? 0) + frontmatter[0].length)
    : content;
  const steps = body.match(/##\s*Svar\s*([\s\S]*?)(?=\n##\s|$)/i);
  const focus = (steps?.[1] || body).replace(/^#+\s+.*$/gm, " ");
  return focus.replace(/\s+/g, " ").trim().slice(0, 320);
}

function hitFromRow(
  row: MatchDocumentRow,
  context: "public" | "private"
): LiveSearchHit | null {
  const metadata = (row.metadata ?? {}) as Record<string, unknown>;
  const content = String(row.content ?? "");
  const snippet = snippetFromContent(content);
  if (!snippet) return null;
  if (
    context === "public" &&
    (metadata.doc_intent === "reference" || metadata.index_role === "source_shadow")
  ) {
    return null;
  }
  const fileId = metadata.file_id ?? metadata.object_path ?? metadata.objectPath ?? row.id;
  return {
    fileName: String(metadata.file_name || metadata.fileName || "Dokument"),
    snippet,
    score: typeof row.similarity === "number" ? row.similarity : 0,
    fileId: fileId === undefined || fileId === null ? undefined : String(fileId),
  };
}

export async function searchTeamVectors(input: {
  teamId: string;
  query: string;
  context?: "public" | "private";
  limit?: number;
  allowedFileIds?: string[] | null;
  clientCode?: string | null;
  admin?: SupabaseClient;
}): Promise<LiveSearchHit[]> {
  const query = input.query.replace(/\s+/g, " ").trim();
  if (query.length < 3) return [];

  const embedding = await embedQueryText(query);
  const context = input.context ?? "public";
  const visibilityScope = context === "public" ? "client" : "team";
  const filter: Record<string, unknown> = {
    team_id: input.teamId,
    visibility_scope: visibilityScope,
  };
  if (input.clientCode) {
    filter.allowed_client_codes = [input.clientCode];
  }
  if (input.allowedFileIds && input.allowedFileIds.length > 0) {
    filter.allowed_file_ids = input.allowedFileIds;
  }

  const admin = input.admin;
  if (!admin) {
    throw new Error("searchTeamVectors requires a Supabase admin client");
  }

  const { data, error } = await admin.rpc("match_documents", {
    query_embedding: embedding,
    match_count: input.limit ?? 4,
    filter,
  });

  if (error) {
    throw new Error(`match_documents failed: ${error.message}`);
  }

  return (Array.isArray(data) ? data : [])
    .map((row) => hitFromRow(row as MatchDocumentRow, context))
    .filter((hit): hit is LiveSearchHit => hit !== null);
}
