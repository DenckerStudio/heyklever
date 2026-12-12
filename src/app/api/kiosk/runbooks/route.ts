import { NextRequest, NextResponse } from "next/server";
import { requireTeamAdmin, requireTeamMember } from "@/lib/kiosk/admin-auth";
import { PILOT_RUNBOOKS } from "@/lib/kiosk/pilot";

function stringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string");
}

function stepList(value: unknown): Array<{ id: string; title: string; detail: string; verifyQuestion: string }> {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const row = item as Record<string, unknown>;
    const title = typeof row.title === "string" ? row.title : "";
    if (!title) return [];
    return [{
      id: typeof row.id === "string" ? row.id : title,
      title,
      detail: typeof row.detail === "string" ? row.detail : "",
      verifyQuestion: typeof row.verifyQuestion === "string" ? row.verifyQuestion : "",
    }];
  });
}

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const teamId = req.nextUrl.searchParams.get("teamId")?.trim() ?? "";
  if (!teamId) return NextResponse.json({ error: "teamId is required" }, { status: 400 });
  const { supabase, error } = await requireTeamMember(teamId);
  if (error) return error;

  const { data, error: readError } = await supabase
    .from("kiosk_runbooks")
    .select("id, slug, intent, title, language, prerequisites, steps, escalate_if, requires_identity, is_published")
    .eq("team_id", teamId)
    .order("language")
    .order("title");

  if (readError) return NextResponse.json({ error: readError.message }, { status: 500 });
  return NextResponse.json({
    runbooks: (data ?? []).map((row) => ({
      id: row.id,
      slug: row.slug,
      intent: row.intent,
      title: row.title,
      language: row.language,
      prerequisites: stringList(row.prerequisites),
      steps: stepList(row.steps),
      escalateIf: row.escalate_if ?? "",
      requiresIdentity: Boolean(row.requires_identity),
      isPublished: Boolean(row.is_published),
    })),
  });
}

export async function PATCH(req: NextRequest) {
  const body = await req.json();
  const teamId = String(body.teamId ?? "").trim();
  const id = String(body.id ?? "").trim();
  if (!teamId || !id || typeof body.isPublished !== "boolean") {
    return NextResponse.json({ error: "teamId, id, and isPublished are required" }, { status: 400 });
  }
  const { supabase, error } = await requireTeamAdmin(teamId);
  if (error) return error;

  const { error: writeError } = await supabase
    .from("kiosk_runbooks")
    .update({ is_published: body.isPublished, updated_at: new Date().toISOString() })
    .eq("team_id", teamId)
    .eq("id", id);
  if (writeError) return NextResponse.json({ error: writeError.message }, { status: 500 });
  return NextResponse.json({ id, isPublished: body.isPublished });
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
