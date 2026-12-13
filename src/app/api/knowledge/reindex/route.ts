import { NextRequest, NextResponse } from "next/server";
import { isTeamContext, requireTeamContext } from "@/lib/connectors/team-context";
import { runStorageIngest } from "@/lib/knowledge/run-storage-ingest";
import { getTeamStorageContext } from "@/lib/storage/team-storage";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

function resolveObjectPath(basePath: string, relativeOrFull: string): string {
  const rel = relativeOrFull.replace(/^\/+/, "");
  if (rel.startsWith(`${basePath}/`) || rel === basePath) return rel;
  return `${basePath}/${rel}`;
}

export async function POST(req: NextRequest) {
  const ctx = await requireTeamContext(req);
  if (!isTeamContext(ctx)) return ctx;

  const body = (await req.json().catch(() => ({}))) as {
    objectPath?: string;
    fileName?: string;
  };
  const requested = typeof body.objectPath === "string" ? body.objectPath.trim() : "";
  const fileNameHint = typeof body.fileName === "string" ? body.fileName.trim() : "";
  if (!requested && !fileNameHint) {
    return NextResponse.json({ error: "objectPath is required" }, { status: 400 });
  }

  const storage = await getTeamStorageContext(ctx.teamId);
  if (!storage) {
    return NextResponse.json({ error: "Team storage is not configured" }, { status: 404 });
  }

  const objectPath = resolveObjectPath(storage.basePath, requested || fileNameHint);
  const fileName = objectPath.split("/").pop() || fileNameHint || objectPath;

  const { data, error } = await storage.admin.storage.from(storage.bucket).download(objectPath);
  if (error || !data) {
    return NextResponse.json(
      { error: "Could not read that file from storage. Upload it again if it was moved." },
      { status: 404 }
    );
  }

  let content = "";
  const lower = fileName.toLowerCase();
  if (
    lower.endsWith(".txt") ||
    lower.endsWith(".md") ||
    lower.endsWith(".markdown") ||
    lower.endsWith(".csv") ||
    lower.endsWith(".json") ||
    lower.endsWith(".xml") ||
    lower.endsWith(".html")
  ) {
    content = await data.text();
  }

  try {
    await runStorageIngest({
      teamId: ctx.teamId,
      bucketId: storage.bucket,
      objectPath,
      fileName,
      content,
      visibilityScope: "internal",
      replaceMode: true,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Re-index failed";
    const status = message.includes("not configured") ? 503 : 502;
    return NextResponse.json({ error: message }, { status });
  }

  return NextResponse.json({ ok: true, objectPath, fileName });
}