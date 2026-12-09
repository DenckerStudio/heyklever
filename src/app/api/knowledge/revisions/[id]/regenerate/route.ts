import { NextRequest, NextResponse } from "next/server";
import { isTeamContext, requireTeamContext } from "@/lib/connectors/team-context";
import { regenerateRevision } from "@/lib/knowledge/revisions";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const ctx = await requireTeamContext(req);
  if (!isTeamContext(ctx)) return ctx;
  const { id } = await context.params;
  const body = (await req.json().catch(() => ({}))) as {
    instruction?: string;
    markdown?: string;
  };

  try {
    const revision = await regenerateRevision({
      teamId: ctx.teamId,
      id,
      instruction: body.instruction,
      markdown: body.markdown,
    });
    return NextResponse.json({ revision });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not rewrite the article";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
