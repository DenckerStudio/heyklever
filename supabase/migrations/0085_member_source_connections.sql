-- Any team member can connect Google Drive or Microsoft and keep folders in sync.
-- Platform OAuth credentials stay in server env. This does not grant billing or team-admin rights.

drop policy if exists integration_accounts_write on public.integration_accounts;
create policy integration_accounts_write
  on public.integration_accounts for insert
  to authenticated
  with check (public.is_team_member(team_id));

drop policy if exists integration_accounts_update on public.integration_accounts;
create policy integration_accounts_update
  on public.integration_accounts for update
  to authenticated
  using (public.is_team_member(team_id))
  with check (public.is_team_member(team_id));

drop policy if exists integration_accounts_delete on public.integration_accounts;
create policy integration_accounts_delete
  on public.integration_accounts for delete
  to authenticated
  using (public.is_team_member(team_id));

drop policy if exists data_connectors_write on public.data_connectors;
create policy data_connectors_write
  on public.data_connectors for insert
  to authenticated
  with check (public.is_team_member(team_id));

drop policy if exists data_connectors_update on public.data_connectors;
create policy data_connectors_update
  on public.data_connectors for update
  to authenticated
  using (public.is_team_member(team_id))
  with check (public.is_team_member(team_id));

drop policy if exists data_connectors_delete on public.data_connectors;
create policy data_connectors_delete
  on public.data_connectors for delete
  to authenticated
  using (public.is_team_member(team_id));

drop policy if exists data_connector_bindings_write on public.data_connector_bindings;
create policy data_connector_bindings_write
  on public.data_connector_bindings for insert
  to authenticated
  with check (public.is_team_member(team_id));

drop policy if exists data_connector_bindings_update on public.data_connector_bindings;
create policy data_connector_bindings_update
  on public.data_connector_bindings for update
  to authenticated
  using (public.is_team_member(team_id))
  with check (public.is_team_member(team_id));

drop policy if exists data_connector_bindings_delete on public.data_connector_bindings;
create policy data_connector_bindings_delete
  on public.data_connector_bindings for delete
  to authenticated
  using (public.is_team_member(team_id));

drop policy if exists data_connector_files_write on public.data_connector_files;
create policy data_connector_files_write
  on public.data_connector_files for insert
  to authenticated
  with check (public.is_team_member(team_id));

drop policy if exists data_connector_files_update on public.data_connector_files;
create policy data_connector_files_update
  on public.data_connector_files for update
  to authenticated
  using (public.is_team_member(team_id))
  with check (public.is_team_member(team_id));

drop policy if exists data_connector_runs_write on public.data_connector_runs;
create policy data_connector_runs_write
  on public.data_connector_runs for insert
  to authenticated
  with check (public.is_team_member(team_id));

drop policy if exists data_connector_runs_update on public.data_connector_runs;
create policy data_connector_runs_update
  on public.data_connector_runs for update
  to authenticated
  using (public.is_team_member(team_id))
  with check (public.is_team_member(team_id));

drop policy if exists data_connector_files_delete on public.data_connector_files;
create policy data_connector_files_delete
  on public.data_connector_files for delete
  to authenticated
  using (public.is_team_member(team_id));
