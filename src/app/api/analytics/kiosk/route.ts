import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { requireTeamMember } from "@/lib/kiosk/admin-auth";
import { heartbeatHealth, summarizeKioskSessions, type KioskHeartbeatMetric, type KioskSessionMetric } from "@/lib/kiosk/metrics";

export const dynamic = "force-dynamic";

export async function GET() {
  const cookieStore = await cookies();
  const teamId = cookieStore.get("team_id")?.value ?? "";
  if (!teamId) return NextResponse.json({ error: "Team ID required" }, { status: 400 });
  const { supabase, error } = await requireTeamMember(teamId);
  if (error) return error;

  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const [sessionsResult, heartbeatsResult] = await Promise.all([
    supabase
      .from("kiosk_sessions")
      .select("status, feedback, intent, location_id, ticket_id, started_at, ended_at")
      .eq("team_id", teamId)
      .gte("started_at", since)
      .order("started_at", { ascending: false })
      .limit(1000),
    supabase
      .from("kiosk_heartbeats")
      .select("client_code, location_id, whisper_ready, whisper_ready_ms, last_error, last_seen_at")
      .eq("team_id", teamId),
  ]);

  if (sessionsResult.error) return NextResponse.json({ error: sessionsResult.error.message }, { status: 500 });
  if (heartbeatsResult.error) return NextResponse.json({ error: heartbeatsResult.error.message }, { status: 500 });

  const sessions = (sessionsResult.data ?? []) as KioskSessionMetric[];
  const heartbeats = (heartbeatsResult.data ?? []) as KioskHeartbeatMetric[];
  return NextResponse.json({
    windowDays: 30,
    metrics: summarizeKioskSessions(sessions),
    kiosks: heartbeatHealth(heartbeats),
  });
}
