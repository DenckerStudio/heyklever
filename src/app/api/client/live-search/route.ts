import { createClient } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";
import { resolveClientFileFilter } from "@/lib/knowledge/client-access";
import { retrieveKioskSolutions } from "@/lib/rag/kiosk-retrieve";
import { getSupabaseSecretKey, secretSupabaseClientOptions } from "@/lib/supabase/keys";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

interface ClientUrlSettings {
  fileAccessMode?: "all_public" | "selected_files" | "selected_sources";
  allowedFileIds?: string[];
  allowedBindingIds?: string[];
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const query = String(body.query ?? body.message ?? "").trim();
    const teamId = String(body.teamId ?? "").trim();
    const clientCode = String(body.clientCode ?? "").trim().toUpperCase();
    const language = body.language === "en" ? "en" : "no";
    const retry = body.retry === true || body.retry === "true";

    if (query.length < 8 || !teamId || !clientCode) {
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
      .select("id, settings")
      .eq("team_id", teamId)
      .eq("display_code", clientCode)
      .eq("is_active", true)
      .maybeSingle();

    if (error) {
      console.error("live-search client url lookup:", error);
      return NextResponse.json({ error: "Could not validate client URL" }, { status: 500 });
    }
    if (!clientUrl) {
      return NextResponse.json({ error: "Client URL not found" }, { status: 404 });
    }

    const settings = (clientUrl.settings ?? {}) as ClientUrlSettings;
    const allowedFileIds = await resolveClientFileFilter(admin, teamId, settings);
    const results = await retrieveKioskSolutions({
      admin,
      teamId,
      query,
      clientCode,
      allowedFileIds,
      language,
      retry,
    });

    return NextResponse.json({ results });
  } catch (err) {
    console.error("live-search error:", err);
    return NextResponse.json({ results: [], error: "Live search failed" }, { status: 200 });
  }
}
