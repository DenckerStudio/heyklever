import { NextRequest, NextResponse } from "next/server";
import { requireTeamAdmin } from "@/lib/kiosk/admin-auth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const teamId = req.nextUrl.searchParams.get("teamId")?.trim() ?? "";
  if (!teamId) return NextResponse.json({ error: "teamId is required" }, { status: 400 });
  const { supabase, error } = await requireTeamAdmin(teamId);
  if (error) return error;

  const { data, error: readError } = await supabase
    .from("kiosk_identity_settings")
    .select("entra_enabled, tenant_id, client_id, client_secret")
    .eq("team_id", teamId)
    .maybeSingle();

  if (readError) return NextResponse.json({ error: readError.message }, { status: 500 });
  return NextResponse.json({
    enabled: Boolean(data?.entra_enabled),
    tenantId: data?.tenant_id ?? "",
    clientId: data?.client_id ?? "",
    secretHint: data?.client_secret ? `••••${String(data.client_secret).slice(-4)}` : "",
  });
}

export async function PUT(req: NextRequest) {
  const body = await req.json();
  const teamId = String(body.teamId ?? "").trim();
  if (!teamId) return NextResponse.json({ error: "teamId is required" }, { status: 400 });
  const { supabase, error } = await requireTeamAdmin(teamId);
  if (error) return error;

  const { data: existing } = await supabase
    .from("kiosk_identity_settings")
    .select("client_secret")
    .eq("team_id", teamId)
    .maybeSingle();

  const incomingSecret = String(body.clientSecret ?? "").trim();
  const row = {
    team_id: teamId,
    entra_enabled: body.enabled === true,
    tenant_id: String(body.tenantId ?? "").trim() || null,
    client_id: String(body.clientId ?? "").trim() || null,
    client_secret: incomingSecret || existing?.client_secret || null,
    updated_at: new Date().toISOString(),
  };

  const { error: writeError } = await supabase.from("kiosk_identity_settings").upsert(row, { onConflict: "team_id" });
  if (writeError) return NextResponse.json({ error: writeError.message }, { status: 500 });

  return NextResponse.json({
    enabled: row.entra_enabled,
    tenantId: row.tenant_id ?? "",
    clientId: row.client_id ?? "",
    secretHint: row.client_secret ? `••••${String(row.client_secret).slice(-4)}` : "",
  });
}
