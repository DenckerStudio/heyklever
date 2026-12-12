import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { loadActiveClientUrl, settingString } from "@/lib/kiosk/server";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const teamId = String(body.teamId ?? "").trim();
    const clientCode = String(body.clientCode ?? "").trim().toUpperCase();
    if (!teamId || !clientCode) {
      return NextResponse.json({ error: "teamId and clientCode are required" }, { status: 400 });
    }

    const admin = createSupabaseAdminClient();
    const { clientUrl, error } = await loadActiveClientUrl(admin, teamId, clientCode);
    if (error) return NextResponse.json({ error: "Could not validate client URL" }, { status: 500 });
    if (!clientUrl) return NextResponse.json({ error: "Client URL not found" }, { status: 404 });

    const whisperReadyMs =
      typeof body.whisperReadyMs === "number" && Number.isFinite(body.whisperReadyMs)
        ? Math.max(0, Math.round(body.whisperReadyMs))
        : null;

    const { error: upsertError } = await admin.from("kiosk_heartbeats").upsert(
      {
        client_url_id: clientUrl.id,
        team_id: teamId,
        client_code: clientUrl.display_code,
        location_id: settingString(clientUrl.settings, "locationId") || null,
        whisper_ready: body.whisperReady === true,
        whisper_ready_ms: whisperReadyMs,
        last_error: typeof body.lastError === "string" ? body.lastError.slice(0, 300) : null,
        last_seen_at: new Date().toISOString(),
      },
      { onConflict: "client_url_id" },
    );

    if (upsertError) {
      console.error("kiosk heartbeat:", upsertError);
      return NextResponse.json({ error: "Could not record heartbeat" }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("kiosk-heartbeat:", err);
    return NextResponse.json({ error: "Heartbeat failed" }, { status: 500 });
  }
}
