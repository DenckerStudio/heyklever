export type DocIntent = "how_to" | "reference";
export type ArticleAudience = "kiosk" | "team";
export type ArticleLanguage = "no" | "en";
export type ArticleVisibility = "internal" | "public" | "restricted";
export type IndexRole = "canonical" | "source_shadow";

export interface ArticleFrontmatter {
  title: string;
  intent: DocIntent;
  audience: ArticleAudience;
  systems: string[];
  aliases: string[];
  language: ArticleLanguage;
  visibility: ArticleVisibility;
}

export interface ArticleSections {
  gjelder: string;
  svar: string;
  ikkeDette: string;
  kilder: string;
}

export interface ParsedArticle {
  frontmatter: ArticleFrontmatter;
  body: string;
  sections: ArticleSections;
}

export interface ArticleValidation {
  ok: boolean;
  errors: string[];
  article: ParsedArticle | null;
}

const REFERENCE_NAME = /datakommunikasjon|l[æa]rebok|textbook|pensum/i;
const HOW_TO_NAME = /kbi|step-by-step|howto|how-to|wifi|wi-fi|gjest|outlook|postboks|mailbox|office/i;

export const PRIORITY_KIOSK_FILE = /wifi|wi-fi|gjest|outlook|postboks|mailbox|office|install/i;

export function isKnowledgeArticlePath(objectPath: string | null | undefined): boolean {
  return /\/knowledge\//i.test(`/${objectPath ?? ""}`);
}

export function slugFromTitle(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/æ/g, "ae")
    .replace(/ø/g, "o")
    .replace(/å/g, "a")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);
  return slug || "artikkel";
}

export function knowledgeObjectPath(teamBasePath: string, title: string): string {
  const base = teamBasePath.replace(/\/+$/, "");
  return `${base}/knowledge/${slugFromTitle(title)}.md`;
}

function asStringList(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((item) => String(item).trim()).filter(Boolean);
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith("[") && trimmed.endsWith("]")) {
      return trimmed
        .slice(1, -1)
        .split(",")
        .map((item) => item.trim().replace(/^['"]|['"]$/g, ""))
        .filter(Boolean);
    }
    return [trimmed];
  }
  return [];
}

function parseFrontmatterBlock(block: string): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  const lines = block.split(/\r?\n/);
  let listKey: string | null = null;
  const list: string[] = [];

  const flushList = () => {
    if (!listKey) return;
    result[listKey] = [...list];
    listKey = null;
    list.length = 0;
  };

  for (const rawLine of lines) {
    const line = rawLine.trimEnd();
    if (!line.trim() || line.trim().startsWith("#")) continue;
    const item = line.match(/^\s*-\s+(.+)$/);
    if (item && listKey) {
      list.push(item[1].trim().replace(/^['"]|['"]$/g, ""));
      continue;
    }
    flushList();
    const field = line.match(/^([A-Za-z0-9_]+):\s*(.*)$/);
    if (!field) continue;
    const key = field[1];
    const value = field[2].trim();
    if (!value) {
      listKey = key;
      continue;
    }
    result[key] = value.replace(/^['"]|['"]$/g, "");
  }
  flushList();
  return result;
}

function sectionBody(markdown: string, heading: string): string {
  const pattern = new RegExp(`(?:^|\\n)##\\s+${heading}\\b[^\\n]*\\n([\\s\\S]*?)(?=\\n##\\s+|$)`, "i");
  const match = markdown.match(pattern);
  return match?.[1]?.trim() ?? "";
}

function readIntent(value: unknown): DocIntent | null {
  const text = String(value ?? "").trim();
  if (text === "how_to" || text === "reference") return text;
  return null;
}

function readAudience(value: unknown): ArticleAudience {
  return String(value ?? "").trim() === "team" ? "team" : "kiosk";
}

function readLanguage(value: unknown): ArticleLanguage {
  return String(value ?? "").trim() === "en" ? "en" : "no";
}

function readVisibility(value: unknown): ArticleVisibility {
  const text = String(value ?? "").trim();
  if (text === "internal" || text === "restricted" || text === "public") return text;
  return "public";
}

export function coerceArticleMarkdown(raw: string): string {
  let text = raw.trim();
  text = text.replace(/^```(?:ya?ml|markdown)?\s*/i, "");
  text = text.replace(/```\s*$/g, "");
  text = text.replace(/^ya?ml\s*\n/i, "");
  text = text.replace(/\n```\s*\n+(?=#)/, "\n---\n\n");
  if (!text.startsWith("---") && /^title\s*:/m.test(text)) {
    const heading = text.search(/^#\s+/m);
    if (heading > 0) {
      const front = text.slice(0, heading).trim().replace(/```$/g, "").trim();
      text = `---\n${front}\n---\n\n${text.slice(heading)}`;
    }
  }
  return text.trim();
}

export function parseArticleMarkdown(markdown: string): ArticleValidation {
  const errors: string[] = [];
  const source = markdown.replace(/^\uFEFF/, "").trim();
  const fenced = source.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!fenced) {
    return { ok: false, errors: ["missing_frontmatter"], article: null };
  }

  const raw = parseFrontmatterBlock(fenced[1]);
  const body = fenced[2].trim();
  const title = String(raw.title ?? "").trim();
  const intent = readIntent(raw.intent);
  if (!title) errors.push("missing_title");
  if (!intent) errors.push("invalid_intent");

  const sections: ArticleSections = {
    gjelder: sectionBody(body, "Gjelder"),
    svar: sectionBody(body, "Svar"),
    ikkeDette: sectionBody(body, "Ikke dette"),
    kilder: sectionBody(body, "Kilder"),
  };
  if (!sections.gjelder) errors.push("missing_section_gjelder");
  if (!sections.svar) errors.push("missing_section_svar");
  if (!sections.ikkeDette) errors.push("missing_section_ikke_dette");
  if (!sections.kilder) errors.push("missing_section_kilder");
  if (intent === "how_to" && sections.svar.replace(/\s/g, "").length < 8) {
    errors.push("empty_answer");
  }

  const article: ParsedArticle = {
    frontmatter: {
      title: title || "Uten tittel",
      intent: intent ?? "how_to",
      audience: readAudience(raw.audience),
      systems: asStringList(raw.systems),
      aliases: asStringList(raw.aliases),
      language: readLanguage(raw.language),
      visibility: readVisibility(raw.visibility),
    },
    body,
    sections,
  };

  return { ok: errors.length === 0, errors, article };
}

export function buildEmbeddingText(title: string, aliases: string[], body: string): string {
  const aliasLine = aliases.map((alias) => alias.trim()).filter(Boolean).join(", ");
  const prefix = [title.trim(), aliasLine ? `Aliaser: ${aliasLine}` : ""]
    .filter(Boolean)
    .join("\n");
  return `${prefix}\n\n${body.trim()}`.trim();
}

export function renderArticleMarkdown(article: {
  frontmatter: ArticleFrontmatter;
  sections: ArticleSections;
}): string {
  const { frontmatter, sections } = article;
  const systems = frontmatter.systems.length ? `[${frontmatter.systems.join(", ")}]` : "[]";
  const aliases = frontmatter.aliases.length
    ? frontmatter.aliases.map((alias) => `  - ${alias}`).join("\n")
    : "  -";
  return `---
title: ${frontmatter.title}
intent: ${frontmatter.intent}
audience: ${frontmatter.audience}
systems: ${systems}
aliases:
${aliases}
language: ${frontmatter.language}
visibility: ${frontmatter.visibility}
---

# ${frontmatter.title}

## Gjelder
${sections.gjelder || "Beskriv når denne artikkelen skal brukes."}

## Svar
${sections.svar || "1. Skriv stegene her."}

## Ikke dette
${sections.ikkeDette || "- Nevn nærliggende temaer denne artikkelen ikke dekker."}

## Kilder
${sections.kilder || "Opprinnelig fil"}
`;
}

export function stubArticle(input: {
  title: string;
  sourceName: string;
  language?: ArticleLanguage;
  note?: string;
}): string {
  return renderArticleMarkdown({
    frontmatter: {
      title: input.title,
      intent: "how_to",
      audience: "kiosk",
      systems: [],
      aliases: [],
      language: input.language ?? "no",
      visibility: "public",
    },
    sections: {
      gjelder: input.note || `Utkast fra ${input.sourceName}. Teamet må fylle inn stegene før godkjenning.`,
      svar: "1. Mangler steg. Rediger denne artikkelen før du godkjenner.",
      ikkeDette: "- Ikke bruk kildeteksten rått hvis den blander flere temaer.",
      kilder: input.sourceName,
    },
  });
}

export function splitArticleSections(markdown: string, maxChars = 1100): string[] {
  const parsed = parseArticleMarkdown(markdown);
  const title = parsed.article?.frontmatter.title ?? "";
  const aliases = parsed.article?.frontmatter.aliases ?? [];
  const body = parsed.article?.body ?? markdown;
  const parts = body
    .split(/(?=^##\s+)/m)
    .map((part) => part.trim())
    .filter(Boolean);
  const chunks: string[] = [];
  for (const part of parts.length ? parts : [body]) {
    const prefixed = buildEmbeddingText(title, aliases, part);
    if (prefixed.length <= maxChars) {
      chunks.push(prefixed);
      continue;
    }
    for (let index = 0; index < prefixed.length; index += maxChars - 120) {
      chunks.push(prefixed.slice(index, index + maxChars).trim());
    }
  }
  return chunks.filter(Boolean);
}

export interface IngestClassification {
  visibilityScope: "internal" | "public" | "restricted";
  docIntent: DocIntent;
  indexRole: IndexRole;
  audience: ArticleAudience;
  needsNormalization: boolean;
  canonical: boolean;
  reasons: string[];
  qualityIssues: string[];
  title: string;
  aliases: string[];
}

export function classifyIngest(input: {
  objectPath?: string | null;
  fileName?: string | null;
  content?: string | null;
  pageCount?: number | null;
  requestedVisibility?: "internal" | "public" | "restricted" | null;
}): IngestClassification {
  const objectPath = input.objectPath ?? "";
  const fileName = input.fileName || objectPath.split("/").pop() || "fil";
  const content = (input.content ?? "").trim();
  const reasons: string[] = [];
  const qualityIssues: string[] = [];
  const privatePath = /\/private\//i.test(`/${objectPath}/`);
  const parsed = content ? parseArticleMarkdown(content) : null;
  const canonical =
    Boolean(parsed?.ok && parsed.article?.frontmatter.intent === "how_to") &&
    (isKnowledgeArticlePath(objectPath) || Boolean(parsed?.ok));

  if (parsed?.ok && parsed.article?.frontmatter.intent === "reference") {
    reasons.push("reference_frontmatter");
    return {
      visibilityScope: "internal",
      docIntent: "reference",
      indexRole: "source_shadow",
      audience: "team",
      needsNormalization: false,
      canonical: false,
      reasons,
      qualityIssues,
      title: parsed.article.frontmatter.title,
      aliases: parsed.article.frontmatter.aliases,
    };
  }

  if (canonical && parsed?.article) {
    reasons.push("canonical_article");
    const visibility =
      privatePath
        ? "internal"
        : input.requestedVisibility === "restricted"
          ? "restricted"
          : parsed.article.frontmatter.visibility === "internal"
            ? "internal"
            : "public";
    return {
      visibilityScope: visibility,
      docIntent: "how_to",
      indexRole: "canonical",
      audience: parsed.article.frontmatter.audience,
      needsNormalization: false,
      canonical: true,
      reasons,
      qualityIssues,
      title: parsed.article.frontmatter.title,
      aliases: parsed.article.frontmatter.aliases,
    };
  }

  if (!content) {
    qualityIssues.push(fileName.toLowerCase().endsWith(".pdf") ? "needs_ocr" : "empty_text");
  } else if (parsed && !parsed.ok) {
    qualityIssues.push(...parsed.errors);
  }

  const reference =
    REFERENCE_NAME.test(fileName) ||
    REFERENCE_NAME.test(objectPath) ||
    (typeof input.pageCount === "number" && input.pageCount > 20) ||
    content.length > 20_000;

  if (reference) {
    reasons.push("reference_material");
    return {
      visibilityScope: "internal",
      docIntent: "reference",
      indexRole: "source_shadow",
      audience: "team",
      needsNormalization: false,
      canonical: false,
      reasons,
      qualityIssues,
      title: fileName.replace(/\.[^.]+$/, ""),
      aliases: [],
    };
  }

  if (privatePath) reasons.push("private_path");
  if (HOW_TO_NAME.test(fileName)) reasons.push("how_to_candidate");
  reasons.push("needs_normalization");

  return {
    visibilityScope: "internal",
    docIntent: "how_to",
    indexRole: "source_shadow",
    audience: "kiosk",
    needsNormalization: !privatePath,
    canonical: false,
    reasons,
    qualityIssues,
    title: fileName.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " "),
    aliases: [],
  };
}
