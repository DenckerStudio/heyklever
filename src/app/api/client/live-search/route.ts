import { createClient } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";
import { searchTeamVectors } from "@/lib/rag/live-vector-search";
import { loadDeskKnowledgeSettings, resolveClientFileFilter } from "@/lib/knowledge/client-access";
import { getSupabaseSecretKey, secretSupabaseClientOptions } from "@/lib/supabase/keys";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const query = String(body.query ?? body.message ?? "").trim();
    const teamId = String(body.teamId ?? "").trim();
    const clientCode = String(body.clientCode ?? "").trim().toUpperCase();

    if (query.length < 3 || !teamId || !clientCode) {
      return NextResponse.json(
        { error: "query, teamId and clientCode are required" },
        { status: 400 }
      );
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = getSupabaseSecretKey();
    if (!supabaseUrl || !serviceKey) {
      return NextResponse.json({ error: "Supabase is not configured" }, { status: 500 });
    }

    const admin = createClient(supabaseUrl, serviceKey, secretSupabaseClientOptions(serviceKey));
    const { data: clientUrl, error } = await admin
      .from("client_urls")
      .select("id")
      .eq("team_id", teamId)
      .eq("display_code", clientCode)
      .eq("is_active", true)
      .maybeSingle();

    if (error) {
      console.error("live-search client url lookup:", { message: error.message, teamId, clientCode });
      return NextResponse.json({ error: "Could not validate client URL" }, { status: 500 });
    }
    if (!clientUrl) {
      return NextResponse.json({ error: "Client URL not found" }, { status: 404 });
    }

    const settings = await loadDeskKnowledgeSettings(admin, teamId, clientCode);
    const allowedFileIds = await resolveClientFileFilter(admin, teamId, settings);

    const results = await searchTeamVectors({
      teamId,
      query,
      visibility: "team",
      limit: 4,
      allowedFileIds,
    });

    return NextResponse.json({ results });
  } catch (err) {
    console.error("live-search error", {
      message: err instanceof Error ? err.message : "unknown",
    });
    return NextResponse.json({ error: "Live search failed" }, { status: 502 });
  }
}
