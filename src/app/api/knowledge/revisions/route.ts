import { NextRequest, NextResponse } from "next/server";
import { isTeamContext, requireTeamContext } from "@/lib/connectors/team-context";
import { classifyIngest, stubArticle } from "@/lib/knowledge/article-schema";
import { normalizeKnowledgeArticle } from "@/lib/knowledge/normalize-article";
import { revisionServiceAuthorized } from "@/lib/knowledge/revision-auth";
import {
  listRevisions,
  upsertPendingRevision,
  type RevisionStatus,
} from "@/lib/knowledge/revisions";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const STATUSES = new Set(["pending_review", "approved", "rejected", "superseded"]);

export async function GET(req: NextRequest) {
  const ctx = await requireTeamContext(req);
  if (!isTeamContext(ctx)) return ctx;

  const statusParam = req.nextUrl.searchParams.get("status");
  const status = statusParam && STATUSES.has(statusParam) ? (statusParam as RevisionStatus) : undefined;
  try {
    const revisions = await listRevisions(ctx.teamId, status);
    return NextResponse.json({ revisions });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not list revisions";
    if (message.includes("knowledge_article_revisions")) {
      return NextResponse.json(
        { error: "Gjennomgangskøen er ikke opprettet i databasen ennå." },
        { status: 503 }
      );
    }
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  if (!revisionServiceAuthorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await req.json()) as {
    teamId?: string;
    sourceFileId?: string;
    objectPath?: string;
    fileName?: string;
    extractedText?: string;
    markdown?: string;
    executionId?: string;
    instruction?: string;
  };

  const teamId = body.teamId?.trim() ?? "";
  const sourceFileId = (body.sourceFileId || body.objectPath || "").trim();
  const fileName = body.fileName?.trim() || sourceFileId.split("/").pop() || "fil";
  if (!teamId || !sourceFileId) {
    return NextResponse.json({ error: "teamId and sourceFileId are required" }, { status: 400 });
  }

  try {
    let markdown = body.markdown?.trim() ?? "";
    let title = fileName.replace(/\.[^.]+$/, "");
    let executionId = body.executionId;
    const extractedText = body.extractedText?.trim() ?? "";

    if (!markdown) {
      const normalized = await normalizeKnowledgeArticle({
        teamId,
        objectPath: sourceFileId,
        fileName,
        extractedText,
        instruction: body.instruction,
      });
      if (normalized) {
        markdown = normalized.markdown;
        title = normalized.title;
        executionId = normalized.executionId ?? executionId;
      } else {
        markdown = stubArticle({
          title,
          sourceName: fileName,
          note: extractedText
            ? "AI er utilgjengelig. Rediger utkastet fra kilden."
            : "Ingen tekst ble lest ut av filen.",
        });
      }
    }

    const classification = classifyIngest({
      objectPath: sourceFileId,
      fileName,
      content: markdown,
    });
    const revision = await upsertPendingRevision({
      teamId,
      sourceFileId,
      sourceFileName: fileName,
      markdown,
      title: classification.title || title,
      classification: {
        ...classification,
        needsNormalization: true,
        qualityIssues: extractedText ? classification.qualityIssues : ["empty_text", ...classification.qualityIssues],
      },
      extractedText,
      executionId,
      force: true,
    });
    return NextResponse.json({ revision });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not save revision";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
