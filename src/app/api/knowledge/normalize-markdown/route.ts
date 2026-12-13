import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { requireTeamMember } from "@/lib/kiosk/admin-auth";
import {
  assertNormalizableFile,
  NormalizeDocumentError,
  normalizeUploadedFile,
} from "@/lib/knowledge/normalize-document";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST(req: NextRequest) {
  try {
    const contentType = req.headers.get("content-type") || "";
    if (!contentType.includes("multipart/form-data")) {
      return NextResponse.json({ error: "Upload the document as multipart form data" }, { status: 400 });
    }

    const formData = await req.formData();
    const file = formData.get("file");
    const language = String(formData.get("language") || "en");

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "A document file is required" }, { status: 400 });
    }

    assertNormalizableFile(file);

    const cookieStore = await cookies();
    const teamId = String(formData.get("teamId") || cookieStore.get("team_id")?.value || "");
    if (!teamId) {
      return NextResponse.json({ error: "No team context found" }, { status: 401 });
    }

    const { supabase, error } = await requireTeamMember(teamId);
    if (error) return error;

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { document, title, issues } = await normalizeUploadedFile({
      file,
      teamId,
      userId: user.id,
      language,
    });

    return NextResponse.json({
      success: true,
      document,
      title,
      issues,
    });
  } catch (err) {
    if (err instanceof NormalizeDocumentError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("normalize-markdown error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}