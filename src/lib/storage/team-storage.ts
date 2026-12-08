import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseSecretKey, secretSupabaseClientOptions } from "@/lib/supabase/keys";

export type CreateSupabaseFolderResult = {
  success: boolean;
  message?: string;
  folderId?: string;
  folderName?: string;
  folderUrl?: string;
  publicFolderId?: string;
  privateFolderId?: string;
  storageBucket?: string;
};

export type TeamStorageContext = {
  teamId: string;
  bucket: string;
  basePath: string;
  admin: SupabaseClient;
};

export type ListedStorageFile = {
  name: string;
  id: string;
  type: "file" | "folder";
  updated_at: string;
  created_at: string;
  metadata: { size: number; mimetype: string | null } | null;
};

function getStorageAdmin(): SupabaseClient {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL as string;
  const serviceKey = getSupabaseSecretKey();
  if (!supabaseUrl || !serviceKey) {
    throw new Error("Supabase env not configured");
  }
  return createClient(supabaseUrl, serviceKey, secretSupabaseClientOptions(serviceKey));
}

export function getDefaultBucket(): string {
  const bucket = process.env.SUPABASE_STORAGE_BUCKET;
  if (!bucket) {
    throw new Error("SUPABASE_STORAGE_BUCKET is not configured");
  }
  return bucket;
}

export async function getTeamStorageContext(
  teamId: string
): Promise<TeamStorageContext | null> {
  const admin = getStorageAdmin();
  const { data: teamFolder, error } = await admin
    .from("team_folders")
    .select("team_id, folder_id, storage_bucket")
    .eq("team_id", teamId)
    .eq("provider", "supabase_storage")
    .maybeSingle();

  if (error || !teamFolder) {
    return null;
  }

  const bucket = teamFolder.storage_bucket || getDefaultBucket();
  const basePath = teamFolder.folder_id || `teams/${teamId}`;
  return { teamId, bucket, basePath, admin };
}

/** Resolve a storage object key from scope + path relative to the team root (MinIO-compatible layout under teams/{id}). */
export function resolveObjectKey(
  ctx: TeamStorageContext,
  scope: string,
  relativePath: string,
  userId?: string
): string {
  const rel = relativePath.replace(/^\/+/, "").replace(/\/+$/, "");

  if (scope === "members" && userId) {
    const memberBase = `${ctx.basePath}/Members/${userId}`;
    return rel ? `${memberBase}/${rel}` : memberBase;
  }

  return rel ? `${ctx.basePath}/${rel}` : ctx.basePath;
}

/** Prefix used for list API (relative segment under team, for response mapping). */
export function resolveListPrefix(
  ctx: TeamStorageContext,
  scope: string,
  path: string,
  userId?: string
): { storagePrefix: string; displayPrefix: string } {
  let basePrefix = "";
  if (scope === "members" && userId) {
    basePrefix = `Members/${userId}`;
  }
  const displayPrefix = path
    ? basePrefix
      ? `${basePrefix}/${path}`
      : path
    : basePrefix;
  const storagePrefix = resolveObjectKey(ctx, scope, displayPrefix, userId);
  const normalized =
    storagePrefix && !storagePrefix.endsWith("/") ? `${storagePrefix}/` : storagePrefix;
  return { storagePrefix: normalized, displayPrefix };
}

export async function ensureStorageBucket(admin: SupabaseClient, bucket: string): Promise<void> {
  await admin.storage.createBucket(bucket, { public: false }).catch(() => {});
}

export async function createSupabaseStorageFolder(
  teamId: string,
  teamName: string
): Promise<CreateSupabaseFolderResult> {
  try {
    const admin = getStorageAdmin();
    const bucket = getDefaultBucket();

    await ensureStorageBucket(admin, bucket);

    const basePath = `teams/${teamId}`;
    const keepPath = `${basePath}/.keep`;

    const { data: existingFiles } = await admin.storage.from(bucket).list(basePath);

    if (existingFiles && existingFiles.length > 0) {
      return {
        success: true,
        folderId: basePath,
        folderName: `${teamName} - Supabase`,
        folderUrl: `supabase://${bucket}/${basePath}`,
        publicFolderId: basePath,
        privateFolderId: basePath,
        storageBucket: bucket,
      };
    }

    await admin.storage
      .from(bucket)
      .upload(keepPath, "", { upsert: true, contentType: "text/plain" });

    return {
      success: true,
      folderId: basePath,
      folderName: `${teamName} - Supabase`,
      folderUrl: `supabase://${bucket}/${basePath}`,
      publicFolderId: basePath,
      privateFolderId: basePath,
      storageBucket: bucket,
    };
  } catch (error) {
    return {
      success: false,
      message: `Failed to create Supabase storage folder: ${error instanceof Error ? error.message : "Unknown error"}`,
    };
  }
}

function mapListItem(
  item: {
    name: string;
    id: string | null;
    updated_at?: string | null;
    created_at?: string | null;
    metadata?: { size?: number; mimetype?: string | null } | null;
  },
  name: string
): ListedStorageFile {
  const meta = item.metadata;
  return {
    name,
    id: item.id || name,
    type: "file",
    updated_at: item.updated_at || new Date().toISOString(),
    created_at: item.created_at || new Date().toISOString(),
    metadata: {
      size: meta?.size ?? 0,
      mimetype: meta?.mimetype ?? null,
    },
  };
}

/** List immediate children at a storage folder prefix (trailing slash optional). */
export async function listImmediateChildren(
  ctx: TeamStorageContext,
  storagePrefix: string
): Promise<ListedStorageFile[]> {
  const path = storagePrefix.replace(/\/$/, "") || ctx.basePath;
  const { data: listed, error } = await ctx.admin.storage
    .from(ctx.bucket)
    .list(path, { limit: 500, offset: 0 });

  if (error) {
    throw error;
  }

  const result: ListedStorageFile[] = [];
  for (const item of listed || []) {
    if (item.name === ".keep" || item.name === ".emptyFolderPlaceholder") continue;
    const isFolder = item.id === null;
    if (isFolder) {
      result.push({
        name: item.name,
        id: `folder-${item.name}`,
        type: "folder",
        updated_at: item.updated_at || new Date().toISOString(),
        created_at: item.created_at || new Date().toISOString(),
        metadata: null,
      });
    } else {
      result.push(mapListItem(item, item.name));
    }
  }
  return result;
}

export async function createSignedUpload(
  ctx: TeamStorageContext,
  objectKey: string,
  _expiresInSeconds = 900
): Promise<{ signedUrl: string; token: string; path: string }> {
  const { data, error } = await ctx.admin.storage
    .from(ctx.bucket)
    .createSignedUploadUrl(objectKey, { upsert: true });

  if (error || !data) {
    throw error ?? new Error("Failed to create signed upload URL");
  }

  return {
    signedUrl: data.signedUrl,
    token: data.token,
    path: objectKey,
  };
}

export async function downloadObject(
  ctx: TeamStorageContext,
  objectKey: string
): Promise<{ data: Blob; error: Error | null }> {
  const { data, error } = await ctx.admin.storage.from(ctx.bucket).download(objectKey);
  return { data: data as Blob, error: error as Error | null };
}

export async function findObjectByFileName(
  ctx: TeamStorageContext,
  fileName: string
): Promise<string | null> {
  const { data, error } = await ctx.admin.storage
    .from(ctx.bucket)
    .list(ctx.basePath, { limit: 1000, search: fileName });

  if (error || !data?.length) {
    return null;
  }

  for (const item of data) {
    if (item.name === fileName && item.id !== null) {
      return `${ctx.basePath}/${fileName}`;
    }
  }

  return null;
}

export async function removeObject(ctx: TeamStorageContext, objectKey: string): Promise<void> {
  const { error } = await ctx.admin.storage.from(ctx.bucket).remove([objectKey]);
  if (error) {
    throw error;
  }
}

export async function listAllObjectKeysUnderPrefix(
  ctx: TeamStorageContext,
  prefix: string
): Promise<string[]> {
  const normalized = prefix.endsWith("/") ? prefix : `${prefix}/`;
  const keys: string[] = [];
  await walkPrefix(ctx, normalized, keys);
  return keys;
}

async function walkPrefix(
  ctx: TeamStorageContext,
  prefix: string,
  keys: string[]
): Promise<void> {
  const folder = prefix.replace(/\/$/, "");
  const { data: listed, error } = await ctx.admin.storage
    .from(ctx.bucket)
    .list(folder, { limit: 1000 });

  if (error || !listed) {
    return;
  }

  for (const item of listed) {
    if (item.id === null) {
      await walkPrefix(ctx, `${folder}/${item.name}`, keys);
    } else {
      keys.push(`${folder}/${item.name}`);
    }
  }
}

export async function removeFolder(ctx: TeamStorageContext, folderPrefix: string): Promise<void> {
  const keys = await listAllObjectKeysUnderPrefix(ctx, folderPrefix);
  const placeholder = folderPrefix.endsWith("/")
    ? `${folderPrefix}.keep`
    : `${folderPrefix}/.keep`;
  keys.push(placeholder);

  if (keys.length > 0) {
    const { error } = await ctx.admin.storage.from(ctx.bucket).remove(keys);
    if (error) {
      throw error;
    }
  }
}

export async function moveObject(
  ctx: TeamStorageContext,
  sourceKey: string,
  destKey: string
): Promise<void> {
  const { error } = await ctx.admin.storage.from(ctx.bucket).move(sourceKey, destKey);
  if (error) {
    throw error;
  }
}

export async function uploadEmptyFile(ctx: TeamStorageContext, objectKey: string): Promise<void> {
  const { error } = await ctx.admin.storage
    .from(ctx.bucket)
    .upload(objectKey, "", { upsert: true, contentType: "text/plain" });
  if (error) {
    throw error;
  }
}