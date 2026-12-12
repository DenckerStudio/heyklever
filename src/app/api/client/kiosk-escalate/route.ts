import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { intentLabel, isKioskIntent } from "@/lib/kiosk/intents";
import { buildEscalationDescription, buildJiraIssueBody, jiraBrowseUrl, type JiraFieldMapping } from "@/lib/kiosk/jira";
import { loadActiveClientUrl, recordKioskEvent } from "@/lib/kiosk/server";

export const dynamic = "force-dynamic";

interface ItsmRow {
  site_url: string;
  email: string;
  api_token: string;
  project_key: string;
  issue_type: string;
  field_mapping: JiraFieldMapping | null;
}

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

    const { data: session, error: sessionError } = await admin
      .from("kiosk_sessions")
      .select("id, transcript, answer, intent, language, location_id, building, client_code, attempted_steps, requester_email, ticket_id, ticket_url")
      .eq("id", sessionId)
      .eq("team_id", teamId)
      .eq("client_url_id", clientUrl.id)
      .maybeSingle();

    if (sessionError) return NextResponse.json({ error: "Could not load session" }, { status: 500 });
    if (!session) return NextResponse.json({ error: "Session not found" }, { status: 404 });
    if (session.ticket_id && session.ticket_url) {
      return NextResponse.json({ ticketId: session.ticket_id, ticketUrl: session.ticket_url, alreadyCreated: true });
    }

    const { data: connection, error: connectionError } = await admin
      .from("kiosk_itsm_connections")
      .select("site_url, email, api_token, project_key, issue_type, field_mapping")
      .eq("team_id", teamId)
      .eq("provider", "jira_sm")
      .maybeSingle();

    if (connectionError) return NextResponse.json({ error: "Could not load Jira connection" }, { status: 500 });
    if (!connection) {
      return NextResponse.json({ error: "Jira Service Management is not connected" }, { status: 409 });
    }

    const itsm = connection as ItsmRow;
    const intent = isKioskIntent(String(session.intent ?? "")) ? String(session.intent) : "other";
    const typedIntent = isKioskIntent(intent) ? intent : "other";
    const language = session.language === "en" ? "en" : "no";
    const summary = `${intentLabel(typedIntent, language)}: ${String(session.transcript ?? "").replace(/\s+/g, " ").trim().slice(0, 140) || "Walk-up kiosk"}`;
    const descriptionText = buildEscalationDescription({
      locationId: String(session.location_id ?? ""),
      building: String(session.building ?? ""),
      clientCode: String(session.client_code ?? clientCode),
      sessionId,
      language,
      intent: typedIntent,
      deflectionAttempted: true,
      transcript: String(session.transcript ?? ""),
      answer: String(session.answer ?? ""),
      attemptedSteps: Array.isArray(session.attempted_steps) ? session.attempted_steps : [],
      requesterEmail: String(session.requester_email ?? ""),
    });

    const issueBody = buildJiraIssueBody({
      summary,
      descriptionText,
      projectKey: itsm.project_key,
      issueType: itsm.issue_type || "Service request",
      fieldMapping: itsm.field_mapping ?? {},
      values: {
        locationId: String(session.location_id ?? ""),
        clientCode: String(session.client_code ?? clientCode),
        sessionId,
        language,
        deflectionAttempted: "yes",
        intent: typedIntent,
      },
    });

    const site = itsm.site_url.replace(/\/$/, "");
    const response = await fetch(`${site}/rest/api/3/issue`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${itsm.email}:${itsm.api_token}`).toString("base64")}`,
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(issueBody),
    });

    if (!response.ok) {
      const detail = (await response.text()).slice(0, 500);
      await admin
        .from("kiosk_sessions")
        .update({ ticket_error: detail, updated_at: new Date().toISOString() })
        .eq("id", sessionId);
      await recordKioskEvent(admin, {
        sessionId,
        teamId,
        eventType: "escalate_failed",
        payload: { status: response.status },
      });
      return NextResponse.json({ error: "Jira did not accept the ticket", detail }, { status: 502 });
    }

    const created = (await response.json()) as { key?: string };
    const ticketId = created.key ?? "";
    const ticketUrl = ticketId ? jiraBrowseUrl(site, ticketId) : site;
    await admin
      .from("kiosk_sessions")
      .update({
        status: "escalated",
        feedback: "escalated",
        ticket_provider: "jira_sm",
        ticket_id: ticketId,
        ticket_url: ticketUrl,
        ticket_error: null,
        ended_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("id", sessionId);

    await recordKioskEvent(admin, {
      sessionId,
      teamId,
      eventType: "escalated",
      payload: { ticketId, ticketUrl },
    });

    return NextResponse.json({ ticketId, ticketUrl });
  } catch (err) {
    console.error("kiosk-escalate:", err);
    return NextResponse.json({ error: "Escalation failed" }, { status: 500 });
  }
}
