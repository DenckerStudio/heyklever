import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { SupabaseClient, User } from "@supabase/supabase-js";

export interface TeamRequestContext {
  supabase: SupabaseClient;
  user: User;
  teamId: string;
  role: string;
}

export async function requireTeamContext(
  req: NextRequest,
  options: { admin?: boolean } = {}
): Promise<TeamRequestContext | NextResponse> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const bodyTeamId = await peekTeamId(req);
  const teamId =
    bodyTeamId ||
    req.cookies.get("team_id")?.value ||
    req.nextUrl.searchParams.get("teamId") ||
    "";

  if (!teamId) {
    return NextResponse.json({ error: "No team selected" }, { status: 400 });
  }

  const { data: member } = await supabase
    .from("team_members")
    .select("role")
    .eq("team_id", teamId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!member) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  if (options.admin && member.role !== "owner" && member.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  return { supabase, user, teamId, role: member.role };
}

export function isTeamContext(value: TeamRequestContext | NextResponse): value is TeamRequestContext {
  return !(value instanceof NextResponse);
}

async function peekTeamId(req: NextRequest): Promise<string | null> {
  if (req.method === "GET" || req.method === "HEAD") return null;
  try {
    const clone = req.clone();
    const body = (await clone.json()) as { teamId?: string };
    return typeof body?.teamId === "string" ? body.teamId : null;
  } catch {
    return null;
  }
}
