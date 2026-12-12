-- Desk groups share one knowledge ACL. A desk uses the group or its own settings, never both.

create table if not exists public.client_desk_groups (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  name text not null,
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (team_id, name)
);

create index if not exists client_desk_groups_team_idx on public.client_desk_groups(team_id);

alter table public.client_desk_groups enable row level security;

drop policy if exists client_desk_groups_read on public.client_desk_groups;
create policy client_desk_groups_read
  on public.client_desk_groups for select
  using (public.is_team_member(team_id));

drop policy if exists client_desk_groups_write on public.client_desk_groups;
create policy client_desk_groups_write
  on public.client_desk_groups for insert
  with check (public.is_team_admin(team_id));

drop policy if exists client_desk_groups_update on public.client_desk_groups;
create policy client_desk_groups_update
  on public.client_desk_groups for update
  using (public.is_team_admin(team_id));

drop policy if exists client_desk_groups_delete on public.client_desk_groups;
create policy client_desk_groups_delete
  on public.client_desk_groups for delete
  using (public.is_team_admin(team_id));

alter table public.client_urls
  add column if not exists desk_group_id uuid references public.client_desk_groups(id) on delete set null,
  add column if not exists knowledge_acl_source text not null default 'desk';

alter table public.client_urls
  drop constraint if exists client_urls_knowledge_acl_source_check;

alter table public.client_urls
  add constraint client_urls_knowledge_acl_source_check
  check (knowledge_acl_source in ('desk', 'group'));

create index if not exists client_urls_desk_group_idx on public.client_urls(desk_group_id);
