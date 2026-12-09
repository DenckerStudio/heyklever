import { NextRequest, NextResponse } from "next/server";
import { isTeamContext, requireTeamContext } from "@/lib/connectors/team-context";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { CONNECTOR_PROVIDERS, providerLabel, type ConnectorProvider } from "@/lib/connectors/types";

export async function GET(req: NextRequest) {
  const ctx = await requireTeamContext(req);
  if (!isTeamContext(ctx)) return ctx;

  const { data: connectors, error } = await ctx.supabase
    .from("data_connectors")
    .select("*, data_connector_bindings(id, path_label, enabled, last_synced_at, visibility_scope)")
    .eq("team_id", ctx.teamId);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const { data: accounts } = await ctx.supabase
    .from("integration_accounts")
    .select("id, provider, status, provider_account_email")
    .eq("team_id", ctx.teamId)
    .in("provider", ["google_drive", "microsoft", "onedrive"]);

  const byProvider = new Map((connectors ?? []).map((row) => [row.provider as string, row]));

  const items = CONNECTOR_PROVIDERS.map((provider) => {
    const existing = byProvider.get(provider);
    const account = accounts?.find((a) =>
      provider === "microsoft"
        ? a.provider === "microsoft" || a.provider === "onedrive"
        : a.provider === provider
    );
    return {
      provider,
      label: providerLabel(provider),
      connector: existing ?? null,
      account: account
        ? {
            id: account.id,
            status: account.status,
            email: account.provider_account_email,
          }
        : null,
      connected: (existing?.status === "connected") || account?.status === "connected",
    };
  });

  return NextResponse.json({ connectors: items });
}

export async function POST(req: NextRequest) {
  const ctx = await requireTeamContext(req);
  if (!isTeamContext(ctx)) return ctx;
  const admin = createSupabaseAdminClient();

  const body = (await req.json()) as { provider?: ConnectorProvider };
  if (!body.provider) {
    return NextResponse.json({ error: "provider required" }, { status: 400 });
  }

  const { data, error } = await admin
    .from("data_connectors")
    .upsert(
      {
        team_id: ctx.teamId,
        provider: body.provider,
        status: "connecting",
        updated_at: new Date().toISOString(),
      },
      { onConflict: "team_id,provider" }
    )
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ connector: data });
}
