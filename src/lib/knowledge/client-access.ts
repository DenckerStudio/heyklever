import type { SupabaseClient } from "@supabase/supabase-js";

export type ClientFileAccessMode = "all_public" | "selected_files" | "selected_sources";

export interface ClientKnowledgeSettings {
  fileAccessMode?: ClientFileAccessMode;
  allowedFileIds?: string[];
  allowedBindingIds?: string[];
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
  if (bindingIds.length === 0) return [];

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
