import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { flattenLegacyTeamStorage } from "@/lib/storage/flatten-legacy";
import { getTeamStorageContext } from "@/lib/storage/team-storage";

export const dynamic = "force-dynamic";

export async function POST() {
  const supabase = await createSupabaseServerClient();
  const { data: session } = await supabase.auth.getUser();
  if (!session.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const cookieStore = await cookies();
  const teamId = cookieStore.get("team_id")?.value || "";
  if (!teamId) {
    return NextResponse.json({ error: "No team context" }, { status: 400 });
  }

  const { data: member } = await supabase
    .from("team_members")
    .select("role")
    .eq("team_id", teamId)
    .eq("user_id", session.user.id)
    .maybeSingle();

  if (!member || (member.role !== "owner" && member.role !== "admin")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const ctx = await getTeamStorageContext(teamId);
  if (!ctx) {
    return NextResponse.json({ error: "Team storage is not configured" }, { status: 404 });
  }

  const result = await flattenLegacyTeamStorage(ctx);
  return NextResponse.json({ success: true, ...result });
}
