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
 */
export async function deleteIndexedFile(teamId: string, fileId: string): Promise<void> {
  const admin = createSupabaseAdminClient();

  await admin
    .from("documents")
    .delete()
    .filter("metadata->>team_id", "eq", teamId)
    .filter("metadata->>file_id", "eq", fileId);
  await admin
    .from("documents")
    .delete()
    .filter("metadata->>team_id", "eq", teamId)
    .filter("metadata->>objectPath", "eq", fileId);
  await admin
    .from("documents")
    .delete()
    .filter("metadata->>team_id", "eq", teamId)
    .filter("metadata->>object_path", "eq", fileId);

  if (process.env.USE_QDRANT === "false") return;

  try {
    const client = new QdrantClient({
      url: resolveQdrantUrl(),
      apiKey: process.env.QDRANT_API_KEY || undefined,
      checkCompatibility: false,
    });
    const collection = process.env.QDRANT_COLLECTION_NAME || DEFAULT_COLLECTION;
    const deletion = client
      .delete(collection, {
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
      })
      .catch((error: unknown) => {
        const message = error instanceof Error ? error.message : "";
        if (!/timed out|timeout|ETIMEDOUT|aborted/i.test(message)) {
          console.warn("Qdrant delete for replace-index failed:", message || "unknown");
        }
      });
    await Promise.race([
      deletion,
      new Promise((resolve) => setTimeout(resolve, 2500)),
    ]);
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (!/timed out|timeout|ETIMEDOUT|aborted/i.test(message)) {
      console.warn("Qdrant delete for replace-index failed:", message || "unknown");
    }
  }
}
