import { NextRequest, NextResponse } from "next/server";
import { matchExistingDocuments, shouldImproveExisting } from "@/lib/knowledge/match-documents";

function serviceAuthorized(req: NextRequest): boolean {
  const secret = process.env.N8N_API_KEY || process.env.CONNECTOR_SYNC_SECRET;
  if (!secret) return false;
  const header = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  const alt = req.headers.get("x-webhook-secret");
  return header === secret || alt === secret;
}

export async function POST(req: NextRequest) {
  if (!serviceAuthorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await req.json()) as {
    teamId?: string;
    query?: string;
    topics?: string[];
    sampleQueries?: string[];
  };

  if (!body.teamId) {
    return NextResponse.json({ error: "teamId required" }, { status: 400 });
  }

  const query =
    body.query ||
    [body.topics?.[0], ...(body.sampleQueries ?? []).slice(0, 3)].filter(Boolean).join(" ");

  const result = await matchExistingDocuments({
    teamId: body.teamId,
    query,
    topics: body.topics,
  });

  const best = result.matches[0] ?? null;
  return NextResponse.json({
    ...result,
    matchedDocuments: result.matches,
    action: shouldImproveExisting(result.coverageScore) ? "improve_existing" : "create_new",
    targetFileId: best?.fileId ?? null,
    targetFileName: best?.fileName ?? null,
  });
}
