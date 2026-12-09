import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { googleOAuthClient } from "@/lib/connectors/google";
import { ensureDataConnector } from "@/lib/connectors/ensure";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function GET(req: NextRequest) {
  try {
    const url = new URL(req.url);
    const code = url.searchParams.get("code");
    const state = url.searchParams.get("state");
    const error = url.searchParams.get("error");

    if (error) {
      return NextResponse.redirect(
        new URL(`/dashboard/knowledge?error=${encodeURIComponent(error)}`, req.url)
      );
    }
    if (!code || !state) {
      return NextResponse.json({ error: "Missing code or state" }, { status: 400 });
    }

    const teamId = state;
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.redirect(new URL("/signin?error=auth_required", req.url));
    }

    const { data: member } = await supabase
      .from("team_members")
      .select("role")
      .eq("team_id", teamId)
      .eq("user_id", user.id)
      .single();

    if (!member) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const admin = createSupabaseAdminClient();
    const { data: account } = await admin
      .from("integration_accounts")
      .select("*")
      .eq("team_id", teamId)
      .eq("provider", "google_drive")
      .single();

    const env = googleOAuthClient();
    const clientId = (account?.client_id as string | null) || env?.clientId;
    const clientSecret = (account?.client_secret as string | null) || env?.clientSecret;
    if (!clientId || !clientSecret) {
      return NextResponse.json({ error: "Google credentials not found" }, { status: 404 });
    }

    const redirectUri = `${new URL(req.url).origin}/api/integrations/google/callback`;
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        code,
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
      }),
    });

    if (!tokenRes.ok) {
      const details = await tokenRes.text();
      return NextResponse.json({ error: "Failed to exchange token", details }, { status: 400 });
    }

    const tokens = (await tokenRes.json()) as {
      access_token: string;
      refresh_token?: string;
      expires_in: number;
      scope?: string;
    };

    let email: string | null = null;
    try {
      const profileRes = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
        headers: { Authorization: `Bearer ${tokens.access_token}` },
      });
      if (profileRes.ok) {
        const profile = (await profileRes.json()) as { email?: string };
        email = profile.email ?? null;
      }
    } catch (profileError) {
      console.error("Google profile fetch failed", profileError);
    }

    const expiresAt = new Date(Date.now() + tokens.expires_in * 1000).toISOString();
    const { data: saved, error: saveError } = await admin
      .from("integration_accounts")
      .upsert(
        {
          team_id: teamId,
          provider: "google_drive",
          client_id: clientId,
          client_secret: clientSecret,
          access_token: tokens.access_token,
          refresh_token: tokens.refresh_token || account?.refresh_token,
          expires_at: expiresAt,
          scope: tokens.scope,
          status: "connected",
          provider_account_email: email,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "team_id,provider" }
      )
      .select("id")
      .single();

    if (saveError || !saved) {
      return NextResponse.json({ error: saveError?.message || "Failed to save account" }, { status: 500 });
    }

    await ensureDataConnector(admin, {
      teamId,
      provider: "google_drive",
      integrationAccountId: saved.id,
      accountEmail: email,
      status: "connected",
    });

    return NextResponse.redirect(new URL("/dashboard/knowledge?connected=google_drive", req.url));
  } catch (error) {
    console.error("Google callback error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
