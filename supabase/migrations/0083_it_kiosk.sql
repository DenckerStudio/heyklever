-- Walk-up IT kiosk: sessions, runbooks, Jira Service Management, Entra settings, heartbeats.

create table if not exists public.kiosk_sessions (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  client_url_id uuid not null references public.client_urls(id) on delete cascade,
  client_code text not null,
  location_id text,
  building text,
  language text not null default 'no',
  status text not null default 'active' check (status in ('active', 'resolved', 'escalated', 'abandoned', 'timed_out')),
  intent text,
  urgency text check (urgency is null or urgency in ('low', 'normal', 'high')),
  transcript text not null default '',
  answer text,
  search_hits jsonb not null default '[]'::jsonb,
  attempted_steps jsonb not null default '[]'::jsonb,
  feedback text check (feedback is null or feedback in ('resolved', 'unresolved', 'escalated')),
  requester_email text,
  requester_name text,
  entra_oid text,
  entra_device_code text,
  entra_expires_at timestamp with time zone,
  ticket_provider text,
  ticket_id text,
  ticket_url text,
  ticket_error text,
  whisper_ready_ms integer,
  started_at timestamp with time zone not null default now(),
  ended_at timestamp with time zone,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now()
);

create index if not exists kiosk_sessions_team_created_idx
  on public.kiosk_sessions(team_id, created_at desc);
create index if not exists kiosk_sessions_location_idx
  on public.kiosk_sessions(team_id, location_id);

create table if not exists public.kiosk_session_events (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.kiosk_sessions(id) on delete cascade,
  team_id uuid not null references public.teams(id) on delete cascade,
  event_type text not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamp with time zone not null default now()
);

create index if not exists kiosk_session_events_session_idx
  on public.kiosk_session_events(session_id, created_at);

create table if not exists public.kiosk_runbooks (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  slug text not null,
  intent text not null,
  title text not null,
  language text not null default 'no',
  prerequisites jsonb not null default '[]'::jsonb,
  steps jsonb not null default '[]'::jsonb,
  escalate_if text not null default '',
  requires_identity boolean not null default false,
  is_published boolean not null default true,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  unique (team_id, slug, language)
);

create index if not exists kiosk_runbooks_team_intent_idx
  on public.kiosk_runbooks(team_id, intent, language);

create table if not exists public.kiosk_itsm_connections (
  team_id uuid primary key references public.teams(id) on delete cascade,
  provider text not null default 'jira_sm' check (provider = 'jira_sm'),
  site_url text not null,
  email text not null,
  api_token text not null,
  project_key text not null,
  issue_type text not null default 'Service request',
  field_mapping jsonb not null default '{}'::jsonb,
  status text not null default 'connected',
  updated_at timestamp with time zone not null default now()
);

comment on column public.kiosk_itsm_connections.field_mapping is
  'Optional Jira text custom field ids: locationField, kioskField, sessionField, languageField, deflectionField, intentField. Empty ids stay in the description.';

create table if not exists public.kiosk_identity_settings (
  team_id uuid primary key references public.teams(id) on delete cascade,
  entra_enabled boolean not null default false,
  tenant_id text,
  client_id text,
  client_secret text,
  updated_at timestamp with time zone not null default now()
);

create table if not exists public.kiosk_heartbeats (
  client_url_id uuid primary key references public.client_urls(id) on delete cascade,
  team_id uuid not null references public.teams(id) on delete cascade,
  client_code text not null,
  location_id text,
  whisper_ready boolean not null default false,
  whisper_ready_ms integer,
  last_error text,
  last_seen_at timestamp with time zone not null default now()
);

create index if not exists kiosk_heartbeats_team_idx on public.kiosk_heartbeats(team_id);

alter table public.kiosk_sessions enable row level security;
alter table public.kiosk_session_events enable row level security;
alter table public.kiosk_runbooks enable row level security;
alter table public.kiosk_itsm_connections enable row level security;
alter table public.kiosk_identity_settings enable row level security;
alter table public.kiosk_heartbeats enable row level security;

create policy "Team members read kiosk sessions"
  on public.kiosk_sessions for select
  to authenticated
  using (public.is_team_member(team_id));

create policy "Team members read kiosk events"
  on public.kiosk_session_events for select
  to authenticated
  using (public.is_team_member(team_id));

create policy "Team members read kiosk runbooks"
  on public.kiosk_runbooks for select
  to authenticated
  using (public.is_team_member(team_id));

create policy "Team admins write kiosk runbooks"
  on public.kiosk_runbooks for insert
  to authenticated
  with check (public.is_team_admin(team_id));

create policy "Team admins update kiosk runbooks"
  on public.kiosk_runbooks for update
  to authenticated
  using (public.is_team_admin(team_id))
  with check (public.is_team_admin(team_id));

create policy "Team admins delete kiosk runbooks"
  on public.kiosk_runbooks for delete
  to authenticated
  using (public.is_team_admin(team_id));

create policy "Team admins read kiosk itsm"
  on public.kiosk_itsm_connections for select
  to authenticated
  using (public.is_team_admin(team_id));

create policy "Team admins write kiosk itsm"
  on public.kiosk_itsm_connections for insert
  to authenticated
  with check (public.is_team_admin(team_id));

create policy "Team admins update kiosk itsm"
  on public.kiosk_itsm_connections for update
  to authenticated
  using (public.is_team_admin(team_id))
  with check (public.is_team_admin(team_id));

create policy "Team admins read kiosk identity"
  on public.kiosk_identity_settings for select
  to authenticated
  using (public.is_team_admin(team_id));

create policy "Team admins write kiosk identity"
  on public.kiosk_identity_settings for insert
  to authenticated
  with check (public.is_team_admin(team_id));

create policy "Team admins update kiosk identity"
  on public.kiosk_identity_settings for update
  to authenticated
  using (public.is_team_admin(team_id))
  with check (public.is_team_admin(team_id));

create policy "Team members read kiosk heartbeats"
  on public.kiosk_heartbeats for select
  to authenticated
  using (public.is_team_member(team_id));

grant select on public.kiosk_sessions to authenticated, service_role;
grant select on public.kiosk_session_events to authenticated, service_role;
grant select, insert, update, delete on public.kiosk_runbooks to authenticated, service_role;
grant select, insert, update, delete on public.kiosk_itsm_connections to authenticated, service_role;
grant select, insert, update, delete on public.kiosk_identity_settings to authenticated, service_role;
grant select on public.kiosk_heartbeats to authenticated, service_role;
grant insert, update, delete on public.kiosk_sessions to service_role;
grant insert, update, delete on public.kiosk_session_events to service_role;
grant insert, update, delete on public.kiosk_heartbeats to service_role;
