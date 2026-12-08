/**
 * Public client key. Supabase calls this the publishable key (`sb_publishable_...`).
 * It replaces the legacy anon key and is safe to ship to the browser.
 */
export function getSupabasePublishableKey(): string {
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!key) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (or legacy NEXT_PUBLIC_SUPABASE_ANON_KEY)"
    );
  }
  return key;
}

/**
 * Server-only key (`sb_secret_...`). It replaces the legacy service_role key
 * and bypasses Row Level Security. Never expose it to the browser.
 */
export function getSupabaseSecretKey(): string {
  const key =
    process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) {
    throw new Error(
      "Missing SUPABASE_SECRET_KEY (or legacy SUPABASE_SERVICE_ROLE_KEY)"
    );
  }
  return key;
}

function isNewApiKey(key: string): boolean {
  return key.startsWith("sb_publishable_") || key.startsWith("sb_secret_");
}

/**
 * supabase-js still copies the API key onto `Authorization: Bearer` when no
 * user session exists. Publishable and secret keys are not JWTs, so the
 * gateway rejects that header. Keep a real user JWT and drop only the key.
 */
export function supabaseFetch(key: string): typeof fetch {
  return (input, init) => {
    const headers = new Headers(init?.headers);
    if (isNewApiKey(key) && headers.get("Authorization") === `Bearer ${key}`) {
      headers.delete("Authorization");
    }
    return fetch(input, { ...init, headers });
  };
}

export function supabaseSecretHeaders(
  key: string,
  extra?: Record<string, string>
): Record<string, string> {
  const headers: Record<string, string> = { apikey: key, ...extra };
  if (!isNewApiKey(key)) {
    headers.Authorization = `Bearer ${key}`;
  }
  return headers;
}

export function secretSupabaseClientOptions(key: string) {
  return {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
    global: {
      fetch: supabaseFetch(key),
    },
  };
}
