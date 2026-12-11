import { NextRequest, NextResponse } from "next/server";
import { requireTeamAdmin } from "@/lib/kiosk/admin-auth";
import { PILOT_JIRA_FIELD_MAPPING } from "@/lib/kiosk/pilot";
import type { JiraFieldMapping } from "@/lib/kiosk/jira";

export const dynamic = "force-dynamic";

function cleanMapping(value: unknown): JiraFieldMapping {
  const source = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const read = (key: keyof JiraFieldMapping) => (typeof source[key] === "string" ? source[key].trim() : "");
  return {
    locationField: read("locationField"),
    kioskField: read("kioskField"),
    sessionField: read("sessionField"),
    languageField: read("languageField"),
    deflectionField: read("deflectionField"),
    intentField: read("intentField"),
  };
}

function publicConnection(row: {
  site_url: string;
  email: string;
  project_key: string;
  issue_type: string;
  field_mapping: JiraFieldMapping | null;
  status: string;
  api_token?: string;
}) {
  return {
    connected: true,
    siteUrl: row.site_url,
    email: row.email,
    projectKey: row.project_key,
    issueType: row.issue_type,
    fieldMapping: { ...PILOT_JIRA_FIELD_MAPPING, ...(row.field_mapping ?? {}) },
    status: row.status,
    tokenHint: row.api_token ? `••••${row.api_token.slice(-4)}` : "",
  };
}

export async function GET(req: NextRequest) {
  const teamId = req.nextUrl.searchParams.get("teamId")?.trim() ?? "";
  if (!teamId) return NextResponse.json({ error: "teamId is required" }, { status: 400 });
  const { supabase, error } = await requireTeamAdmin(teamId);
  if (error) return error;

  const { data, error: readError } = await supabase
    .from("kiosk_itsm_connections")
    .select("site_url, email, api_token, project_key, issue_type, field_mapping, status")
    .eq("team_id", teamId)
    .maybeSingle();

  if (readError) return NextResponse.json({ error: readError.message }, { status: 500 });
  if (!data) {
    return NextResponse.json({
      connected: false,
      issueType: "Service request",
      projectKey: "IT",
      fieldMapping: PILOT_JIRA_FIELD_MAPPING,
    });
  }
  return NextResponse.json(publicConnection(data));
}

export async function PUT(req: NextRequest) {
  const body = await req.json();
  const teamId = String(body.teamId ?? "").trim();
  if (!teamId) return NextResponse.json({ error: "teamId is required" }, { status: 400 });
  const { supabase, error } = await requireTeamAdmin(teamId);
  if (error) return error;

  const siteUrl = String(body.siteUrl ?? "").trim().replace(/\/$/, "");
  const email = String(body.email ?? "").trim();
  const projectKey = String(body.projectKey ?? "").trim().toUpperCase();
  const issueType = String(body.issueType ?? "Service request").trim() || "Service request";
  const apiToken = String(body.apiToken ?? "").trim();
  if (!siteUrl.startsWith("https://") || !email || !projectKey) {
    return NextResponse.json({ error: "siteUrl (https), email and projectKey are required" }, { status: 400 });
  }

  const { data: existing } = await supabase
    .from("kiosk_itsm_connections")
    .select("api_token")
    .eq("team_id", teamId)
    .maybeSingle();

  const token = apiToken || existing?.api_token;
  if (!token) return NextResponse.json({ error: "apiToken is required" }, { status: 400 });

  const row = {
    team_id: teamId,
    provider: "jira_sm",
    site_url: siteUrl,
    email,
    api_token: token,
    project_key: projectKey,
    issue_type: issueType,
    field_mapping: cleanMapping(body.fieldMapping),
    status: "connected",
    updated_at: new Date().toISOString(),
  };

  const { data, error: writeError } = await supabase
    .from("kiosk_itsm_connections")
    .upsert(row, { onConflict: "team_id" })
    .select("site_url, email, api_token, project_key, issue_type, field_mapping, status")
    .single();

  if (writeError || !data) return NextResponse.json({ error: writeError?.message ?? "Save failed" }, { status: 500 });
  return NextResponse.json(publicConnection(data));
}
