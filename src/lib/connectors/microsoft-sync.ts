import type { SupabaseClient } from "@supabase/supabase-js";
import { callMicrosoftGraph, getMicrosoftAccessToken } from "@/lib/integrations/microsoft";
import type { RemoteFileChange } from "./types";

export function microsoftOAuthClient(): { clientId: string; clientSecret: string } | null {
  const clientId =
    process.env.MICROSOFT_CLIENT_ID ||
    process.env.AZURE_AD_CLIENT_ID ||
    process.env.AZURE_CLIENT_ID;
  const clientSecret =
    process.env.MICROSOFT_CLIENT_SECRET ||
    process.env.AZURE_AD_CLIENT_SECRET ||
    process.env.AZURE_CLIENT_SECRET;
  if (!clientId || !clientSecret) return null;
  return { clientId, clientSecret };
}

interface GraphItem {
  id: string;
  name: string;
  file?: { mimeType?: string; hashes?: { quickXorHash?: string } };
  folder?: { childCount?: number };
  deleted?: { state?: string };
  parentReference?: { driveId?: string };
  eTag?: string;
  lastModifiedDateTime?: string;
  "@microsoft.graph.downloadUrl"?: string;
}

export async function listMicrosoftDelta(
  supabase: SupabaseClient,
  teamId: string,
  driveId: string,
  itemId: string,
  cursor: string | null
): Promise<{ changes: RemoteFileChange[]; newCursor: string }> {
  const changes: RemoteFileChange[] = [];
  let url = cursor
    ? cursor
    : `/drives/${driveId}/items/${itemId}/delta?$select=id,name,file,folder,deleted,parentReference,eTag,lastModifiedDateTime`;

  for (let i = 0; i < 12; i++) {
    const page = (await callMicrosoftGraph(supabase, teamId, url)) as {
      value?: GraphItem[];
      "@odata.nextLink"?: string;
      "@odata.deltaLink"?: string;
    };

    for (const item of page.value ?? []) {
      if (item.folder) continue;
      if (item.deleted) {
        changes.push({
          action: "delete",
          externalFileId: item.id,
          name: item.name,
          driveId: item.parentReference?.driveId || driveId,
        });
        continue;
      }
      if (!item.file) continue;
      changes.push({
        action: "upsert",
        externalFileId: item.id,
        name: item.name,
        mimeType: item.file.mimeType,
        etag: item.eTag ?? item.file.hashes?.quickXorHash ?? item.lastModifiedDateTime ?? null,
        driveId: item.parentReference?.driveId || driveId,
        modifiedAt: item.lastModifiedDateTime ?? null,
        downloadHint: item["@microsoft.graph.downloadUrl"] ?? null,
      });
    }

    if (page["@odata.nextLink"]) {
      url = page["@odata.nextLink"];
      continue;
    }
    const deltaLink = page["@odata.deltaLink"];
    if (!deltaLink) {
      throw new Error("Microsoft delta response missing deltaLink");
    }
    return { changes, newCursor: deltaLink };
  }

  throw new Error("Microsoft delta pagination exceeded limit");
}

export async function listMicrosoftFolderChildren(
  supabase: SupabaseClient,
  teamId: string,
  driveId: string,
  itemId: string,
  maxFiles = 400
): Promise<RemoteFileChange[]> {
  const results: RemoteFileChange[] = [];
  const queue: Array<{ driveId: string; itemId: string }> = [{ driveId, itemId }];
  const seen = new Set<string>();

  while (queue.length > 0 && results.length < maxFiles) {
    const current = queue.shift()!;
    let endpoint =
      current.itemId === "root"
        ? `/drives/${current.driveId}/root/children`
        : `/drives/${current.driveId}/items/${current.itemId}/children`;

    for (let i = 0; i < 8 && results.length < maxFiles; i++) {
      const page = (await callMicrosoftGraph(supabase, teamId, endpoint)) as {
        value?: GraphItem[];
        "@odata.nextLink"?: string;
      };
      for (const item of page.value ?? []) {
        if (seen.has(item.id)) continue;
        seen.add(item.id);
        const itemDrive = item.parentReference?.driveId || current.driveId;
        if (item.folder) {
          queue.push({ driveId: itemDrive, itemId: item.id });
        } else if (item.file) {
          results.push({
            action: "upsert",
            externalFileId: item.id,
            name: item.name,
            mimeType: item.file.mimeType,
            etag: item.eTag ?? item.lastModifiedDateTime ?? null,
            driveId: itemDrive,
            modifiedAt: item.lastModifiedDateTime ?? null,
          });
        }
      }
      if (!page["@odata.nextLink"]) break;
      endpoint = page["@odata.nextLink"];
    }
  }

  return results;
}

export async function downloadMicrosoftFile(
  supabase: SupabaseClient,
  teamId: string,
  driveId: string,
  itemId: string
): Promise<{ buffer: ArrayBuffer; contentType: string }> {
  const token = await getMicrosoftAccessToken(supabase, teamId);
  if (!token) throw new Error("Failed to get Microsoft access token");
  const res = await fetch(
    `https://graph.microsoft.com/v1.0/drives/${driveId}/items/${itemId}/content`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  if (!res.ok) {
    throw new Error(`Microsoft download failed (${res.status}): ${await res.text()}`);
  }
  return {
    buffer: await res.arrayBuffer(),
    contentType: res.headers.get("content-type") || "application/octet-stream",
  };
}
