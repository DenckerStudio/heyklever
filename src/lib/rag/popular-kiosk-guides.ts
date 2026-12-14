import type { SupabaseClient } from "@supabase/supabase-js";
import { guideFromRunbook, type KioskGuideOption } from "@/lib/kiosk/guides";
import { loadPublishedKioskRunbooks } from "@/lib/kiosk/load-published-runbooks";

const MAX_POPULAR = 6;

export async function findPopularKioskGuides(input: {
  admin: SupabaseClient;
  teamId: string;
  language: string;
}): Promise<KioskGuideOption[]> {
  const language = input.language === "en" ? "en" : "no";
  const runbooks = await loadPublishedKioskRunbooks(input.admin, {
    teamId: input.teamId,
    language,
    limit: MAX_POPULAR,
  });
  return runbooks.map((row) => guideFromRunbook(row));
}