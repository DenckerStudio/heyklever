import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  downloadGoogleFile,
  getGoogleAccessToken,
  getGoogleStartPageToken,
  isUnderGoogleFolder,
  listGoogleChanges,
  listGoogleFilesRecursive,
} from "./google";
import {
  downloadMicrosoftFile,
  listMicrosoftDelta,
  listMicrosoftFolderChildren,
} from "./microsoft-sync";
import { canonicalObjectPath, triggerStorageIngest } from "./ingest";
import { deleteIndexedFile } from "./replace-index";
import type { ConnectorBinding, RemoteFileChange } from "./types";

const BUCKET = () => process.env.SUPABASE_STORAGE_BUCKET || "documents";

export interface SyncResult {
  added: number;
  updated: number;
  skipped: number;
  failed: number;
  deleted: number;
  error?: string;
}

async function loadBinding(
  supabase: SupabaseClient,
  bindingId: string
): Promise<(ConnectorBinding & { connector_status?: string }) | null> {
  const { data } = await supabase
    .from("data_connector_bindings")
    .select("*, data_connectors(status, provider, team_id)")
    .eq("id", bindingId)
    .maybeSingle();
  return (data as ConnectorBinding | null) ?? null;
}

export async function syncBinding(
  supabase: SupabaseClient,
  bindingId: string
): Promise<SyncResult> {
  const admin = createSupabaseAdminClient();
  const binding = await loadBinding(supabase, bindingId);
  if (!binding) {
    return { added: 0, updated: 0, skipped: 0, failed: 0, deleted: 0, error: "Binding not found" };
  }
  if (!binding.enabled) {
    return { added: 0, updated: 0, skipped: 0, failed: 0, deleted: 0, error: "Binding disabled" };
  }

  const { data: run } = await admin
    .from("data_connector_runs")
    .insert({
      binding_id: binding.id,
      connector_id: binding.connector_id,
      team_id: binding.team_id,
      status: "running",
    })
    .select("id")
    .single();

  const stats: SyncResult = { added: 0, updated: 0, skipped: 0, failed: 0, deleted: 0 };

  try {
    const { changes, cursor } = await collectChanges(supabase, binding);

    for (const change of changes) {
      try {
        if (change.action === "delete") {
          await handleDelete(admin, binding, change);
          stats.deleted += 1;
          continue;
        }
        const outcome = await handleUpsert(supabase, admin, binding, change);
        stats[outcome] += 1;
      } catch (error) {
        stats.failed += 1;
        console.error("Connector file sync failed:", change.externalFileId, error);
        await admin.from("data_connector_files").upsert(
          {
            binding_id: binding.id,
            team_id: binding.team_id,
            external_file_id: change.externalFileId,
            canonical_file_id: canonicalObjectPath(
              binding.team_id,
              binding.provider,
              binding.id,
              change.name
            ),
            file_name: change.name,
            ingest_status: "error",
            last_error: error instanceof Error ? error.message : "Sync failed",
            updated_at: new Date().toISOString(),
          },
          { onConflict: "binding_id,external_file_id" }
        );
      }
    }

    await admin
      .from("data_connector_bindings")
      .update({
        delta_cursor: cursor,
        last_synced_at: new Date().toISOString(),
      })
      .eq("id", binding.id);

    await admin
      .from("data_connectors")
      .update({
        last_synced_at: new Date().toISOString(),
        last_error: null,
        status: "connected",
        updated_at: new Date().toISOString(),
      })
      .eq("id", binding.connector_id);

    if (run?.id) {
      await admin
        .from("data_connector_runs")
        .update({
          status: "completed",
          finished_at: new Date().toISOString(),
          files_added: stats.added,
          files_updated: stats.updated,
          files_skipped: stats.skipped,
          files_failed: stats.failed,
          files_deleted: stats.deleted,
          log_summary: `Synced ${changes.length} change(s)`,
        })
        .eq("id", run.id);
    }

    return stats;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Sync failed";
    stats.error = message;
    await admin
      .from("data_connectors")
      .update({ last_error: message, status: "error", updated_at: new Date().toISOString() })
      .eq("id", binding.connector_id);
    if (run?.id) {
      await admin
        .from("data_connector_runs")
        .update({
          status: "failed",
          finished_at: new Date().toISOString(),
          log_summary: message,
          files_added: stats.added,
          files_updated: stats.updated,
          files_skipped: stats.skipped,
          files_failed: stats.failed,
          files_deleted: stats.deleted,
        })
        .eq("id", run.id);
    }
    return stats;
  }
}

async function collectChanges(
  supabase: SupabaseClient,
  binding: ConnectorBinding
): Promise<{ changes: RemoteFileChange[]; cursor: string | null }> {
  if (binding.provider === "google_drive") {
    const token = await getGoogleAccessToken(supabase, binding.team_id);
    if (!token) throw new Error("Google Drive is not connected");
    if (binding.delta_cursor) {
      const result = await listGoogleChanges(token, binding.delta_cursor);
      const known = await supabase
        .from("data_connector_files")
        .select("external_file_id")
        .eq("binding_id", binding.id);
      const knownIds = new Set((known.data ?? []).map((row) => row.external_file_id as string));
      const scoped: RemoteFileChange[] = [];
      for (const change of result.changes) {
        const tracked = knownIds.has(change.externalFileId);
        if (change.action === "delete") {
          if (tracked) scoped.push(change);
          continue;
        }
        const inside = await isUnderGoogleFolder(
          token,
          change.externalFileId,
          binding.external_id,
          change.parentId
        );
        if (inside) {
          scoped.push(change);
        } else if (tracked) {
          scoped.push({ ...change, action: "delete" });
        }
      }
      return { changes: scoped, cursor: result.newToken };
    }
    const files = await listGoogleFilesRecursive(token, binding.external_id);
    const start = await getGoogleStartPageToken(token);
    return { changes: files, cursor: start };
  }

  if (binding.provider === "microsoft") {
    const driveId = binding.drive_id;
    if (!driveId) throw new Error("Microsoft binding is missing driveId");
    if (binding.delta_cursor) {
      const result = await listMicrosoftDelta(
        supabase,
        binding.team_id,
        driveId,
        binding.external_id,
        binding.delta_cursor
      );
      return { changes: result.changes, cursor: result.newCursor };
    }
    const files = await listMicrosoftFolderChildren(
      supabase,
      binding.team_id,
      driveId,
      binding.external_id
    );
    try {
      const primed = await listMicrosoftDelta(
        supabase,
        binding.team_id,
        driveId,
        binding.external_id,
        null
      );
      return { changes: files, cursor: primed.newCursor };
    } catch {
      return { changes: files, cursor: binding.delta_cursor };
    }
  }

  const _exhaustive: never = binding.provider;
  return _exhaustive;
}

async function handleDelete(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  binding: ConnectorBinding,
  change: RemoteFileChange
) {
  const { data: existing } = await admin
    .from("data_connector_files")
    .select("canonical_file_id")
    .eq("binding_id", binding.id)
    .eq("external_file_id", change.externalFileId)
    .maybeSingle();

  if (existing?.canonical_file_id) {
    await deleteIndexedFile(binding.team_id, existing.canonical_file_id as string);
    const bucket = BUCKET();
    await admin.storage.from(bucket).remove([existing.canonical_file_id as string]);
  }

  await admin
    .from("data_connector_files")
    .update({
      ingest_status: "deleted",
      deleted_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("binding_id", binding.id)
    .eq("external_file_id", change.externalFileId);
}

async function handleUpsert(
  supabase: SupabaseClient,
  admin: ReturnType<typeof createSupabaseAdminClient>,
  binding: ConnectorBinding,
  change: RemoteFileChange
): Promise<"added" | "updated" | "skipped"> {
  const objectPath = canonicalObjectPath(
    binding.team_id,
    binding.provider,
    binding.id,
    change.name
  );

  const { data: existing } = await admin
    .from("data_connector_files")
    .select("id, etag, canonical_file_id, ingest_status")
    .eq("binding_id", binding.id)
    .eq("external_file_id", change.externalFileId)
    .maybeSingle();

  const unchanged =
    existing &&
    change.etag &&
    existing.etag === change.etag &&
    existing.ingest_status !== "error";
  if (unchanged) {
    return "skipped";
  }

  const { buffer, contentType } = await downloadChange(supabase, binding, change);
  const bucket = BUCKET();
  const { error: uploadError } = await admin.storage.from(bucket).upload(objectPath, buffer, {
    contentType,
    upsert: true,
  });
  if (uploadError) throw new Error(uploadError.message);

  const isUpdate = Boolean(existing);
  await triggerStorageIngest({
    teamId: binding.team_id,
    objectPath,
    bucketId: bucket,
    fileName: change.name,
    visibilityScope: binding.visibility_scope,
    contentHash: change.etag,
    externalFileId: change.externalFileId,
    sourceConnectorId: binding.connector_id,
    source: binding.provider,
    replaceMode: isUpdate,
  });

  await admin.from("data_connector_files").upsert(
    {
      binding_id: binding.id,
      team_id: binding.team_id,
      external_file_id: change.externalFileId,
      canonical_file_id: objectPath,
      file_name: change.name,
      etag: change.etag ?? null,
      content_hash: change.etag ?? null,
      ingest_status: isUpdate ? "updated" : "indexing",
      last_synced_at: new Date().toISOString(),
      last_error: null,
      deleted_at: null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "binding_id,external_file_id" }
  );

  return isUpdate ? "updated" : "added";
}

async function downloadChange(
  supabase: SupabaseClient,
  binding: ConnectorBinding,
  change: RemoteFileChange
): Promise<{ buffer: ArrayBuffer; contentType: string }> {
  if (binding.provider === "google_drive") {
    const token = await getGoogleAccessToken(supabase, binding.team_id);
    if (!token) throw new Error("Google Drive is not connected");
    const downloaded = await downloadGoogleFile(token, change.externalFileId, change.mimeType);
    return { buffer: downloaded.buffer, contentType: downloaded.contentType };
  }
  const driveId = change.driveId || binding.drive_id;
  if (!driveId) throw new Error("Missing driveId for Microsoft download");
  return downloadMicrosoftFile(supabase, binding.team_id, driveId, change.externalFileId);
}

export async function syncConnector(
  supabase: SupabaseClient,
  connectorId: string
): Promise<SyncResult> {
  const { data: bindings, error } = await supabase
    .from("data_connector_bindings")
    .select("id")
    .eq("connector_id", connectorId)
    .eq("enabled", true);

  if (error) throw error;
  const totals: SyncResult = { added: 0, updated: 0, skipped: 0, failed: 0, deleted: 0 };
  for (const row of bindings ?? []) {
    const result = await syncBinding(supabase, row.id as string);
    totals.added += result.added;
    totals.updated += result.updated;
    totals.skipped += result.skipped;
    totals.failed += result.failed;
    totals.deleted += result.deleted;
    if (result.error) totals.error = result.error;
  }
  return totals;
}

export async function syncTeam(
  supabase: SupabaseClient,
  teamId: string
): Promise<SyncResult> {
  const { data: bindings, error } = await supabase
    .from("data_connector_bindings")
    .select("id")
    .eq("team_id", teamId)
    .eq("enabled", true);

  if (error) throw error;
  const totals: SyncResult = { added: 0, updated: 0, skipped: 0, failed: 0, deleted: 0 };
  for (const row of bindings ?? []) {
    const result = await syncBinding(supabase, row.id as string);
    totals.added += result.added;
    totals.updated += result.updated;
    totals.skipped += result.skipped;
    totals.failed += result.failed;
    totals.deleted += result.deleted;
    if (result.error) totals.error = result.error;
  }
  return totals;
}
