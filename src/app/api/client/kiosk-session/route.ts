import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isKioskIntent } from "@/lib/kiosk/intents";
import { loadActiveClientUrl, omitSecrets, recordKioskEvent, settingString } from "@/lib/kiosk/server";

export const dynamic = "force-dynamic";

const STATUSES = ["active", "resolved", "escalated", "abandoned", "timed_out"] as const;
const FEEDBACK = ["resolved", "unresolved", "escalated"] as const;

function asStatus(value: unknown) {
  return typeof value === "string" && (STATUSES as readonly string[]).includes(value) ? value : null;
}

function asFeedback(value: unknown) {
  return typeof value === "string" && (FEEDBACK as readonly string[]).includes(value) ? value : null;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const teamId = String(body.teamId ?? "").trim();
    const clientCode = String(body.clientCode ?? "").trim().toUpperCase();
    const language = body.language === "en" ? "en" : "no";
    if (!teamId || !clientCode) {
      return NextResponse.json({ error: "teamId and clientCode are required" }, { status: 400 });
    }

    const admin = createSupabaseAdminClient();
    const { clientUrl, error } = await loadActiveClientUrl(admin, teamId, clientCode);
    if (error) return NextResponse.json({ error: "Could not validate client URL" }, { status: 500 });
    if (!clientUrl) return NextResponse.json({ error: "Client URL not found" }, { status: 404 });

    const locationId = settingString(clientUrl.settings, "locationId");
    const building = settingString(clientUrl.settings, "building");
    const privacyTimeoutSec = Number(clientUrl.settings.privacyTimeoutSec);
    const { data, error: insertError } = await admin
      .from("kiosk_sessions")
      .insert({
        team_id: teamId,
        client_url_id: clientUrl.id,
        client_code: clientUrl.display_code,
        location_id: locationId || null,
        building: building || null,
        language,
        status: "active",
      })
      .select("id, status, location_id, building, language, started_at")
      .single();

    if (insertError || !data) {
      console.error("kiosk session insert:", insertError);
      return NextResponse.json({ error: "Could not start session" }, { status: 500 });
    }

    await recordKioskEvent(admin, {
      sessionId: data.id,
      teamId,
      eventType: "started",
      payload: { locationId, building, clientCode: clientUrl.display_code },
    });

    return NextResponse.json({
      session: data,
      privacyTimeoutSec: Number.isFinite(privacyTimeoutSec) ? privacyTimeoutSec : 90,
    });
  } catch (err) {
    console.error("kiosk-session POST:", err);
    return NextResponse.json({ error: "Session request failed" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const teamId = String(body.teamId ?? "").trim();
    const clientCode = String(body.clientCode ?? "").trim().toUpperCase();
    const sessionId = String(body.sessionId ?? "").trim();
    if (!teamId || !clientCode || !sessionId) {
      return NextResponse.json({ error: "teamId, clientCode and sessionId are required" }, { status: 400 });
    }

    const admin = createSupabaseAdminClient();
    const { clientUrl, error } = await loadActiveClientUrl(admin, teamId, clientCode);
    if (error) return NextResponse.json({ error: "Could not validate client URL" }, { status: 500 });
    if (!clientUrl) return NextResponse.json({ error: "Client URL not found" }, { status: 404 });

    const { data: existing, error: lookupError } = await admin
      .from("kiosk_sessions")
      .select("id, status")
      .eq("id", sessionId)
      .eq("team_id", teamId)
      .eq("client_url_id", clientUrl.id)
      .maybeSingle();

    if (lookupError) return NextResponse.json({ error: "Could not load session" }, { status: 500 });
    if (!existing) return NextResponse.json({ error: "Session not found" }, { status: 404 });

    const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (typeof body.transcript === "string") updates.transcript = body.transcript.slice(0, 8000);
    if (typeof body.answer === "string") updates.answer = body.answer.slice(0, 8000);
    if (typeof body.intent === "string" && isKioskIntent(body.intent)) updates.intent = body.intent;
    if (body.urgency === "low" || body.urgency === "normal" || body.urgency === "high") updates.urgency = body.urgency;
    if (Array.isArray(body.searchHits)) updates.search_hits = body.searchHits.slice(0, 12);
    if (Array.isArray(body.attemptedSteps)) updates.attempted_steps = body.attemptedSteps.slice(0, 20);
    if (typeof body.whisperReadyMs === "number" && Number.isFinite(body.whisperReadyMs)) {
      updates.whisper_ready_ms = Math.max(0, Math.round(body.whisperReadyMs));
    }
    const status = asStatus(body.status);
    const feedback = asFeedback(body.feedback);
    if (status) updates.status = status;
    if (feedback) updates.feedback = feedback;
    if (status && status !== "active") updates.ended_at = new Date().toISOString();

    const { data, error: updateError } = await admin
      .from("kiosk_sessions")
      .update(updates)
      .eq("id", sessionId)
      .select("id, status, intent, urgency, feedback, location_id, building, language, requester_email, requester_name, ticket_id, ticket_url")
      .single();

    if (updateError || !data) {
      console.error("kiosk session update:", updateError);
      return NextResponse.json({ error: "Could not update session" }, { status: 500 });
    }

    await recordKioskEvent(admin, {
      sessionId,
      teamId,
      eventType: status ?? feedback ?? "updated",
      payload: omitSecrets(updates) as Record<string, unknown>,
    });

    return NextResponse.json({ session: data });
  } catch (err) {
    console.error("kiosk-session PATCH:", err);
    return NextResponse.json({ error: "Session request failed" }, { status: 500 });
  }
}
