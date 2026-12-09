import { NextRequest, NextResponse } from "next/server";
import { isTeamContext, requireTeamContext } from "@/lib/connectors/team-context";
import { queueIngestReview } from "@/lib/knowledge/revisions";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const ctx = await requireTeamContext(req);
  if (!isTeamContext(ctx)) return ctx;
  const body = (await req.json()) as {
    sourceFileId?: string;
    fileName?: string;
    content?: string;
  };
  const sourceFileId = body.sourceFileId?.trim() ?? "";
  const fileName = body.fileName?.trim() || sourceFileId.split("/").pop() || "";
  if (!sourceFileId || !fileName) {
    return NextResponse.json({ error: "sourceFileId and fileName are required" }, { status: 400 });
  }

  try {
    const queued = await queueIngestReview({
      teamId: ctx.teamId,
      objectPath: sourceFileId,
      fileName,
      content: body.content,
      requestedVisibility: "public",
    });
    if (!queued.revision) {
      return NextResponse.json({
        needsReview: false,
        classification: queued.classification,
      });
    }
    return NextResponse.json({
      needsReview: true,
      revisionId: queued.revision.id,
      revision: queued.revision,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not queue a review";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
