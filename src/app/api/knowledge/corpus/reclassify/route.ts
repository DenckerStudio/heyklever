import { NextRequest, NextResponse } from "next/server";
import { isTeamContext, requireTeamContext } from "@/lib/connectors/team-context";
import { revisionServiceAuthorized } from "@/lib/knowledge/revision-auth";
import { reclassifyPublicCorpus } from "@/lib/knowledge/revisions";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  const body = (await req.json()) as { teamId?: string };
  let teamId = body.teamId?.trim() ?? "";

  if (revisionServiceAuthorized(req)) {
    if (!teamId) return NextResponse.json({ error: "teamId is required" }, { status: 400 });
  } else {
    const ctx = await requireTeamContext(req, { admin: true });
    if (!isTeamContext(ctx)) return ctx;
    teamId = ctx.teamId;
  }

  try {
    const result = await reclassifyPublicCorpus(teamId);
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Reclassify failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
