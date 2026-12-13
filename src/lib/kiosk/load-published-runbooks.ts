import type { SupabaseClient } from "@supabase/supabase-js";
import type { KioskIntent } from "@/lib/kiosk/intents";
import type { KioskRunbookRow } from "@/lib/kiosk/guides";

export async function loadPublishedKioskRunbooks(
  admin: SupabaseClient,
  input: { teamId: string; language: "no" | "en"; intent?: KioskIntent | null; limit?: number },
): Promise<KioskRunbookRow[]> {
  let query = admin
    .from("kiosk_runbooks")
    .select("id, slug, intent, title, language, prerequisites, steps, escalate_if, requires_identity")
    .eq("team_id", input.teamId)
    .eq("language", input.language)
    .eq("is_published", true)
    .order("title");

  if (input.intent && input.intent !== "other") {
    query = query.eq("intent", input.intent);
  }

  const limit = input.limit ?? (input.intent && input.intent !== "other" ? 3 : 8);
  const { data, error } = await query.limit(limit);
  if (error) {
    console.error("loadPublishedKioskRunbooks:", error.message);
    return [];
  }

  return (data ?? []).map((row) => ({
    id: String(row.id),
    slug: String(row.slug),
    intent: String(row.intent),
    title: String(row.title),
    language: String(row.language),
    prerequisites: Array.isArray(row.prerequisites) ? (row.prerequisites as string[]) : [],
    steps: Array.isArray(row.steps)
      ? (row.steps as KioskRunbookRow["steps"])
      : [],
    escalateIf: String(row.escalate_if ?? ""),
    requiresIdentity: Boolean(row.requires_identity),
  }));
}