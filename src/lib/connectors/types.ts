export type ConnectorProvider = "google_drive" | "microsoft";

export type ConnectorStatus = "connected" | "disconnected" | "error" | "connecting";

export type BindingSyncMode = "mirror" | "watch";

export type VisibilityScope = "internal" | "public" | "restricted";

export type ConnectorFileIngestStatus =
  | "pending"
  | "indexing"
  | "indexed"
  | "updated"
  | "skipped"
  | "error"
  | "deleted";

export interface DataConnector {
  id: string;
  team_id: string;
  provider: ConnectorProvider;
  integration_account_id: string | null;
  status: ConnectorStatus;
  account_email: string | null;
  last_error: string | null;
  last_synced_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ConnectorBinding {
  id: string;
  connector_id: string;
  team_id: string;
  provider: ConnectorProvider;
  external_id: string;
  drive_id: string | null;
  path_label: string;
  sync_mode: BindingSyncMode;
  include_patterns: string[] | null;
  visibility_scope: VisibilityScope;
  enabled: boolean;
  delta_cursor: string | null;
  last_synced_at: string | null;
  created_at: string;
}

export interface ConnectorFile {
  id: string;
  binding_id: string;
  team_id: string;
  external_file_id: string;
  canonical_file_id: string;
  file_name: string;
  etag: string | null;
  content_hash: string | null;
  ingest_status: ConnectorFileIngestStatus;
  last_synced_at: string | null;
  last_error: string | null;
  deleted_at: string | null;
}

export interface ConnectorRun {
  id: string;
  binding_id: string | null;
  connector_id: string | null;
  team_id: string;
  started_at: string;
  finished_at: string | null;
  status: "running" | "completed" | "failed";
  files_added: number;
  files_updated: number;
  files_skipped: number;
  files_failed: number;
  files_deleted: number;
  log_summary: string | null;
}

export interface RemoteFolderItem {
  id: string;
  name: string;
  folder: boolean;
  driveId?: string;
  type?: string;
  mimeType?: string;
  parentId?: string;
}

export interface RemoteFileChange {
  action: "upsert" | "delete";
  externalFileId: string;
  name: string;
  mimeType?: string;
  etag?: string | null;
  driveId?: string;
  modifiedAt?: string | null;
  downloadHint?: string | null;
  parentId?: string;
}

export const CONNECTOR_PROVIDERS: ConnectorProvider[] = ["google_drive", "microsoft"];

export function isConnectorProvider(value: string): value is ConnectorProvider {
  return value === "google_drive" || value === "microsoft";
}

export function providerLabel(provider: ConnectorProvider): string {
  switch (provider) {
    case "google_drive":
      return "Google Drive";
    case "microsoft":
      return "Microsoft 365";
    default: {
      const _exhaustive: never = provider;
      return _exhaustive;
    }
  }
}
