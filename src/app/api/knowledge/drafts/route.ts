import { NextRequest, NextResponse } from "next/server";
import { isTeamContext, requireTeamContext } from "@/lib/connectors/team-context";
import { createMemberDraft } from "@/lib/knowledge/revisions";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  const ctx = await requireTeamContext(req);
  if (!isTeamContext(ctx)) return ctx;

  const body = (await req.json()) as { text?: string; fileName?: string };
  const text = body.text?.trim() ?? "";
  const fileName = body.fileName?.trim() || (text ? "utkast.md" : "");
  if (!fileName && !text) {
    return NextResponse.json(
      { error: "Lim inn tekst, eller last opp en txt-, md- eller pdf-fil." },
      { status: 400 }
    );
  }

  try {
    const revision = await createMemberDraft({
      teamId: ctx.teamId,
      fileName: fileName || "utkast.md",
      extractedText: text,
    });
    return NextResponse.json({ revisionId: revision.id, revision });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Kunne ikke skrive utkast";
    const status = message.startsWith("Ollama") ? 503 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
