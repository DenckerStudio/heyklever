import { NextRequest, NextResponse } from "next/server";
import { isTeamContext, requireTeamContext } from "@/lib/connectors/team-context";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isConnectorProvider, type BindingSyncMode, type VisibilityScope } from "@/lib/connectors/types";
import { syncBinding } from "@/lib/connectors/sync";
import { getGoogleAccessToken, watchGoogleFolder } from "@/lib/connectors/google";

export async function GET(req: NextRequest) {
  const ctx = await requireTeamContext(req);
  if (!isTeamContext(ctx)) return ctx;

  const { data, error } = await ctx.supabase
    .from("data_connector_bindings")
    .select("*, data_connectors(provider, account_email, status)")
    .eq("team_id", ctx.teamId)
    .order("created_at", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ bindings: data ?? [] });
}

export async function POST(req: NextRequest) {
  const ctx = await requireTeamContext(req);
  if (!isTeamContext(ctx)) return ctx;
  const admin = createSupabaseAdminClient();

  const body = (await req.json()) as {
    connectorId?: string;
    provider?: string;
    externalId?: string;
    driveId?: string | null;
    pathLabel?: string;
    syncMode?: BindingSyncMode;
    visibilityScope?: VisibilityScope;
    syncNow?: boolean;
  };

  if (!body.connectorId || !body.externalId || !body.pathLabel) {
    return NextResponse.json({ error: "connectorId, externalId and pathLabel are required" }, { status: 400 });
  }

  const { data: connector } = await admin
    .from("data_connectors")
    .select("id, provider, team_id, status")
    .eq("id", body.connectorId)
    .eq("team_id", ctx.teamId)
    .maybeSingle();

  if (!connector) {
    return NextResponse.json({ error: "Connector not found" }, { status: 404 });
  }
  if (!isConnectorProvider(connector.provider as string)) {
    return NextResponse.json({ error: "Unsupported provider" }, { status: 400 });
  }

  const { data, error } = await admin
    .from("data_connector_bindings")
    .insert({
      connector_id: connector.id,
      team_id: ctx.teamId,
      provider: connector.provider,
      external_id: body.externalId,
      drive_id: body.driveId ?? null,
      path_label: body.pathLabel,
      sync_mode: body.syncMode ?? "mirror",
      visibility_scope: body.visibilityScope ?? "internal",
      enabled: true,
    })
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  if (connector.provider === "google_drive") {
    try {
      const token = await getGoogleAccessToken(admin, ctx.teamId);
      const origin = process.env.NEXT_PUBLIC_APP_URL || process.env.NEXT_PUBLIC_SITE_URL || new URL(req.url).origin;
      if (token) {
        const watch = await watchGoogleFolder(
          token,
          body.externalId,
          `${origin.replace(/\/$/, "")}/api/connectors/google/notifications`,
          `binding-${data.id}`,
          data.id
        );
        if (watch) {
          await admin
            .from("data_connector_bindings")
            .update({
              notification_channel_id: watch.id,
              notification_resource_id: watch.resourceId,
              notification_expiration: watch.expiration,
            })
            .eq("id", data.id);
        }
      }
    } catch (watchError) {
      console.warn("Google Drive watch setup failed:", watchError);
    }
  }

  let sync = null;
  if (body.syncNow !== false) {
    sync = await syncBinding(admin, data.id);
  }

  return NextResponse.json({ binding: data, sync });
}
