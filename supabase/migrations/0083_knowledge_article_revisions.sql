-- Review queue for AI-normalized kiosk articles.
-- Raw files stay internal until a team member approves a canonical how-to.

create table if not exists public.knowledge_article_revisions (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  source_file_id text not null,
  source_file_name text,
  source_content_hash text,
  proposed_title text not null default '',
  proposed_markdown text not null default '',
  proposed_metadata jsonb not null default '{}'::jsonb,
  quality_report jsonb not null default '{}'::jsonb,
  status text not null default 'pending_review'
    check (status in ('pending_review', 'approved', 'rejected', 'superseded')),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  rejection_reason text,
  published_object_path text,
  n8n_execution_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists knowledge_article_revisions_team_status_idx
  on public.knowledge_article_revisions (team_id, status, created_at desc);

create unique index if not exists knowledge_article_revisions_one_pending_idx
  on public.knowledge_article_revisions (team_id, source_file_id)
  where status = 'pending_review';

alter table public.knowledge_article_revisions enable row level security;

drop policy if exists knowledge_article_revisions_select on public.knowledge_article_revisions;
create policy knowledge_article_revisions_select
  on public.knowledge_article_revisions for select
  to authenticated
  using (public.is_team_member(team_id));

drop policy if exists knowledge_article_revisions_insert on public.knowledge_article_revisions;
create policy knowledge_article_revisions_insert
  on public.knowledge_article_revisions for insert
  to authenticated
  with check (public.is_team_member(team_id));

drop policy if exists knowledge_article_revisions_update on public.knowledge_article_revisions;
create policy knowledge_article_revisions_update
  on public.knowledge_article_revisions for update
  to authenticated
  using (public.is_team_member(team_id))
  with check (public.is_team_member(team_id));

grant select, insert, update on public.knowledge_article_revisions to authenticated, service_role;

comment on table public.knowledge_article_revisions is
  'AI-proposed canonical kiosk articles. Public indexing happens only after a team member approves.';
