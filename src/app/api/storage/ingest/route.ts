import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { runStorageIngest } from "@/lib/knowledge/run-storage-ingest";

/**
 * Storage Ingest API
 *
 * This endpoint is called AFTER a file has been uploaded to storage (or Nextcloud).
 * It triggers the n8n webhook to process/index the file.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    const cookieStore = await cookies();
    const teamIdFromCookie = cookieStore.get("team_id")?.value;
    const teamId = body.teamId ?? teamIdFromCookie;

    if (!teamId) {
      return NextResponse.json({ error: "No team context found" }, { status: 401 });
    }

    const {
      source,
      objectPath,
      nextcloudFilePath,
      bucketId,
      fileName,
      content,
      visibilityScope = "internal",
      allowedClientCodes = [],
      contentHash,
      externalFileId,
      sourceConnectorId,
      replaceMode,
    } = body;

    const isNextcloud = source === "nextcloud";

    if (isNextcloud && (!nextcloudFilePath || !fileName)) {
      return NextResponse.json(
        { error: "nextcloudFilePath and fileName required when source is nextcloud" },
        { status: 400 }
      );
    }

    if (!isNextcloud && !objectPath) {
      return NextResponse.json({ error: "objectPath (or nextcloudFilePath) required" }, { status: 400 });
    }

    const result = await runStorageIngest({
      teamId,
      source,
      objectPath,
      nextcloudFilePath,
      bucketId,
      fileName,
      content,
      visibilityScope,
      allowedClientCodes,
      contentHash,
      externalFileId,
      sourceConnectorId,
      replaceMode,
    });

    return NextResponse.json({
      ok: true,
      path: result.path,
      message: "Indexed",
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Internal error";
    const status = message.includes("not configured") ? 503 : message.includes("required") ? 400 : 502;
    if (status === 502) console.error("Ingest API error:", e);
    return NextResponse.json({ error: message }, { status: status === 502 ? 502 : status });
  }
}