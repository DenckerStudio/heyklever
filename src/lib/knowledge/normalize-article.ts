import { generateText } from "ai";
import { openai } from "@ai-sdk/openai";
import { knowledgeNormalizeWebhookUrl } from "@/lib/n8n-urls";
import {
  coerceArticleMarkdown,
  parseArticleMarkdown,
  renderArticleMarkdown,
  type ArticleLanguage,
} from "@/lib/knowledge/article-schema";

const NORMALIZE_TIMEOUT_MS = 45_000;

export interface NormalizedArticle {
  markdown: string;
  title: string;
  qualityReport: Record<string, unknown>;
  executionId?: string;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function readMarkdown(payload: unknown): { markdown: string; title?: string; executionId?: string } | null {
  const root = Array.isArray(payload) ? payload[0] : payload;
  const record = asRecord(root);
  if (!record) {
    if (typeof root === "string" && root.includes("---")) return { markdown: root };
    return null;
  }
  const nested = asRecord(record.json) ?? asRecord(record.output) ?? record;
  const markdown = String(
    nested.markdown ?? nested.proposed_markdown ?? nested.text ?? nested.content ?? ""
  ).trim();
  if (!markdown) return null;
  const title = nested.title ? String(nested.title) : undefined;
  const executionId = nested.executionId ? String(nested.executionId) : undefined;
  return { markdown, title, executionId };
}

async function normalizeViaWebhook(input: {
  teamId: string;
  objectPath: string;
  fileName: string;
  extractedText: string;
  instruction?: string;
  currentMarkdown?: string;
  language: ArticleLanguage;
}): Promise<NormalizedArticle | null> {
  try {
    const response = await fetch(knowledgeNormalizeWebhookUrl(), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
      signal: AbortSignal.timeout(NORMALIZE_TIMEOUT_MS),
      cache: "no-store",
    });
    if (!response.ok) return null;
    const parsed = readMarkdown(await response.json());
    if (!parsed) return null;
    const validation = parseArticleMarkdown(coerceArticleMarkdown(parsed.markdown));
    if (!validation.article || validation.article.frontmatter.intent !== "how_to") return null;
    const markdown = renderArticleMarkdown({
      frontmatter: validation.article.frontmatter,
      sections: validation.article.sections,
    });
    return {
      markdown,
      title: validation.article.frontmatter.title || parsed.title || input.fileName,
      executionId: parsed.executionId,
      qualityReport: {
        source: "n8n",
        issues: validation.ok ? [] : validation.errors,
      },
    };
  } catch (error) {
    console.warn("knowledge normalize webhook failed:", error);
    return null;
  }
}

function articlePrompt(input: {
  fileName: string;
  extractedText: string;
  instruction?: string;
  currentMarkdown?: string;
  language: ArticleLanguage;
}): string {
  return `Skriv én kiosk-artikkel på ${input.language === "en" ? "engelsk" : "norsk"}.
Returner bare markdown med frontmatter og seksjonene Gjelder, Svar, Ikke dette og Kilder.
Ikke finn på steg som ikke støttes av kilden. Hvis kilden er tom, si det i Gjelder og la Svar være et kort utkast som må sjekkes.
Instruksjon: ${input.instruction?.trim() || "Lag en kort how-to med 2–6 steg."}

Fil: ${input.fileName}

Nåværende utkast:
${input.currentMarkdown?.slice(0, 8000) || "(ingen)"}

Kilde:
${input.extractedText.slice(0, 12000) || "(ingen tekst)"}`;
}

async function normalizeViaModel(input: {
  fileName: string;
  extractedText: string;
  instruction?: string;
  currentMarkdown?: string;
  language: ArticleLanguage;
}): Promise<NormalizedArticle | null> {
  if (!process.env.OPENAI_API_KEY?.trim()) return null;
  try {
    const result = await generateText({
      model: openai("gpt-5-nano"),
      system:
        "Du skriver kunnskapsartikler for en kiosk. Svar med kun markdown. Mal: title, intent: how_to, audience: kiosk, systems, aliases, language, visibility: public, deretter # tittel, ## Gjelder, ## Svar, ## Ikke dette, ## Kilder.",
      prompt: articlePrompt(input),
    });
    const markdown = result.text.trim();
    const validation = parseArticleMarkdown(markdown);
    if (!validation.article) return null;
    const normalized = validation.ok
      ? markdown
      : renderArticleMarkdown({
          frontmatter: validation.article.frontmatter,
          sections: validation.article.sections,
        });
    return {
      markdown: normalized,
      title: validation.article.frontmatter.title,
      qualityReport: {
        source: "openai",
        issues: validation.ok ? [] : validation.errors,
      },
    };
  } catch (error) {
    console.warn("knowledge normalize model failed:", error);
    return null;
  }
}

export async function normalizeKnowledgeArticle(input: {
  teamId: string;
  objectPath: string;
  fileName: string;
  extractedText: string;
  instruction?: string;
  currentMarkdown?: string;
  language?: ArticleLanguage;
  ollamaOnly?: boolean;
}): Promise<NormalizedArticle | null> {
  const language = input.language === "en" ? "en" : "no";
  const viaWebhook = await normalizeViaWebhook({ ...input, language });
  if (viaWebhook) return viaWebhook;
  if (input.ollamaOnly) return null;
  return normalizeViaModel({ ...input, language });
}
