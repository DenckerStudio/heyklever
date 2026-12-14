import { createClient } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";
import { loadDeskKnowledgeSettings, resolveClientFileFilter } from "@/lib/knowledge/client-access";
import { mergeRunbooksAndSynthesis, synthesizeGuidesFromChunks } from "@/lib/kiosk/guide-synthesis";
import { parseGuideIntent } from "@/lib/kiosk/guides";
import { filterUsableKioskGuides } from "@/lib/kiosk/pick-guides";
import { loadPublishedKioskRunbooks } from "@/lib/kiosk/load-published-runbooks";
import { searchTeamChunksForSynthesis } from "@/lib/rag/live-vector-search";
import { getSupabaseSecretKey, secretSupabaseClientOptions } from "@/lib/supabase/keys";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const query = String(body.query ?? body.message ?? "").trim();
    const teamId = String(body.teamId ?? "").trim();
    const clientCode = String(body.clientCode ?? "").trim().toUpperCase();
    const language = body.language === "en" ? "en" : "no";
    const intent = parseGuideIntent(typeof body.intent === "string" ? body.intent : null);

    if (query.length < 3 || !teamId || !clientCode) {
      return NextResponse.json(
        { error: "query, teamId and clientCode are required" },
        { status: 400 },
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
      console.error("kiosk-guides client url lookup:", { message: error.message, teamId, clientCode });
      return NextResponse.json({ error: "Could not validate client URL" }, { status: 500 });
    }
    if (!clientUrl) {
      return NextResponse.json({ error: "Client URL not found" }, { status: 404 });
    }

    const settings = await loadDeskKnowledgeSettings(admin, teamId, clientCode);
    const allowedFileIds = await resolveClientFileFilter(admin, teamId, settings);

    const [chunks, runbooks] = await Promise.all([
      searchTeamChunksForSynthesis({
        teamId,
        query,
        visibility: "team",
        limit: 20,
        maxPerFile: 4,
        allowedFileIds,
      }),
      loadPublishedKioskRunbooks(admin, { teamId, language, intent }),
    ]);

    const synthesized = await synthesizeGuidesFromChunks({ query, language, chunks });
    const guides = filterUsableKioskGuides(mergeRunbooksAndSynthesis(runbooks, synthesized, 3));

    return NextResponse.json({ guides });
  } catch (err) {
    console.error("kiosk-guides error", {
      message: err instanceof Error ? err.message : "unknown",
    });
    return NextResponse.json({ error: "Kiosk guides failed" }, { status: 502 });
  }
}