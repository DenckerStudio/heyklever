import { QdrantClient } from "@qdrant/js-client-rest";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const DEFAULT_QDRANT_URL = "https://qdrant.heyklever.app";
const DEFAULT_COLLECTION = "documents";

function resolveQdrantUrl(): string {
  const configured = process.env.QDRANT_URL?.trim();
  if (!configured || /localhost|127\.0\.0\.1/.test(configured)) {
    return DEFAULT_QDRANT_URL;
  }
  return configured;
}

/**
 * Remove existing RAG chunks for a file so a re-ingest replaces rather than duplicates.
 * Production `documents` is the langchain table: tenant lives in metadata, not a team_id column.
 */
export async function deleteIndexedFile(teamId: string, fileId: string): Promise<void> {
  const admin = createSupabaseAdminClient();
  const metadataKeys = ["file_id", "objectPath", "object_path"] as const;
  for (const key of metadataKeys) {
    const { error } = await admin
      .from("documents")
      .delete()
      .eq("metadata->>team_id", teamId)
      .eq(`metadata->>${key}`, fileId);
    if (error) {
      throw new Error(error.message);
    }
  }

  if (process.env.USE_QDRANT === "false") return;

  try {
    const client = new QdrantClient({
      url: resolveQdrantUrl(),
      apiKey: process.env.QDRANT_API_KEY || undefined,
      checkCompatibility: false,
    });
    const collection = process.env.QDRANT_COLLECTION_NAME || DEFAULT_COLLECTION;
    await client.delete(collection, {
      wait: false,
      filter: {
        should: [
          {
            must: [
              { key: "team_id", match: { value: teamId } },
              { key: "file_id", match: { value: fileId } },
            ],
          },
          {
            must: [
              { key: "team_id", match: { value: teamId } },
              { key: "metadata.file_id", match: { value: fileId } },
            ],
          },
        ],
      },
    });
  } catch (error) {
    console.warn("Qdrant delete for replace-index failed:", error);
  }
}
