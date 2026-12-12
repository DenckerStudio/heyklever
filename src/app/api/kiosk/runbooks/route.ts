import { NextRequest, NextResponse } from "next/server";
import { requireTeamAdmin, requireTeamMember } from "@/lib/kiosk/admin-auth";
import { PILOT_RUNBOOKS } from "@/lib/kiosk/pilot";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const teamId = req.nextUrl.searchParams.get("teamId")?.trim() ?? "";
  if (!teamId) return NextResponse.json({ error: "teamId is required" }, { status: 400 });
  const { supabase, error } = await requireTeamMember(teamId);
  if (error) return error;

  const { data, error: readError } = await supabase
    .from("kiosk_runbooks")
    .select("id, slug, intent, title, language, requires_identity, is_published")
    .eq("team_id", teamId)
    .order("language")
    .order("title");

  if (readError) return NextResponse.json({ error: readError.message }, { status: 500 });
  return NextResponse.json({ runbooks: data ?? [] });
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const teamId = String(body.teamId ?? "").trim();
  if (!teamId) return NextResponse.json({ error: "teamId is required" }, { status: 400 });
  if (body.action !== "seed-pilot") {
    return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
  }
  const { supabase, error } = await requireTeamAdmin(teamId);
  if (error) return error;

  const rows = PILOT_RUNBOOKS.map((runbook) => ({
    team_id: teamId,
    slug: runbook.slug,
    intent: runbook.intent,
    title: runbook.title,
    language: runbook.language,
    prerequisites: runbook.prerequisites,
    steps: runbook.steps,
    escalate_if: runbook.escalateIf,
    requires_identity: runbook.requiresIdentity,
    is_published: true,
    updated_at: new Date().toISOString(),
  }));

  const { error: writeError } = await supabase.from("kiosk_runbooks").upsert(rows, {
    onConflict: "team_id,slug,language",
  });
  if (writeError) return NextResponse.json({ error: writeError.message }, { status: 500 });
  return NextResponse.json({ seeded: rows.length });
}
