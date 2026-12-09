import { createHash, randomUUID } from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { triggerStorageIngest } from "@/lib/connectors/ingest";
import {
  classifyIngest,
  knowledgeObjectPath,
  parseArticleMarkdown,
  PRIORITY_KIOSK_FILE,
  renderArticleMarkdown,
  stubArticle,
  type IngestClassification,
} from "@/lib/knowledge/article-schema";
import { normalizeKnowledgeArticle } from "@/lib/knowledge/normalize-article";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getTeamStorageContext } from "@/lib/storage/team-storage";

export type RevisionStatus = "pending_review" | "approved" | "rejected" | "superseded";

export interface KnowledgeRevision {
  id: string;
  team_id: string;
  source_file_id: string;
  source_file_name: string | null;
  source_content_hash: string | null;
  proposed_title: string;
  proposed_markdown: string;
  proposed_metadata: Record<string, unknown>;
  quality_report: Record<string, unknown>;
  status: RevisionStatus;
  reviewed_by: string | null;
  reviewed_at: string | null;
  rejection_reason: string | null;
  published_object_path: string | null;
  n8n_execution_id: string | null;
  created_at: string;
  updated_at: string;
}

function contentHash(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function asRevision(row: Record<string, unknown>): KnowledgeRevision {
  return row as unknown as KnowledgeRevision;
}

export async function findPendingRevision(
  admin: SupabaseClient,
  teamId: string,
  sourceFileId: string
): Promise<KnowledgeRevision | null> {
  const { data, error } = await admin
    .from("knowledge_article_revisions")
    .select("*")
    .eq("team_id", teamId)
    .eq("source_file_id", sourceFileId)
    .eq("status", "pending_review")
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ? asRevision(data as Record<string, unknown>) : null;
}

export async function upsertPendingRevision(input: {
  teamId: string;
  sourceFileId: string;
  sourceFileName: string;
  markdown: string;
  title: string;
  classification: IngestClassification;
  extractedText?: string;
  executionId?: string;
  force?: boolean;
}): Promise<KnowledgeRevision> {
  const admin = createSupabaseAdminClient();
  const now = new Date().toISOString();
  const hash = contentHash(input.extractedText || input.markdown);
  const existing = await findPendingRevision(admin, input.teamId, input.sourceFileId);
  const qualityReport = {
    issues: input.classification.qualityIssues,
    reasons: input.classification.reasons,
    source_excerpt: (input.extractedText || "").slice(0, 20_000),
  };
  const metadata = {
    doc_intent: input.classification.docIntent,
    audience: input.classification.audience,
    aliases: input.classification.aliases,
    visibility: input.classification.visibilityScope,
    edited: input.force ? false : existing?.proposed_metadata?.edited === true,
  };

  if (existing && !input.force && existing.proposed_metadata?.edited === true) {
    const { data, error } = await admin
      .from("knowledge_article_revisions")
      .update({
        quality_report: {
          ...(existing.quality_report ?? {}),
          ...qualityReport,
          issues: input.classification.qualityIssues,
        },
        source_content_hash: hash,
        updated_at: now,
      })
      .eq("id", existing.id)
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return asRevision(data as Record<string, unknown>);
  }

  if (existing) {
    const { data, error } = await admin
      .from("knowledge_article_revisions")
      .update({
        source_file_name: input.sourceFileName,
        source_content_hash: hash,
        proposed_title: input.title,
        proposed_markdown: input.markdown,
        proposed_metadata: metadata,
        quality_report: qualityReport,
        n8n_execution_id: input.executionId ?? existing.n8n_execution_id,
        updated_at: now,
      })
      .eq("id", existing.id)
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return asRevision(data as Record<string, unknown>);
  }

  const { data, error } = await admin
    .from("knowledge_article_revisions")
    .insert({
      team_id: input.teamId,
      source_file_id: input.sourceFileId,
      source_file_name: input.sourceFileName,
      source_content_hash: hash,
      proposed_title: input.title,
      proposed_markdown: input.markdown,
      proposed_metadata: metadata,
      quality_report: qualityReport,
      status: "pending_review",
      n8n_execution_id: input.executionId ?? null,
      updated_at: now,
    })
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return asRevision(data as Record<string, unknown>);
}

export async function queueIngestReview(input: {
  teamId: string;
  objectPath: string;
  fileName: string;
  content?: string;
  requestedVisibility?: "internal" | "public" | "restricted" | null;
}): Promise<{ classification: IngestClassification; revision: KnowledgeRevision | null }> {
  const classification = classifyIngest({
    objectPath: input.objectPath,
    fileName: input.fileName,
    content: input.content,
    requestedVisibility: input.requestedVisibility,
  });
  if (!classification.needsNormalization) {
    return { classification, revision: null };
  }

  const markdown = stubArticle({
    title: classification.title,
    sourceName: input.fileName,
    note: input.content
      ? "AI skriver et kort utkast fra filen. Ingenting publiseres før du godkjenner."
      : "Filen er lagret. Vi leser teksten og skriver et utkast du kan redigere.",
  });
  const revision = await upsertPendingRevision({
    teamId: input.teamId,
    sourceFileId: input.objectPath,
    sourceFileName: input.fileName,
    markdown,
    title: classification.title,
    classification,
    extractedText: input.content,
  });
  return { classification, revision };
}

const UNREAD_PDF_NOTE = "Vi har ikke lest PDF-en ennå.";

export async function createMemberDraft(input: {
  teamId: string;
  fileName: string;
  extractedText: string;
}): Promise<KnowledgeRevision> {
  const fileName = input.fileName.trim() || "utkast.md";
  const extractedText = input.extractedText.trim();
  const isPdf = fileName.toLowerCase().endsWith(".pdf");
  const sourceFileId = `drafts/${randomUUID()}/${fileName}`;

  if (!extractedText) {
    if (!isPdf) {
      throw new Error("Lim inn tekst, eller last opp en txt- eller md-fil.");
    }
    const title = fileName.replace(/\.[^.]+$/, "") || "Utkast";
    const markdown = renderArticleMarkdown({
      frontmatter: {
        title,
        intent: "how_to",
        audience: "kiosk",
        systems: [],
        aliases: [],
        language: "no",
        visibility: "internal",
      },
      sections: {
        gjelder: UNREAD_PDF_NOTE,
        svar: UNREAD_PDF_NOTE,
        ikkeDette: "Ikke publiser dette før teksten er lest.",
        kilder: fileName,
      },
    });
    const classification = classifyIngest({
      objectPath: sourceFileId,
      fileName,
      content: "",
    });
    return upsertPendingRevision({
      teamId: input.teamId,
      sourceFileId,
      sourceFileName: fileName,
      markdown,
      title,
      classification: {
        ...classification,
        needsNormalization: true,
        qualityIssues: [...new Set(["needs_ocr", ...classification.qualityIssues])],
      },
      extractedText: "",
      force: true,
    });
  }

  const normalized = await normalizeKnowledgeArticle({
    teamId: input.teamId,
    objectPath: sourceFileId,
    fileName,
    extractedText,
    ollamaOnly: true,
  });
  if (!normalized) {
    throw new Error("Ollama svarte ikke. Prøv igjen.");
  }
  const validation = parseArticleMarkdown(normalized.markdown);
  if (!validation.ok || !validation.article || validation.article.frontmatter.intent !== "how_to") {
    throw new Error("Ollama svarte ikke med en artikkel. Prøv igjen.");
  }

  const classification = classifyIngest({
    objectPath: sourceFileId,
    fileName,
    content: normalized.markdown,
  });
  return upsertPendingRevision({
    teamId: input.teamId,
    sourceFileId,
    sourceFileName: fileName,
    markdown: normalized.markdown,
    title: validation.article.frontmatter.title,
    classification: {
      ...classification,
      needsNormalization: true,
      qualityIssues: validation.ok ? classification.qualityIssues : validation.errors,
    },
    extractedText,
    executionId: normalized.executionId,
    force: true,
  });
}

export async function listRevisions(
  teamId: string,
  status?: RevisionStatus
): Promise<KnowledgeRevision[]> {
  const admin = createSupabaseAdminClient();
  let query = admin
    .from("knowledge_article_revisions")
    .select("*")
    .eq("team_id", teamId)
    .order("updated_at", { ascending: false })
    .limit(100);
  if (status) query = query.eq("status", status);
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => asRevision(row as Record<string, unknown>));
}

export async function getRevision(teamId: string, id: string): Promise<KnowledgeRevision | null> {
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("knowledge_article_revisions")
    .select("*")
    .eq("team_id", teamId)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ? asRevision(data as Record<string, unknown>) : null;
}

async function demoteSourceChunks(teamId: string, sourceFileId: string) {
  const admin = createSupabaseAdminClient();
  const seen = new Set<string>();
  for (const column of ["file_id", "object_path", "objectPath"] as const) {
    const { data } = await admin
      .from("documents")
      .select("id, metadata")
      .eq("metadata->>team_id", teamId)
      .eq(`metadata->>${column}`, sourceFileId);
    for (const row of data ?? []) {
      const id = String(row.id);
      if (seen.has(id)) continue;
      seen.add(id);
      const metadata = {
        ...((row.metadata as Record<string, unknown>) ?? {}),
        visibility_scope: "internal",
        context: "private",
        index_role: "source_shadow",
      };
      await admin.from("documents").update({ metadata }).eq("id", row.id);
    }
  }
}

export async function saveRevisionDraft(input: {
  teamId: string;
  id: string;
  markdown: string;
}): Promise<KnowledgeRevision> {
  const validation = parseArticleMarkdown(input.markdown);
  if (!validation.article) {
    throw new Error("Artikkelen mangler malen. Behold frontmatter og de fire seksjonene.");
  }
  const admin = createSupabaseAdminClient();
  const current = await getRevision(input.teamId, input.id);
  if (!current || current.status !== "pending_review") {
    throw new Error("Utkastet er ikke åpent for redigering.");
  }
  const { data, error } = await admin
    .from("knowledge_article_revisions")
    .update({
      proposed_title: validation.article.frontmatter.title,
      proposed_markdown: input.markdown,
      proposed_metadata: {
        ...current.proposed_metadata,
        aliases: validation.article.frontmatter.aliases,
        edited: true,
      },
      updated_at: new Date().toISOString(),
    })
    .eq("id", input.id)
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return asRevision(data as Record<string, unknown>);
}

export async function approveRevision(input: {
  teamId: string;
  id: string;
  userId: string;
  markdown?: string;
}): Promise<KnowledgeRevision> {
  const current = await getRevision(input.teamId, input.id);
  if (!current || current.status !== "pending_review") {
    throw new Error("Utkastet kan ikke godkjennes.");
  }
  const markdown = (input.markdown ?? current.proposed_markdown).trim();
  const validation = parseArticleMarkdown(markdown);
  if (!validation.ok || !validation.article || validation.article.frontmatter.intent !== "how_to") {
    throw new Error(
      `Artikkelen er ikke klar: ${(validation.errors.length ? validation.errors : ["invalid_article"]).join(", ")}`
    );
  }

  const ctx = await getTeamStorageContext(input.teamId);
  const bucket = ctx?.bucket || process.env.SUPABASE_STORAGE_BUCKET;
  if (!bucket) throw new Error("Storage bucket is not configured.");
  const basePath = ctx?.basePath || `teams/${input.teamId}`;
  const objectPath = knowledgeObjectPath(basePath, validation.article.frontmatter.title);
  const admin = ctx?.admin ?? createSupabaseAdminClient();
  const fileName = objectPath.split("/").pop() || "artikkel.md";
  const { error: uploadError } = await admin.storage.from(bucket).upload(objectPath, markdown, {
    contentType: "text/markdown",
    upsert: true,
  });
  if (uploadError) throw new Error(uploadError.message);

  if (current.source_file_id && current.source_file_id !== objectPath) {
    await demoteSourceChunks(input.teamId, current.source_file_id);
  }

  await triggerStorageIngest({
    teamId: input.teamId,
    objectPath,
    bucketId: bucket,
    fileName,
    visibilityScope: "public",
    canonicalArticle: true,
    docIntent: "how_to",
    indexRole: "canonical",
    holdKiosk: false,
    content: markdown,
    aliases: validation.article.frontmatter.aliases,
    articleRevisionId: current.id,
    replaceMode: true,
    source: "knowledge-review",
  }).catch((error: unknown) => {
    console.warn("approved article ingest failed:", error);
  });

  const { data, error } = await admin
    .from("knowledge_article_revisions")
    .update({
      proposed_title: validation.article.frontmatter.title,
      proposed_markdown: markdown,
      proposed_metadata: {
        ...current.proposed_metadata,
        aliases: validation.article.frontmatter.aliases,
        doc_intent: "how_to",
        visibility: "public",
      },
      status: "approved",
      reviewed_by: input.userId,
      reviewed_at: new Date().toISOString(),
      published_object_path: objectPath,
      updated_at: new Date().toISOString(),
    })
    .eq("id", current.id)
    .eq("team_id", input.teamId)
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return asRevision(data as Record<string, unknown>);
}

export async function rejectRevision(input: {
  teamId: string;
  id: string;
  userId: string;
  reason: string;
}): Promise<KnowledgeRevision> {
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("knowledge_article_revisions")
    .update({
      status: "rejected",
      reviewed_by: input.userId,
      reviewed_at: new Date().toISOString(),
      rejection_reason: input.reason.trim() || "Avslått",
      updated_at: new Date().toISOString(),
    })
    .eq("id", input.id)
    .eq("team_id", input.teamId)
    .eq("status", "pending_review")
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return asRevision(data as Record<string, unknown>);
}

export async function regenerateRevision(input: {
  teamId: string;
  id: string;
  instruction?: string;
  markdown?: string;
}): Promise<KnowledgeRevision> {
  const current = await getRevision(input.teamId, input.id);
  if (!current || current.status !== "pending_review") {
    throw new Error("Utkastet er ikke åpent.");
  }
  const excerpt = String(current.quality_report?.source_excerpt ?? "").trim();
  if (!excerpt) {
    throw new Error("Vi har ikke lest PDF-en ennå.");
  }
  const currentMarkdown = input.markdown ?? current.proposed_markdown;
  const normalized = await normalizeKnowledgeArticle({
    teamId: input.teamId,
    objectPath: current.source_file_id,
    fileName: current.source_file_name || current.proposed_title,
    extractedText: excerpt,
    instruction: input.instruction,
    currentMarkdown,
    language: "no",
    ollamaOnly: true,
  });
  if (!normalized) {
    throw new Error("Ollama svarte ikke. Prøv igjen.");
  }
  const classification = classifyIngest({
    objectPath: current.source_file_id,
    fileName: current.source_file_name || "",
    content: normalized.markdown,
  });
  return upsertPendingRevision({
    teamId: input.teamId,
    sourceFileId: current.source_file_id,
    sourceFileName: current.source_file_name || current.proposed_title,
    markdown: normalized.markdown,
    title: normalized.title,
    classification: {
      ...classification,
      needsNormalization: true,
      qualityIssues: [
        ...classification.qualityIssues,
        ...(Array.isArray(normalized.qualityReport.issues)
          ? (normalized.qualityReport.issues as string[])
          : []),
      ],
    },
    extractedText: excerpt,
    executionId: normalized.executionId,
    force: true,
  });
}

export async function reclassifyPublicCorpus(teamId: string): Promise<{
  updatedChunks: number;
  queued: number;
}> {
  const admin = createSupabaseAdminClient();
  const files = new Map<string, { fileName: string; text: string }>();
  let updatedChunks = 0;
  const pageSize = 200;
  const pending: Array<{ id: number; content: string; metadata: Record<string, unknown> }> = [];
  let from = 0;

  // Read the full public set before updating. Updating visibility while paging
  // shifts later rows out of the window and leaves textbooks on the kiosk.
  while (true) {
    const { data, error } = await admin
      .from("documents")
      .select("id, content, metadata")
      .eq("metadata->>team_id", teamId)
      .eq("metadata->>visibility_scope", "public")
      .order("id", { ascending: true })
      .range(from, from + pageSize - 1);
    if (error) throw new Error(error.message);
    if (!data?.length) break;
    for (const row of data) {
      pending.push({
        id: row.id as number,
        content: String(row.content ?? ""),
        metadata: (row.metadata ?? {}) as Record<string, unknown>,
      });
    }
    if (data.length < pageSize) break;
    from += pageSize;
  }

  for (const row of pending) {
    const metadata = row.metadata;
    const path = String(metadata.file_id || metadata.object_path || metadata.objectPath || "");
    const fileName = String(metadata.file_name || path.split("/").pop() || "fil");
    const canonical =
      metadata.index_role === "canonical" &&
      metadata.doc_intent === "how_to" &&
      path.includes("/knowledge/");
    if (canonical) continue;

    const classification = classifyIngest({ objectPath: path, fileName, content: "" });
    const { error: updateError } = await admin
      .from("documents")
      .update({
        metadata: {
          ...metadata,
          visibility_scope: "internal",
          context: "private",
          doc_intent: classification.docIntent,
          index_role: "source_shadow",
          audience: classification.audience,
        },
      })
      .eq("id", row.id);
    if (updateError) throw new Error(updateError.message);
    updatedChunks += 1;

    if (classification.docIntent === "reference") continue;
    if (!PRIORITY_KIOSK_FILE.test(`${fileName} ${path}`)) continue;
    const entry = files.get(path || fileName) ?? { fileName, text: "" };
    if (entry.text.length < 12_000) entry.text = `${entry.text}\n${row.content}`.trim();
    files.set(path || fileName, entry);
  }

  let queued = 0;
  for (const [sourceFileId, file] of files) {
    const classification = classifyIngest({
      objectPath: sourceFileId,
      fileName: file.fileName,
      content: file.text,
    });
    if (!classification.needsNormalization && classification.canonical) continue;
    const markdown = stubArticle({
      title: classification.title,
      sourceName: file.fileName,
      note: "Flyttet ut av kiosken. Skriv et kort utkast før det publiseres på nytt.",
    });
    await upsertPendingRevision({
      teamId,
      sourceFileId,
      sourceFileName: file.fileName,
      markdown,
      title: classification.title,
      classification: { ...classification, needsNormalization: true },
      extractedText: file.text,
    });
    queued += 1;
  }

  return { updatedChunks, queued };
}
