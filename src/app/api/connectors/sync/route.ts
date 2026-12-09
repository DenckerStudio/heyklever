import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isTeamContext, requireTeamContext } from "@/lib/connectors/team-context";
import { syncBinding, syncConnector, syncTeam } from "@/lib/connectors/sync";

function cronAuthorized(req: NextRequest): boolean {
  const secret =
    process.env.CONNECTOR_SYNC_SECRET ||
    process.env.METERING_WEBHOOK_SECRET ||
    process.env.N8N_API_KEY;
  if (!secret) return false;
  const header = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  const alt = req.headers.get("x-webhook-secret");
  return header === secret || alt === secret;
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as {
    teamId?: string;
    connectorId?: string;
    bindingId?: string;
  };

  if (cronAuthorized(req)) {
    const admin = createSupabaseAdminClient();
    if (body.bindingId) {
      const result = await syncBinding(admin, body.bindingId);
      return NextResponse.json({ ok: !result.error, result });
    }
    if (body.connectorId) {
      const result = await syncConnector(admin, body.connectorId);
      return NextResponse.json({ ok: !result.error, result });
    }
    if (body.teamId) {
      const result = await syncTeam(admin, body.teamId);
      return NextResponse.json({ ok: !result.error, result });
    }

    const { data: bindings } = await admin
      .from("data_connector_bindings")
      .select("id")
      .eq("enabled", true)
      .limit(50);
    const results = [];
    for (const row of bindings ?? []) {
      results.push(await syncBinding(admin, row.id as string));
    }
    return NextResponse.json({ ok: true, results });
  }

  const ctx = await requireTeamContext(req);
  if (!isTeamContext(ctx)) return ctx;
  const admin = createSupabaseAdminClient();

  if (body.bindingId) {
    const result = await syncBinding(admin, body.bindingId);
    return NextResponse.json({ ok: !result.error, result });
  }
  if (body.connectorId) {
    const result = await syncConnector(admin, body.connectorId);
    return NextResponse.json({ ok: !result.error, result });
  }
  const result = await syncTeam(admin, ctx.teamId);
  return NextResponse.json({ ok: !result.error, result });
}
