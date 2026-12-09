import { NextRequest, NextResponse } from "next/server";
import { isTeamContext, requireTeamContext } from "@/lib/connectors/team-context";
import {
  approveRevision,
  getRevision,
  rejectRevision,
  saveRevisionDraft,
} from "@/lib/knowledge/revisions";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const ctx = await requireTeamContext(req);
  if (!isTeamContext(ctx)) return ctx;
  const { id } = await context.params;
  try {
    const revision = await getRevision(ctx.teamId, id);
    if (!revision) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json({ revision });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not load revision";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const ctx = await requireTeamContext(req);
  if (!isTeamContext(ctx)) return ctx;
  const { id } = await context.params;
  const body = (await req.json()) as {
    action?: "save" | "approve" | "reject";
    markdown?: string;
    reason?: string;
  };

  try {
    if (body.action === "approve") {
      const revision = await approveRevision({
        teamId: ctx.teamId,
        id,
        userId: ctx.user.id,
        markdown: body.markdown,
      });
      return NextResponse.json({ revision });
    }
    if (body.action === "reject") {
      const revision = await rejectRevision({
        teamId: ctx.teamId,
        id,
        userId: ctx.user.id,
        reason: body.reason || "Avslått",
      });
      return NextResponse.json({ revision });
    }
    if (body.action === "save") {
      if (!body.markdown?.trim()) {
        return NextResponse.json({ error: "markdown is required" }, { status: 400 });
      }
      const revision = await saveRevisionDraft({
        teamId: ctx.teamId,
        id,
        markdown: body.markdown,
      });
      return NextResponse.json({ revision });
    }
    return NextResponse.json({ error: "action must be save, approve, or reject" }, { status: 400 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not update revision";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
