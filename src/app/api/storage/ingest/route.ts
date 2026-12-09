import { NextRequest, NextResponse } from 'next/server';
import { cookies } from "next/headers";
import { deleteIndexedFile } from "@/lib/connectors/replace-index";
import { queueIngestReview } from "@/lib/knowledge/revisions";
import { storageIngestWebhookUrl } from "@/lib/n8n-urls";

/**
 * Storage Ingest API
 *
 * This endpoint is called AFTER a file has been uploaded to storage (or Nextcloud).
 * It triggers the n8n webhook to process/index the file.
 *
 * Expected body (Supabase storage):
 * - objectPath: Full storage path (e.g., "teams/{teamId}/folder/file.pdf")
 * - bucketId: Storage bucket name
 * - fileName: Original file name
 * - content: Optional text content (for text-based files)
 * - visibilityScope: 'internal' | 'public' | 'restricted'
 *   (default: public for team-root files, internal under /private/)
 * - allowedClientCodes: Array of clientCodes that have access (only for 'restricted' scope)
 *
 * Expected body (Nextcloud):
 * - source: 'nextcloud'
 * - nextcloudFilePath: Path of file in Nextcloud (e.g. "Acme/Docs/file.pdf")
 * - fileName: Original file name
 * - teamId: Team id (required when source is nextcloud, e.g. when called from server)
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    const cookieStore = await cookies();
    const teamIdFromCookie = cookieStore.get('team_id')?.value;
    const teamId = body.teamId ?? teamIdFromCookie;

    if (!teamId) {
      return NextResponse.json({ error: 'No team context found' }, { status: 401 });
    }

    const {
      source,
      objectPath,
      nextcloudFilePath,
      bucketId,
      fileName,
      content,
      visibilityScope: requestedVisibilityScope,
      allowedClientCodes = [],
      contentHash,
      externalFileId,
      sourceConnectorId,
      replaceMode,
    } = body;

    const isNextcloud = source === 'nextcloud';

    if (isNextcloud && (!nextcloudFilePath || !fileName)) {
      return NextResponse.json(
        { error: 'nextcloudFilePath and fileName required when source is nextcloud' },
        { status: 400 }
      );
    }

    if (!isNextcloud && !objectPath) {
      return NextResponse.json({ error: 'objectPath (or nextcloudFilePath) required' }, { status: 400 });
    }

    const sourcePath = isNextcloud ? nextcloudFilePath : objectPath;
    const review = await queueIngestReview({
      teamId,
      objectPath: sourcePath,
      fileName: fileName || sourcePath.split("/").pop() || "fil",
      content: typeof content === "string" ? content : "",
      requestedVisibility: requestedVisibilityScope,
    }).catch((error: unknown) => {
      console.warn("knowledge review queue failed:", error);
      return null;
    });
    const visibilityScope = review?.classification.visibilityScope ?? "internal";
    const fileId = sourcePath;

    if (replaceMode && fileId) {
      try {
        await deleteIndexedFile(teamId, fileId);
      } catch (replaceError) {
        console.warn("replaceMode delete failed:", replaceError);
      }
    }

    console.log('Ingest API - triggering n8n webhook:', {
      source: isNextcloud ? 'nextcloud' : 'storage',
      fileName,
      visibilityScope: isNextcloud ? undefined : visibilityScope,
      teamId,
      fileId,
    });

    const webhookUrl = storageIngestWebhookUrl();

    if (webhookUrl) {
      const n8nPayload = isNextcloud
        ? {
            source: 'nextcloud',
            nextcloudFilePath,
            fileName,
            teamId,
            fileId: nextcloudFilePath,
            timestamp: new Date().toISOString(),
          }
        : {
            fileName,
            objectPath,
            bucketId: bucketId || process.env.SUPABASE_STORAGE_BUCKET || "documents",
            teamId,
            fileId: objectPath,
            visibilityScope,
            docIntent: review?.classification.docIntent ?? "how_to",
            indexRole: review?.classification.indexRole ?? "source_shadow",
            holdKiosk: review ? !review.classification.canonical : true,
            aliases: review?.classification.aliases ?? [],
            articleRevisionId: review?.revision?.id ?? null,
            allowedClientCodes: allowedClientCodes || [],
            content: content || '',
            contentHash: contentHash ?? null,
            externalFileId: externalFileId ?? null,
            sourceConnectorId: sourceConnectorId ?? null,
            replaceMode: Boolean(replaceMode),
            timestamp: new Date().toISOString(),
          };

      fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(n8nPayload),
      })
        .then((res) => {
          if (!res.ok) console.error('n8n webhook returned error:', res.status);
          else console.log('n8n webhook triggered successfully');
        })
        .catch((err) => console.error('n8n webhook trigger failed:', err));
    } else {
      console.warn('No N8N_STORAGE_INGEST_WEBHOOK_URL configured');
    }

    return NextResponse.json({
      ok: true,
      path: isNextcloud ? nextcloudFilePath : objectPath,
      message: 'Ingest webhook triggered',
      needsReview: Boolean(review?.revision),
      revisionId: review?.revision?.id ?? null,
      visibilityScope,
      docIntent: review?.classification.docIntent ?? null,
    });
  } catch (e) {
    console.error('Ingest API error:', e);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
