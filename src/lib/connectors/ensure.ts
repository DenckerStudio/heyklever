import type { SupabaseClient } from "@supabase/supabase-js";
import type { ConnectorProvider } from "./types";

export async function ensureDataConnector(
  supabase: SupabaseClient,
  input: {
    teamId: string;
    provider: ConnectorProvider;
    integrationAccountId: string;
    accountEmail?: string | null;
    status?: "connected" | "connecting" | "error" | "disconnected";
  }
) {
  const payload = {
    team_id: input.teamId,
    provider: input.provider,
    integration_account_id: input.integrationAccountId,
    account_email: input.accountEmail ?? null,
    status: input.status ?? "connected",
    last_error: null,
    updated_at: new Date().toISOString(),
  };

  const { data, error } = await supabase
    .from("data_connectors")
    .upsert(payload, { onConflict: "team_id,provider" })
    .select("*")
    .single();

  if (error) throw error;
  return data;
}
