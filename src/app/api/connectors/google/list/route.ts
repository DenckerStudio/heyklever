import { NextRequest, NextResponse } from "next/server";
import { isTeamContext, requireTeamContext } from "@/lib/connectors/team-context";
import { getGoogleAccessToken, listGoogleFolders } from "@/lib/connectors/google";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function GET(req: NextRequest) {
  const ctx = await requireTeamContext(req);
  if (!isTeamContext(ctx)) return ctx;

  const folderId = req.nextUrl.searchParams.get("id") || "root";
  const token = await getGoogleAccessToken(createSupabaseAdminClient(), ctx.teamId);
  if (!token) {
    return NextResponse.json({ error: "Google Drive is not connected" }, { status: 400 });
  }

  try {
    const items = await listGoogleFolders(token, folderId);
    return NextResponse.json({ value: items });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to list Google Drive" },
      { status: 500 }
    );
  }
}
