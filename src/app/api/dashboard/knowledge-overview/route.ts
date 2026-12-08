import { NextResponse } from "next/server";
import { createSupabaseServerClient, getServerUser } from "@/lib/supabase/server";

export async function GET() {
  const user = await getServerUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const supabase = await createSupabaseServerClient();
  const { data: profile } = await supabase
    .from("profiles")
    .select("default_team_id")
    .eq("id", user.id)
    .maybeSingle();

  const { data: member } = await supabase
    .from("team_members")
    .select("team_id")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();

  const teamId = profile?.default_team_id || member?.team_id;
  if (!teamId) return NextResponse.json({ error: "No team" }, { status: 400 });

  const [{ data: connectors }, { data: bindings }, { count: pendingGaps }, { data: lastRun }] =
    await Promise.all([
      supabase
        .from("data_connectors")
        .select("id, provider, status, account_email, last_synced_at, last_error")
        .eq("team_id", teamId),
      supabase
        .from("data_connector_bindings")
        .select("id, enabled")
        .eq("team_id", teamId),
      supabase
        .from("content_recommendations")
        .select("id", { count: "exact", head: true })
        .eq("team_id", teamId)
        .eq("status", "pending"),
      supabase
        .from("data_connector_runs")
        .select("started_at, status, files_added, files_updated, files_failed")
        .eq("team_id", teamId)
        .order("started_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

  return NextResponse.json({
    teamId,
    connectors: connectors ?? [],
    bindingCount: bindings?.length ?? 0,
    enabledBindings: bindings?.filter((b) => b.enabled).length ?? 0,
    pendingGaps: pendingGaps ?? 0,
    lastRun: lastRun ?? null,
  });
}
