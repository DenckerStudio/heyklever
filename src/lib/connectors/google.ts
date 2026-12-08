import type { SupabaseClient } from "@supabase/supabase-js";
import type { RemoteFileChange, RemoteFolderItem } from "./types";

const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const DRIVE_API = "https://www.googleapis.com/drive/v3";

export function googleOAuthClient(): { clientId: string; clientSecret: string } | null {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) return null;
  return { clientId, clientSecret };
}

export async function getGoogleAccessToken(
  supabase: SupabaseClient,
  teamId: string
): Promise<string | null> {
  const { data: account, error } = await supabase
    .from("integration_accounts")
    .select("*")
    .eq("team_id", teamId)
    .eq("provider", "google_drive")
    .maybeSingle();

  if (error || !account) return null;

  const expiresAt = account.expires_at ? new Date(account.expires_at).getTime() : 0;
  const buffer = 5 * 60 * 1000;
  if (account.access_token && expiresAt > Date.now() + buffer) {
    return account.access_token as string;
  }

  if (!account.refresh_token) return null;

  const env = googleOAuthClient();
  const clientId = (account.client_id as string | null) || env?.clientId;
  const clientSecret = (account.client_secret as string | null) || env?.clientSecret;
  if (!clientId || !clientSecret) return null;

  const response = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: "refresh_token",
      refresh_token: account.refresh_token as string,
    }),
  });

  if (!response.ok) {
    console.error("Failed to refresh Google token:", await response.text());
    return null;
  }

  const data = (await response.json()) as {
    access_token: string;
    expires_in: number;
    refresh_token?: string;
  };

  await supabase
    .from("integration_accounts")
    .update({
      access_token: data.access_token,
      refresh_token: data.refresh_token || account.refresh_token,
      expires_at: new Date(Date.now() + data.expires_in * 1000).toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("id", account.id);

  return data.access_token;
}

async function driveFetch(token: string, path: string): Promise<Response> {
  return fetch(path.startsWith("http") ? path : `${DRIVE_API}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function listGoogleFolders(
  token: string,
  folderId = "root"
): Promise<RemoteFolderItem[]> {
  const q = encodeURIComponent(
    `'${folderId}' in parents and trashed = false`
  );
  const fields = "files(id,name,mimeType,parents)";
  const res = await driveFetch(
    token,
    `/files?q=${q}&fields=${fields}&pageSize=100&orderBy=folder,name&supportsAllDrives=true&includeItemsFromAllDrives=true`
  );
  if (!res.ok) {
    throw new Error(`Google Drive list failed: ${await res.text()}`);
  }
  const data = (await res.json()) as {
    files?: Array<{ id: string; name: string; mimeType: string; parents?: string[] }>;
  };
  return (data.files ?? []).map((file) => ({
    id: file.id,
    name: file.name,
    folder: file.mimeType === "application/vnd.google-apps.folder",
    mimeType: file.mimeType,
    parentId: file.parents?.[0],
    type: file.mimeType === "application/vnd.google-apps.folder" ? "folder" : "file",
  }));
}

export async function listGoogleFilesRecursive(
  token: string,
  folderId: string,
  maxFiles = 400
): Promise<RemoteFileChange[]> {
  const results: RemoteFileChange[] = [];
  const queue = [folderId];
  const seen = new Set<string>();

  while (queue.length > 0 && results.length < maxFiles) {
    const current = queue.shift()!;
    let pageToken: string | undefined;
    do {
      const q = encodeURIComponent(`'${current}' in parents and trashed = false`);
      const url =
        `/files?q=${q}&fields=nextPageToken,files(id,name,mimeType,md5Checksum,modifiedTime,parents)` +
        `&pageSize=100&supportsAllDrives=true&includeItemsFromAllDrives=true` +
        (pageToken ? `&pageToken=${pageToken}` : "");
      const res = await driveFetch(token, url);
      if (!res.ok) throw new Error(`Google Drive list failed: ${await res.text()}`);
      const data = (await res.json()) as {
        nextPageToken?: string;
        files?: Array<{
          id: string;
          name: string;
          mimeType: string;
          md5Checksum?: string;
          modifiedTime?: string;
        }>;
      };
      for (const file of data.files ?? []) {
        if (seen.has(file.id)) continue;
        seen.add(file.id);
        if (file.mimeType === "application/vnd.google-apps.folder") {
          queue.push(file.id);
        } else {
          results.push({
            action: "upsert",
            externalFileId: file.id,
            name: file.name,
            mimeType: file.mimeType,
            etag: file.md5Checksum ?? file.modifiedTime ?? null,
            modifiedAt: file.modifiedTime ?? null,
          });
        }
      }
      pageToken = data.nextPageToken;
    } while (pageToken && results.length < maxFiles);
  }

  return results;
}

const EXPORT_MIME: Record<string, { mime: string; ext: string }> = {
  "application/vnd.google-apps.document": {
    mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ext: ".docx",
  },
  "application/vnd.google-apps.spreadsheet": {
    mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ext: ".xlsx",
  },
  "application/vnd.google-apps.presentation": {
    mime: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    ext: ".pptx",
  },
};

export async function downloadGoogleFile(
  token: string,
  fileId: string,
  mimeType?: string
): Promise<{ buffer: ArrayBuffer; contentType: string; fileNameHint?: string }> {
  const exportSpec = mimeType ? EXPORT_MIME[mimeType] : undefined;
  const url = exportSpec
    ? `${DRIVE_API}/files/${fileId}/export?mimeType=${encodeURIComponent(exportSpec.mime)}`
    : `${DRIVE_API}/files/${fileId}?alt=media`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) {
    throw new Error(`Google Drive download failed (${res.status}): ${await res.text()}`);
  }
  return {
    buffer: await res.arrayBuffer(),
    contentType: res.headers.get("content-type") || exportSpec?.mime || "application/octet-stream",
    fileNameHint: exportSpec?.ext,
  };
}

export async function getGoogleStartPageToken(token: string): Promise<string> {
  const res = await driveFetch(token, "/changes/startPageToken?supportsAllDrives=true");
  if (!res.ok) throw new Error(`Google startPageToken failed: ${await res.text()}`);
  const data = (await res.json()) as { startPageToken: string };
  return data.startPageToken;
}

export async function listGoogleChanges(
  token: string,
  pageToken: string
): Promise<{ changes: RemoteFileChange[]; newToken: string }> {
  const changes: RemoteFileChange[] = [];
  let tokenCursor = pageToken;
  let newStart = pageToken;

  for (let i = 0; i < 10; i++) {
    const res = await driveFetch(
      token,
      `/changes?pageToken=${encodeURIComponent(tokenCursor)}&pageSize=100&supportsAllDrives=true&includeItemsFromAllDrives=true&fields=nextPageToken,newStartPageToken,changes(fileId,removed,file(id,name,mimeType,md5Checksum,modifiedTime,trashed,parents))`
    );
    if (!res.ok) throw new Error(`Google changes failed: ${await res.text()}`);
    const data = (await res.json()) as {
      nextPageToken?: string;
      newStartPageToken?: string;
      changes?: Array<{
        fileId: string;
        removed?: boolean;
        file?: {
          id: string;
          name: string;
          mimeType: string;
          md5Checksum?: string;
          modifiedTime?: string;
          trashed?: boolean;
          parents?: string[];
        };
      }>;
    };

    for (const change of data.changes ?? []) {
      const parentId = change.file?.parents?.[0];
      if (change.removed || change.file?.trashed) {
        changes.push({
          action: "delete",
          externalFileId: change.fileId,
          name: change.file?.name ?? change.fileId,
          parentId,
        });
        continue;
      }
      if (!change.file || change.file.mimeType === "application/vnd.google-apps.folder") continue;
      changes.push({
        action: "upsert",
        externalFileId: change.file.id,
        name: change.file.name,
        mimeType: change.file.mimeType,
        etag: change.file.md5Checksum ?? change.file.modifiedTime ?? null,
        modifiedAt: change.file.modifiedTime ?? null,
        parentId,
      });
    }

    if (data.newStartPageToken) newStart = data.newStartPageToken;
    if (!data.nextPageToken) break;
    tokenCursor = data.nextPageToken;
  }

  return { changes, newToken: newStart };
}

async function getGoogleParents(
  token: string,
  fileId: string,
  cache: Map<string, string[]>
): Promise<string[]> {
  const cached = cache.get(fileId);
  if (cached) return cached;
  const res = await driveFetch(token, `/files/${fileId}?fields=id,parents&supportsAllDrives=true`);
  if (!res.ok) {
    cache.set(fileId, []);
    return [];
  }
  const data = (await res.json()) as { parents?: string[] };
  const parents = data.parents ?? [];
  cache.set(fileId, parents);
  return parents;
}

/** True when the file lives in the bound folder (or any nested child of it). */
export async function isUnderGoogleFolder(
  token: string,
  fileId: string,
  rootFolderId: string,
  parentHint?: string
): Promise<boolean> {
  if (!rootFolderId || rootFolderId === "root") return true;
  if (fileId === rootFolderId || parentHint === rootFolderId) return true;

  const cache = new Map<string, string[]>();
  const seen = new Set<string>();
  let current = parentHint || fileId;

  for (let i = 0; i < 25; i++) {
    if (!current || current === "root") return false;
    if (current === rootFolderId) return true;
    if (seen.has(current)) return false;
    seen.add(current);
    const parents = await getGoogleParents(token, current, cache);
    if (parents.includes(rootFolderId)) return true;
    current = parents[0];
  }
  return false;
}

export async function watchGoogleFolder(
  token: string,
  folderId: string,
  webhookUrl: string,
  channelId: string,
  channelToken: string
): Promise<{ id: string; resourceId: string; expiration: string | null } | null> {
  if (!webhookUrl.startsWith("https://")) return null;

  const res = await fetch(`${DRIVE_API}/files/${folderId}/watch?supportsAllDrives=true`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      id: channelId,
      type: "web_hook",
      address: webhookUrl,
      token: channelToken,
    }),
  });

  if (!res.ok) {
    console.warn("Google Drive watch failed:", await res.text());
    return null;
  }

  const data = (await res.json()) as { id: string; resourceId: string; expiration?: string };
  return {
    id: data.id,
    resourceId: data.resourceId,
    expiration: data.expiration ? new Date(Number(data.expiration)).toISOString() : null,
  };
}
