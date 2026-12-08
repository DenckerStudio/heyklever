-- Data connectors: OAuth-linked sources + folder bindings + file sync state.
-- Reuses integration_accounts for tokens. MVP providers: google_drive, microsoft.

create table if not exists public.data_connectors (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  provider text not null check (provider in ('google_drive', 'microsoft')),
  integration_account_id uuid references public.integration_accounts(id) on delete set null,
  status text not null default 'disconnected' check (status in ('connected', 'disconnected', 'error', 'connecting')),
  account_email text,
  last_error text,
  last_synced_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (team_id, provider)
);

create index if not exists data_connectors_team_idx on public.data_connectors(team_id);
create index if not exists data_connectors_account_idx on public.data_connectors(integration_account_id);

alter table public.data_connectors enable row level security;

drop policy if exists data_connectors_read on public.data_connectors;
create policy data_connectors_read
  on public.data_connectors for select
  using (public.is_team_member(team_id));

drop policy if exists data_connectors_write on public.data_connectors;
create policy data_connectors_write
  on public.data_connectors for insert
  with check (public.is_team_admin(team_id));

drop policy if exists data_connectors_update on public.data_connectors;
create policy data_connectors_update
  on public.data_connectors for update
  using (public.is_team_admin(team_id));

drop policy if exists data_connectors_delete on public.data_connectors;
create policy data_connectors_delete
  on public.data_connectors for delete
  using (public.is_team_admin(team_id));

create table if not exists public.data_connector_bindings (
  id uuid primary key default gen_random_uuid(),
  connector_id uuid not null references public.data_connectors(id) on delete cascade,
  team_id uuid not null references public.teams(id) on delete cascade,
  provider text not null check (provider in ('google_drive', 'microsoft')),
  external_id text not null,
  drive_id text,
  path_label text not null,
  sync_mode text not null default 'mirror' check (sync_mode in ('mirror', 'watch')),
  include_patterns jsonb,
  visibility_scope text not null default 'internal' check (visibility_scope in ('internal', 'public', 'restricted')),
  enabled boolean not null default true,
  delta_cursor text,
  last_synced_at timestamptz,
  notification_channel_id text,
  notification_resource_id text,
  notification_expiration timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists data_connector_bindings_connector_idx on public.data_connector_bindings(connector_id);
create index if not exists data_connector_bindings_team_idx on public.data_connector_bindings(team_id);
create unique index if not exists data_connector_bindings_unique_folder_idx
  on public.data_connector_bindings (connector_id, external_id, (coalesce(drive_id, '')));

alter table public.data_connector_bindings enable row level security;

drop policy if exists data_connector_bindings_read on public.data_connector_bindings;
create policy data_connector_bindings_read
  on public.data_connector_bindings for select
  using (public.is_team_member(team_id));

drop policy if exists data_connector_bindings_write on public.data_connector_bindings;
create policy data_connector_bindings_write
  on public.data_connector_bindings for insert
  with check (public.is_team_admin(team_id));

drop policy if exists data_connector_bindings_update on public.data_connector_bindings;
create policy data_connector_bindings_update
  on public.data_connector_bindings for update
  using (public.is_team_admin(team_id));

drop policy if exists data_connector_bindings_delete on public.data_connector_bindings;
create policy data_connector_bindings_delete
  on public.data_connector_bindings for delete
  using (public.is_team_admin(team_id));

create table if not exists public.data_connector_files (
  id uuid primary key default gen_random_uuid(),
  binding_id uuid not null references public.data_connector_bindings(id) on delete cascade,
  team_id uuid not null references public.teams(id) on delete cascade,
  external_file_id text not null,
  canonical_file_id text not null,
  file_name text not null,
  etag text,
  content_hash text,
  ingest_status text not null default 'pending' check (
    ingest_status in ('pending', 'indexing', 'indexed', 'updated', 'skipped', 'error', 'deleted')
  ),
  last_synced_at timestamptz,
  last_error text,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (binding_id, external_file_id)
);

create index if not exists data_connector_files_binding_idx on public.data_connector_files(binding_id);
create index if not exists data_connector_files_team_idx on public.data_connector_files(team_id);
create index if not exists data_connector_files_canonical_idx on public.data_connector_files(canonical_file_id);

alter table public.data_connector_files enable row level security;

drop policy if exists data_connector_files_read on public.data_connector_files;
create policy data_connector_files_read
  on public.data_connector_files for select
  using (public.is_team_member(team_id));

drop policy if exists data_connector_files_write on public.data_connector_files;
create policy data_connector_files_write
  on public.data_connector_files for insert
  with check (public.is_team_admin(team_id));

drop policy if exists data_connector_files_update on public.data_connector_files;
create policy data_connector_files_update
  on public.data_connector_files for update
  using (public.is_team_admin(team_id));

drop policy if exists data_connector_files_delete on public.data_connector_files;
create policy data_connector_files_delete
  on public.data_connector_files for delete
  using (public.is_team_admin(team_id));

create table if not exists public.data_connector_runs (
  id uuid primary key default gen_random_uuid(),
  binding_id uuid references public.data_connector_bindings(id) on delete set null,
  connector_id uuid references public.data_connectors(id) on delete set null,
  team_id uuid not null references public.teams(id) on delete cascade,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status text not null default 'running' check (status in ('running', 'completed', 'failed')),
  files_added int not null default 0,
  files_updated int not null default 0,
  files_skipped int not null default 0,
  files_failed int not null default 0,
  files_deleted int not null default 0,
  log_summary text
);

create index if not exists data_connector_runs_team_idx on public.data_connector_runs(team_id, started_at desc);
create index if not exists data_connector_runs_binding_idx on public.data_connector_runs(binding_id);

alter table public.data_connector_runs enable row level security;

drop policy if exists data_connector_runs_read on public.data_connector_runs;
create policy data_connector_runs_read
  on public.data_connector_runs for select
  using (public.is_team_member(team_id));

drop policy if exists data_connector_runs_write on public.data_connector_runs;
create policy data_connector_runs_write
  on public.data_connector_runs for insert
  with check (public.is_team_admin(team_id));

drop policy if exists data_connector_runs_update on public.data_connector_runs;
create policy data_connector_runs_update
  on public.data_connector_runs for update
  using (public.is_team_admin(team_id));

grant select, insert, update, delete on public.data_connectors to authenticated, service_role;
grant select, insert, update, delete on public.data_connector_bindings to authenticated, service_role;
grant select, insert, update, delete on public.data_connector_files to authenticated, service_role;
grant select, insert, update, delete on public.data_connector_runs to authenticated, service_role;

comment on table public.data_connectors is 'Per-team OAuth data sources (Google Drive, Microsoft 365). Tokens live on integration_accounts.';
comment on table public.data_connector_bindings is 'Folders/sites mirrored into the team knowledge base.';
comment on table public.data_connector_files is 'Per-file sync state with etag/hash so updates replace rather than duplicate.';
comment on table public.data_connector_runs is 'Sync job summaries for library status and debugging.';
