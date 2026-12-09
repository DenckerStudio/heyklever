import { NextRequest, NextResponse } from "next/server";
import { isTeamContext, requireTeamContext } from "@/lib/connectors/team-context";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { googleOAuthClient } from "@/lib/connectors/google";
import { microsoftOAuthClient } from "@/lib/connectors/microsoft-sync";
import { isConnectorProvider } from "@/lib/connectors/types";

export async function GET() {
  return NextResponse.json({
    google: Boolean(googleOAuthClient()),
    microsoft: Boolean(microsoftOAuthClient()),
  });
}

export async function POST(req: NextRequest) {
  const ctx = await requireTeamContext(req);
  if (!isTeamContext(ctx)) return ctx;
  const admin = createSupabaseAdminClient();

  const body = (await req.json()) as {
    provider?: string;
    clientId?: string;
    clientSecret?: string;
  };
  if (!body.provider || !isConnectorProvider(body.provider)) {
    return NextResponse.json({ error: "Unsupported provider" }, { status: 400 });
  }

  const origin = new URL(req.url).origin;

  if (body.provider === "google_drive") {
    const env = googleOAuthClient();
    const clientId = body.clientId || env?.clientId;
    const clientSecret = body.clientSecret || env?.clientSecret;
    if (!clientId || !clientSecret) {
      return NextResponse.json(
        { error: "Google Drive is not configured. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET." },
        { status: 400 }
      );
    }

    const { error: upsertErr } = await admin.from("integration_accounts").upsert(
      {
        team_id: ctx.teamId,
        provider: "google_drive",
        client_id: clientId,
        client_secret: clientSecret,
        status: "connecting",
        updated_at: new Date().toISOString(),
      },
      { onConflict: "team_id,provider" }
    );
    if (upsertErr) return NextResponse.json({ error: upsertErr.message }, { status: 500 });

    await admin.from("data_connectors").upsert(
      {
        team_id: ctx.teamId,
        provider: "google_drive",
        status: "connecting",
        updated_at: new Date().toISOString(),
      },
      { onConflict: "team_id,provider" }
    );

    const redirectUri = `${origin}/api/integrations/google/callback`;
    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: "code",
      access_type: "offline",
      prompt: "consent",
      scope: [
        "https://www.googleapis.com/auth/drive.readonly",
        "https://www.googleapis.com/auth/userinfo.email",
        "https://www.googleapis.com/auth/userinfo.profile",
      ].join(" "),
      state: ctx.teamId,
    });
    return NextResponse.json({
      authUrl: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
    });
  }

  const env = microsoftOAuthClient();
  const clientId = body.clientId || env?.clientId;
  const clientSecret = body.clientSecret || env?.clientSecret;
  if (!clientId || !clientSecret) {
    return NextResponse.json(
      { error: "Microsoft credentials required. Provide an Azure app or set MICROSOFT_CLIENT_ID." },
      { status: 400 }
    );
  }

  const redirectUri = `${origin}/api/integrations/microsoft/callback`;
  const { error: upsertErr } = await admin.from("integration_accounts").upsert(
    {
      team_id: ctx.teamId,
      provider: "microsoft",
      client_id: clientId,
      client_secret: clientSecret,
      status: "connecting",
      updated_at: new Date().toISOString(),
    },
    { onConflict: "team_id,provider" }
  );
  if (upsertErr) return NextResponse.json({ error: upsertErr.message }, { status: 500 });

  await admin.from("data_connectors").upsert(
    {
      team_id: ctx.teamId,
      provider: "microsoft",
      status: "connecting",
      updated_at: new Date().toISOString(),
    },
    { onConflict: "team_id,provider" }
  );

  const scopes = [
    "Files.Read.All",
    "Sites.Read.All",
    "User.Read",
    "Channel.ReadBasic.All",
    "offline_access",
  ].join(" ");
  const params = new URLSearchParams({
    client_id: clientId,
    response_type: "code",
    redirect_uri: redirectUri,
    response_mode: "query",
    scope: scopes,
    state: ctx.teamId,
  });

  return NextResponse.json({
    authUrl: `https://login.microsoftonline.com/common/oauth2/v2.0/authorize?${params.toString()}`,
    usesPlatformCredentials: Boolean(env && !body.clientId),
  });
}
