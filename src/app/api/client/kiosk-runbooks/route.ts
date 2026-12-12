import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isKioskIntent } from "@/lib/kiosk/intents";
import { loadActiveClientUrl } from "@/lib/kiosk/server";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const teamId = String(body.teamId ?? "").trim();
    const clientCode = String(body.clientCode ?? "").trim().toUpperCase();
    const language = body.language === "en" ? "en" : "no";
    const intent = typeof body.intent === "string" && isKioskIntent(body.intent) ? body.intent : null;
    if (!teamId || !clientCode) {
      return NextResponse.json({ error: "teamId and clientCode are required" }, { status: 400 });
    }

    const admin = createSupabaseAdminClient();
    const { clientUrl, error } = await loadActiveClientUrl(admin, teamId, clientCode);
    if (error) return NextResponse.json({ error: "Could not validate client URL" }, { status: 500 });
    if (!clientUrl) return NextResponse.json({ error: "Client URL not found" }, { status: 404 });

    let query = admin
      .from("kiosk_runbooks")
      .select("id, slug, intent, title, language, prerequisites, steps, escalate_if, requires_identity")
      .eq("team_id", teamId)
      .eq("language", language)
      .eq("is_published", true)
      .order("title");

    if (intent && intent !== "other") query = query.eq("intent", intent);

    const { data, error: listError } = await query.limit(intent && intent !== "other" ? 3 : 12);
    if (listError) {
      console.error("kiosk runbooks:", listError);
      return NextResponse.json({ error: "Could not load runbooks" }, { status: 500 });
    }

    return NextResponse.json({
      runbooks: (data ?? []).map((row) => ({
        id: row.id,
        slug: row.slug,
        intent: row.intent,
        title: row.title,
        language: row.language,
        prerequisites: row.prerequisites ?? [],
        steps: row.steps ?? [],
        escalateIf: row.escalate_if ?? "",
        requiresIdentity: Boolean(row.requires_identity),
      })),
    });
  } catch (err) {
    console.error("kiosk-runbooks:", err);
    return NextResponse.json({ error: "Runbook request failed" }, { status: 500 });
  }
}
