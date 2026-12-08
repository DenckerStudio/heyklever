import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.120.0";

/**
 * Secret key injected for Edge Functions.
 * `SUPABASE_SECRET_KEYS` is a JSON object keyed by name. The default key is `default`.
 * `SUPABASE_SECRET_KEY` is a plain string for local runs.
 */
export function getSupabaseSecretKey(): string {
  const packed = Deno.env.get("SUPABASE_SECRET_KEYS");
  if (packed) {
    const parsed: unknown = JSON.parse(packed);
    if (parsed && typeof parsed === "object" && "default" in parsed) {
      const named = (parsed as { default?: unknown }).default;
      if (typeof named === "string" && named.length > 0) return named;
    }
  }

  const single = Deno.env.get("SUPABASE_SECRET_KEY");
  if (single) return single;

  throw new Error("Missing SUPABASE_SECRET_KEYS");
}

function fetchWithoutKeyBearer(key: string): typeof fetch {
  return (input, init) => {
    const headers = new Headers(init?.headers);
    if (headers.get("Authorization") === `Bearer ${key}`) {
      headers.delete("Authorization");
    }
    return fetch(input, { ...init, headers });
  };
}

export function createSupabaseAdmin(): SupabaseClient {
  const url = Deno.env.get("SUPABASE_URL");
  if (!url) throw new Error("Missing SUPABASE_URL");
  const key = getSupabaseSecretKey();
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: fetchWithoutKeyBearer(key) },
  });
}
