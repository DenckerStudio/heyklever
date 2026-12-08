import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  dedupeKeyFor,
  matchExistingDocuments,
  shouldImproveExisting,
} from "@/lib/knowledge/match-documents";

function serviceAuthorized(req: NextRequest): boolean {
  const secret = process.env.N8N_API_KEY || process.env.CONNECTOR_SYNC_SECRET;
  if (!secret) return false;
  const header = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  const alt = req.headers.get("x-webhook-secret");
  return header === secret || alt === secret;
}

interface UpsertBody {
  teamId: string;
  documentName: string;
  topics?: string[];
  summary?: string;
  metadata?: Record<string, unknown>;
  query?: string;
  sampleQueries?: string[];
}

export async function POST(req: NextRequest) {
  if (!serviceAuthorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await req.json()) as UpsertBody;
  if (!body.teamId || !body.documentName) {
    return NextResponse.json({ error: "teamId and documentName required" }, { status: 400 });
  }

  const query =
    body.query ||
    [body.documentName, ...(body.topics ?? []), ...(body.sampleQueries ?? []).slice(0, 3)]
      .filter(Boolean)
      .join(" ");

  const match = await matchExistingDocuments({
    teamId: body.teamId,
    query,
    topics: body.topics,
  });

  const improve = shouldImproveExisting(match.coverageScore);
  const best = match.matches[0];
  const action = improve ? "improve_existing" : ((body.metadata?.action as string) || "create_new");
  const documentName = improve && best ? best.fileName : body.documentName;
  const key = dedupeKeyFor({
    teamId: body.teamId,
    targetFileId: best?.fileId,
    documentName,
  });

  const metadata = {
    ...(body.metadata ?? {}),
    action,
    matched_documents: match.matches,
    coverage_score: match.coverageScore,
    target_file_id: best?.fileId ?? null,
  };

  const admin = createSupabaseAdminClient();
  const { data: existing } = await admin
    .from("content_recommendations")
    .select("id, topics, metadata_recommendations, summary")
    .eq("team_id", body.teamId)
    .eq("dedupe_key", key)
    .eq("status", "pending")
    .maybeSingle();

  const incomingTopics = Array.isArray(body.topics) ? body.topics : [];
  if (existing) {
    const existingTopics = Array.isArray(existing.topics) ? existing.topics : [];
    const topics = Array.from(new Set([...existingTopics, ...incomingTopics].filter(Boolean)));
    const prevMeta =
      typeof existing.metadata_recommendations === "object" && existing.metadata_recommendations
        ? (existing.metadata_recommendations as Record<string, unknown>)
        : {};
    const { data, error } = await admin
      .from("content_recommendations")
      .update({
        document_name: documentName,
        topics,
        summary: body.summary || existing.summary,
        metadata_recommendations: { ...prevMeta, ...metadata },
        updated_at: new Date().toISOString(),
      })
      .eq("id", existing.id)
      .select("*")
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ recommendation: data, operation: "update", matched: improve });
  }

  const { data, error } = await admin
    .from("content_recommendations")
    .insert({
      team_id: body.teamId,
      document_name: documentName,
      topics: incomingTopics,
      summary: body.summary ?? null,
      status: "pending",
      metadata_recommendations: metadata,
      dedupe_key: key,
    })
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ recommendation: data, operation: "insert", matched: improve });
}
