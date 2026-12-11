import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { pollDeviceCode } from "@/lib/kiosk/entra";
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
      .select("id, entra_device_code, entra_expires_at, requester_email, requester_name")
      .eq("id", sessionId)
      .eq("team_id", teamId)
      .eq("client_url_id", clientUrl.id)
      .maybeSingle();
    if (!session) return NextResponse.json({ error: "Session not found" }, { status: 404 });

    if (session.requester_email) {
      return NextResponse.json({
        status: "ready",
        requester: { email: session.requester_email, name: session.requester_name ?? "" },
      });
    }

    if (!session.entra_device_code) {
      return NextResponse.json({ status: "error", message: "Sign-in has not started" }, { status: 409 });
    }
    if (session.entra_expires_at && Date.parse(session.entra_expires_at) < Date.now()) {
      return NextResponse.json({ status: "error", message: "Sign-in code expired" });
    }

    const { data: settings } = await admin
      .from("kiosk_identity_settings")
      .select("tenant_id, client_id, client_secret")
      .eq("team_id", teamId)
      .maybeSingle();

    const tenantId = String(settings?.tenant_id || process.env.AZURE_AD_TENANT_ID || "").trim();
    const clientId = String(settings?.client_id || process.env.MICROSOFT_CLIENT_ID || process.env.AZURE_AD_CLIENT_ID || "").trim();
    const clientSecret = String(settings?.client_secret || process.env.MICROSOFT_CLIENT_SECRET || process.env.AZURE_AD_CLIENT_SECRET || "").trim();
    if (!tenantId || !clientId) {
      return NextResponse.json({ status: "error", message: "Entra is not configured" }, { status: 409 });
    }

    const polled = await pollDeviceCode({
      tenantId,
      clientId,
      clientSecret: clientSecret || undefined,
      deviceCode: session.entra_device_code,
    });

    if (polled.status === "ready" && polled.profile) {
      await admin
        .from("kiosk_sessions")
        .update({
          requester_email: polled.profile.email,
          requester_name: polled.profile.name,
          entra_oid: polled.profile.oid,
          entra_device_code: null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", sessionId);
      await recordKioskEvent(admin, {
        sessionId,
        teamId,
        eventType: "identity_ready",
        payload: { email: polled.profile.email },
      });
      return NextResponse.json({
        status: "ready",
        requester: { email: polled.profile.email, name: polled.profile.name },
      });
    }

    return NextResponse.json({ status: polled.status, message: polled.message, interval: polled.interval });
  } catch (err) {
    console.error("entra poll:", err);
    return NextResponse.json({ status: "error", message: "Sign-in poll failed" }, { status: 502 });
  }
}
