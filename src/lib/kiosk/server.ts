import type { SupabaseClient } from "@supabase/supabase-js";

export interface ActiveClientUrl {
  id: string;
  team_id: string;
  display_code: string;
  settings: Record<string, unknown>;
}

export async function loadActiveClientUrl(
  admin: SupabaseClient,
  teamId: string,
  clientCode: string,
): Promise<{ clientUrl: ActiveClientUrl | null; error: string | null }> {
  const { data, error } = await admin
    .from("client_urls")
    .select("id, team_id, display_code, settings")
    .eq("team_id", teamId)
    .eq("display_code", clientCode.trim().toUpperCase())
    .eq("is_active", true)
    .maybeSingle();

  if (error) return { clientUrl: null, error: error.message };
  if (!data) return { clientUrl: null, error: null };
  return {
    clientUrl: {
      id: data.id as string,
      team_id: data.team_id as string,
      display_code: data.display_code as string,
      settings: (data.settings ?? {}) as Record<string, unknown>,
    },
    error: null,
  };
}

export async function recordKioskEvent(
  admin: SupabaseClient,
  input: { sessionId: string; teamId: string; eventType: string; payload?: Record<string, unknown> },
) {
  const { error } = await admin.from("kiosk_session_events").insert({
    session_id: input.sessionId,
    team_id: input.teamId,
    event_type: input.eventType,
    payload: input.payload ?? {},
  });
  if (error) console.error("kiosk event:", error.message);
}

const SECRET_KEYS = ["entra_device_code", "api_token", "client_secret"] as const;

export function omitSecrets<T extends Record<string, unknown>>(row: T): Omit<T, (typeof SECRET_KEYS)[number]> {
  const copy = { ...row };
  for (const key of SECRET_KEYS) {
    delete copy[key];
  }
  return copy;
}

export function settingString(settings: Record<string, unknown>, key: string): string {
  const value = settings[key];
  return typeof value === "string" ? value.trim() : "";
}
