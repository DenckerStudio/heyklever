import { deleteIndexedFile } from "@/lib/connectors/replace-index";

export type RunStorageIngestInput = {
  teamId: string;
  fileName: string;
  objectPath?: string;
  nextcloudFilePath?: string;
  source?: string;
  bucketId?: string;
  content?: string;
  visibilityScope?: string;
  allowedClientCodes?: string[];
  contentHash?: string | null;
  externalFileId?: string | null;
  sourceConnectorId?: string | null;
  replaceMode?: boolean;
};

export async function runStorageIngest(input: RunStorageIngestInput): Promise<{ path: string }> {
  const isNextcloud = input.source === "nextcloud";
  const fileId = isNextcloud ? input.nextcloudFilePath : input.objectPath;
  if (!fileId) {
    throw new Error("objectPath (or nextcloudFilePath) required");
  }

  if (input.replaceMode) {
    try {
      await deleteIndexedFile(input.teamId, fileId);
    } catch (replaceError) {
      console.warn("replaceMode delete failed:", replaceError);
    }
  }

  const webhookUrl = process.env.N8N_STORAGE_INGEST_WEBHOOK_URL || process.env.N8N_INGEST_WEBHOOK_URL;
  if (!webhookUrl) {
    throw new Error("Indexing is not configured (N8N_STORAGE_INGEST_WEBHOOK_URL).");
  }

  const n8nPayload = isNextcloud
    ? {
        source: "nextcloud",
        nextcloudFilePath: input.nextcloudFilePath,
        fileName: input.fileName,
        teamId: input.teamId,
        fileId: input.nextcloudFilePath,
        timestamp: new Date().toISOString(),
      }
    : {
        fileName: input.fileName,
        objectPath: input.objectPath,
        bucketId: input.bucketId || "[REDACTED]",
        teamId: input.teamId,
        fileId: input.objectPath,
        visibilityScope: input.visibilityScope || "internal",
        allowedClientCodes: input.allowedClientCodes || [],
        content: input.content || "",
        contentHash: input.contentHash ?? null,
        externalFileId: input.externalFileId ?? null,
        sourceConnectorId: input.sourceConnectorId ?? null,
        replaceMode: Boolean(input.replaceMode),
        timestamp: new Date().toISOString(),
      };

  const n8nRes = await fetch(webhookUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(n8nPayload),
  });
  if (!n8nRes.ok) {
    const detail = await n8nRes.text().catch(() => "");
    console.error("n8n webhook returned error:", n8nRes.status, detail);
    throw new Error("Indexing failed. Try the file again or paste the text as Markdown.");
  }

  return { path: fileId };
}