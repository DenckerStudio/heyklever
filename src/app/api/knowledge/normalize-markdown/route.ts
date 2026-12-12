import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { requireTeamMember } from "@/lib/kiosk/admin-auth";
import { extractGeneratedDocument, extractMarkdownTitle } from "@/lib/knowledge/extract-generated-document";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const MAX_BYTES = 20 * 1024 * 1024;
const ALLOWED_EXTENSIONS = new Set(["pdf", "docx", "doc", "txt", "md"]);

function fileExtension(name: string): string {
  const parts = name.toLowerCase().split(".");
  return parts.length > 1 ? parts[parts.length - 1] : "";
}

export async function POST(req: NextRequest) {
  try {
    const contentType = req.headers.get("content-type") || "";
    if (!contentType.includes("multipart/form-data")) {
      return NextResponse.json({ error: "Upload the document as multipart form data" }, { status: 400 });
    }

    const formData = await req.formData();
    const file = formData.get("file");
    const language = String(formData.get("language") || "en");
    const runbookMode = String(formData.get("runbookMode") || "false") === "true";

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "A document file is required" }, { status: 400 });
    }

    const extension = fileExtension(file.name);
    if (!ALLOWED_EXTENSIONS.has(extension)) {
      return NextResponse.json(
        { error: "Upload a PDF, Word, text, or Markdown file" },
        { status: 400 }
      );
    }

    if (file.size > MAX_BYTES) {
      return NextResponse.json({ error: "File must be 20 MB or smaller" }, { status: 400 });
    }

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

    const webhookUrl = process.env.N8N_DOCUMENT_TO_MARKDOWN_WEBHOOK_URL;
    if (!webhookUrl) {
      return NextResponse.json(
        { error: "Document to Markdown is not configured. Set N8N_DOCUMENT_TO_MARKDOWN_WEBHOOK_URL." },
        { status: 503 }
      );
    }

    const n8nFormData = new FormData();
    n8nFormData.append("teamId", teamId);
    n8nFormData.append("userId", user.id);
    n8nFormData.append("fileName", file.name);
    n8nFormData.append("language", language === "no" ? "no" : "en");
    n8nFormData.append("mode", "normalize");
    n8nFormData.append("runbookMode", runbookMode ? "true" : "false");
    n8nFormData.append("file", file, file.name);

    const n8nRes = await fetch(webhookUrl, {
      method: "POST",
      body: n8nFormData,
    });

    if (!n8nRes.ok) {
      const errorText = await n8nRes.text();
      console.error("normalize-markdown n8n error:", n8nRes.status, errorText);
      return NextResponse.json(
        { error: "Could not rewrite the document. Try again in a moment." },
        { status: 502 }
      );
    }

    const result: unknown = await n8nRes.json();
    const document = extractGeneratedDocument(result).trim();
    if (!document) {
      return NextResponse.json(
        { error: "The workflow returned empty Markdown" },
        { status: 502 }
      );
    }

    const title = extractMarkdownTitle(document);
    const { data: saved, error: insertError } = await supabase
      .from("generated_outputs")
      .insert({
        team_id: teamId,
        title,
        output_type: "markdown-normalize",
        content: document,
        status: "draft",
        metadata: {
          source_file: file.name,
          mode: runbookMode ? "runbook" : "normalize",
        },
        created_by: user.id,
      })
      .select("id")
      .single();

    if (insertError) {
      console.error("Failed to save prepared markdown draft:", insertError);
    }

    return NextResponse.json({
      success: true,
      document,
      outputId: saved?.id ?? null,
    });
  } catch (err) {
    console.error("normalize-markdown error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
