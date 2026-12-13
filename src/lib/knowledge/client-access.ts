import type { SupabaseClient } from "@supabase/supabase-js";

export type ClientFileAccessMode = "all_public" | "selected_files" | "selected_sources";

export interface ClientKnowledgeSettings {
  fileAccessMode?: ClientFileAccessMode;
  allowedFileIds?: string[];
  allowedBindingIds?: string[];
}

/** Shown in Client desks when the ACL would otherwise return no answers. */
export function knowledgeAccessWarning(
  settings: ClientKnowledgeSettings | null | undefined
): string | null {
  const mode = settings?.fileAccessMode || "all_public";
  if (mode === "selected_sources") {
    const bindings = settings?.allowedBindingIds;
    if (!Array.isArray(bindings) || bindings.length === 0) {
      return "Selected sources is on, but no folders are attached. This desk answers from all public knowledge until you attach folders.";
    }
  }
  if (mode === "selected_files") {
    const files = settings?.allowedFileIds;
    if (!Array.isArray(files) || files.length === 0) {
      return "Selected files is on, but no files are chosen. This desk will not answer from the library.";
    }
  }
  return null;
}

/** `null` means no extra file filter (all public/restricted docs). */
export async function resolveClientFileFilter(
  admin: SupabaseClient,
  teamId: string,
  settings: ClientKnowledgeSettings | null | undefined
): Promise<string[] | null> {
  const mode = settings?.fileAccessMode || "all_public";
  if (mode === "all_public") return null;

  if (mode === "selected_files") {
    return Array.isArray(settings?.allowedFileIds) ? settings.allowedFileIds : [];
  }

  const bindingIds = Array.isArray(settings?.allowedBindingIds) ? settings.allowedBindingIds : [];
  // Empty selection is a misconfiguration. Fall back to all public knowledge so the desk still answers.
  if (bindingIds.length === 0) return null;

  const { data } = await admin
    .from("data_connector_files")
    .select("canonical_file_id, file_name")
    .eq("team_id", teamId)
    .in("binding_id", bindingIds)
    .is("deleted_at", null);

  const ids = new Set<string>();
  for (const row of data ?? []) {
    if (row.canonical_file_id) ids.add(row.canonical_file_id as string);
    if (row.file_name) ids.add(row.file_name as string);
  }
  return Array.from(ids);
}

interface DeskKnowledgeRow {
  settings?: ClientKnowledgeSettings | null;
  knowledge_acl_source?: string | null;
  desk_group_id?: string | null;
  client_desk_groups?: { settings?: ClientKnowledgeSettings | null } | { settings?: ClientKnowledgeSettings | null }[] | null;
}

/** Group ACL replaces desk ACL. A desk never merges the two. */
export async function loadDeskKnowledgeSettings(
  admin: SupabaseClient,
  teamId: string,
  clientCode: string
): Promise<ClientKnowledgeSettings> {
  const { data, error } = await admin
    .from("client_urls")
    .select("settings, knowledge_acl_source, desk_group_id, client_desk_groups(settings)")
    .eq("team_id", teamId)
    .eq("display_code", clientCode)
    .eq("is_active", true)
    .maybeSingle();

  if (error || !data) return {};
  const row = data as DeskKnowledgeRow;
  if (row.knowledge_acl_source === "group" && row.desk_group_id) {
    const group = Array.isArray(row.client_desk_groups) ? row.client_desk_groups[0] : row.client_desk_groups;
    return (group?.settings ?? {}) as ClientKnowledgeSettings;
  }
  return (row.settings ?? {}) as ClientKnowledgeSettings;
}
