import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { startDeviceCode } from "@/lib/kiosk/entra";
import { loadActiveClientUrl, recordKioskEvent } from "@/lib/kiosk/server";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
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

    const { data: session } = await admin
      .from("kiosk_sessions")
      .select("id")
      .eq("id", sessionId)
      .eq("team_id", teamId)
      .eq("client_url_id", clientUrl.id)
      .maybeSingle();
    if (!session) return NextResponse.json({ error: "Session not found" }, { status: 404 });

    const { data: settings } = await admin
      .from("kiosk_identity_settings")
      .select("entra_enabled, tenant_id, client_id")
      .eq("team_id", teamId)
      .maybeSingle();

    if (!settings?.entra_enabled) {
      return NextResponse.json({ error: "Work-account sign-in is not enabled" }, { status: 409 });
    }

    const tenantId = String(settings.tenant_id || process.env.AZURE_AD_TENANT_ID || "").trim();
    const clientId = String(settings.client_id || process.env.MICROSOFT_CLIENT_ID || process.env.AZURE_AD_CLIENT_ID || "").trim();
    if (!tenantId || !clientId) {
      return NextResponse.json({ error: "Entra tenant and client id are required" }, { status: 409 });
    }

    const started = await startDeviceCode({ tenantId, clientId });
    if (!started.deviceCode) return NextResponse.json({ error: "Device code was empty" }, { status: 502 });

    const expiresAt = new Date(Date.now() + started.expiresIn * 1000).toISOString();
    await admin
      .from("kiosk_sessions")
      .update({
        entra_device_code: started.deviceCode,
        entra_expires_at: expiresAt,
        updated_at: new Date().toISOString(),
      })
      .eq("id", sessionId);

    await recordKioskEvent(admin, {
      sessionId,
      teamId,
      eventType: "identity_started",
      payload: { expiresAt },
    });

    return NextResponse.json({
      userCode: started.userCode,
      verificationUri: started.verificationUri,
      expiresIn: started.expiresIn,
      interval: started.interval,
      message: started.message,
    });
  } catch (err) {
    console.error("entra device:", err);
    const message = err instanceof Error ? err.message : "Device code failed";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
