-- Knowledge gap dedupe: one pending recommendation per target document (or topic key).

alter table public.content_recommendations
  add column if not exists dedupe_key text;

create unique index if not exists content_recommendations_pending_dedupe_idx
  on public.content_recommendations (team_id, dedupe_key)
  where status = 'pending' and dedupe_key is not null;

comment on column public.content_recommendations.dedupe_key is
  'Stable key (team-scoped) for consolidating multiple topics/clusters into one pending gap, typically file_id or normalized document name.';
