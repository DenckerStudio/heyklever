import { storageIngestWebhookUrl } from "@/lib/n8n-urls";
import { resolveStorageVisibilityScope } from "@/lib/rag/visibility-scope";
import { deleteIndexedFile } from "./replace-index";

export interface ConnectorIngestPayload {
  teamId: string;
  objectPath: string;
  bucketId: string;
  fileName: string;
  visibilityScope?: "internal" | "public" | "restricted";
  canonicalArticle?: boolean;
  docIntent?: "how_to" | "reference";
  indexRole?: "canonical" | "source_shadow";
  holdKiosk?: boolean;
  content?: string;
  aliases?: string[];
  articleRevisionId?: string | null;
  contentHash?: string | null;
  externalFileId?: string;
  sourceConnectorId?: string;
  source?: string;
  replaceMode?: boolean;
}

export async function triggerStorageIngest(payload: ConnectorIngestPayload): Promise<void> {
  const fileId = payload.objectPath;
  if (payload.replaceMode) {
    await deleteIndexedFile(payload.teamId, fileId);
  }

  const webhookUrl = storageIngestWebhookUrl();
  if (!webhookUrl) {
    console.warn("No N8N_STORAGE_INGEST_WEBHOOK_URL configured");
    return;
  }

  const response = await fetch(webhookUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      fileName: payload.fileName,
      objectPath: payload.objectPath,
      bucketId: payload.bucketId,
      teamId: payload.teamId,
      fileId,
      visibilityScope: resolveStorageVisibilityScope({
        objectPath: payload.objectPath,
        visibilityScope: payload.visibilityScope,
        canonicalArticle: payload.canonicalArticle,
      }),
      docIntent: payload.docIntent ?? (payload.canonicalArticle ? "how_to" : "reference"),
      indexRole: payload.indexRole ?? (payload.canonicalArticle ? "canonical" : "source_shadow"),
      holdKiosk: payload.holdKiosk ?? !payload.canonicalArticle,
      aliases: payload.aliases ?? [],
      articleRevisionId: payload.articleRevisionId ?? null,
      allowedClientCodes: [],
      content: payload.content ?? "",
      contentHash: payload.contentHash ?? null,
      externalFileId: payload.externalFileId ?? null,
      sourceConnectorId: payload.sourceConnectorId ?? null,
      source: payload.source ?? "connector",
      replaceMode: payload.replaceMode ?? true,
      timestamp: new Date().toISOString(),
    }),
  });

  if (!response.ok) {
    throw new Error(`Ingest webhook failed (${response.status})`);
  }
}

export function canonicalObjectPath(
  teamId: string,
  provider: string,
  bindingId: string,
  fileName: string
): string {
  const safeName = fileName.replace(/[/\\]/g, "_");
  return `teams/${teamId}/Sources/${provider}/${bindingId}/${safeName}`;
}
