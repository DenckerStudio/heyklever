import { createClient } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";
import { resolveClientFileFilter } from "@/lib/knowledge/client-access";
import { findPopularSolutions } from "@/lib/rag/popular-solutions";
import { getSupabaseSecretKey, secretSupabaseClientOptions } from "@/lib/supabase/keys";

export const dynamic = "force-dynamic";

interface ClientUrlSettings {
  fileAccessMode?: "all_public" | "selected_files" | "selected_sources";
  allowedFileIds?: string[];
  allowedBindingIds?: string[];
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const teamId = String(body.teamId ?? "").trim();
    const clientCode = String(body.clientCode ?? "").trim().toUpperCase();
    const language = String(body.language ?? "no").trim() || "no";

    if (!teamId || !clientCode) {
      return NextResponse.json({ error: "teamId and clientCode are required" }, { status: 400 });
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
      console.error("popular-solutions client url lookup:", error);
      return NextResponse.json({ error: "Could not validate client URL" }, { status: 500 });
    }
    if (!clientUrl) {
      return NextResponse.json({ error: "Client URL not found" }, { status: 404 });
    }

    const settings = (clientUrl.settings ?? {}) as ClientUrlSettings;
    const allowedFileIds = await resolveClientFileFilter(admin, teamId, settings);
    const results = await findPopularSolutions({
      admin,
      teamId,
      language,
      allowedFileIds,
      clientCode,
    });

    return NextResponse.json({ results });
  } catch (err) {
    console.error("popular-solutions error:", err);
    return NextResponse.json({ error: "Popular solutions failed" }, { status: 502 });
  }
}
