import { extractGeneratedDocument, extractMarkdownTitle } from "@/lib/knowledge/extract-generated-document";
import { detectUploadQualityIssues } from "@/lib/knowledge/library-status";

const ALLOWED_EXTENSIONS = new Set(["pdf", "docx", "doc", "txt", "md", "markdown"]);
const MAX_BYTES = 20 * 1024 * 1024;

export class NormalizeDocumentError extends Error {
  constructor(
    message: string,
    public status: number
  ) {
    super(message);
    this.name = "NormalizeDocumentError";
  }
}

export function fileExtension(name: string): string {
  const parts = name.toLowerCase().split(".");
  return parts.length > 1 ? parts[parts.length - 1] : "";
}

export function assertNormalizableFile(file: File): void {
  const extension = fileExtension(file.name);
  if (!ALLOWED_EXTENSIONS.has(extension)) {
    throw new NormalizeDocumentError("Upload a PDF, Word, text, or Markdown file", 400);
  }
  if (file.size > MAX_BYTES) {
    throw new NormalizeDocumentError("File must be 20 MB or smaller", 400);
  }
}

export async function normalizeUploadedFile(input: {
  file: File;
  teamId: string;
  userId: string;
  language?: string;
}): Promise<{ document: string; title: string; issues: string[] }> {
  const webhookUrl = process.env.N8N_DOCUMENT_TO_MARKDOWN_WEBHOOK_URL;
  if (!webhookUrl) {
    throw new NormalizeDocumentError(
      "Document to Markdown is not configured. Set N8N_DOCUMENT_TO_MARKDOWN_WEBHOOK_URL.",
      503
    );
  }

  const n8nFormData = new FormData();
  n8nFormData.append("teamId", input.teamId);
  n8nFormData.append("userId", input.userId);
  n8nFormData.append("fileName", input.file.name);
  n8nFormData.append("language", input.language === "no" ? "no" : "en");
  n8nFormData.append("mode", "normalize");
  n8nFormData.append("runbookMode", "false");
  n8nFormData.append("file", input.file, input.file.name);

  const n8nRes = await fetch(webhookUrl, {
    method: "POST",
    body: n8nFormData,
  });

  if (!n8nRes.ok) {
    const errorText = await n8nRes.text();
    console.error("normalize-markdown n8n error:", n8nRes.status, errorText);
    throw new NormalizeDocumentError(
      "Could not rewrite the document. Try again in a moment.",
      502
    );
  }

  const result: unknown = await n8nRes.json();
  const document = extractGeneratedDocument(result).trim();
  if (!document) {
    throw new NormalizeDocumentError(
      "No text could be extracted. Paste the source as Markdown and save it yourself.",
      422
    );
  }

  return {
    document,
    title: extractMarkdownTitle(document),
    issues: detectUploadQualityIssues(document),
  };
}