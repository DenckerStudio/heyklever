import assert from "node:assert/strict";
import test from "node:test";

test("getSupabaseSecretKey falls back to SUPABASE_SERVICE_ROLE_KEY", async () => {
  const prevSecret = process.env.SUPABASE_SECRET_KEY;
  const prevLegacy = process.env.SUPABASE_SERVICE_ROLE_KEY;
  process.env.SUPABASE_SECRET_KEY = "";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "legacy-service-role";
  const { getSupabaseSecretKey } = await import(
    "../src/lib/supabase/keys.ts?" + Date.now()
  );
  assert.equal(getSupabaseSecretKey(), "legacy-service-role");
  if (prevSecret === undefined) delete process.env.SUPABASE_SECRET_KEY;
  else process.env.SUPABASE_SECRET_KEY = prevSecret;
  if (prevLegacy === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  else process.env.SUPABASE_SERVICE_ROLE_KEY = prevLegacy;
});

test("getSupabasePublishableKey falls back to NEXT_PUBLIC_SUPABASE_ANON_KEY", async () => {
  const prevPub = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const prevAnon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "legacy-anon";
  const { getSupabasePublishableKey } = await import(
    "../src/lib/supabase/keys.ts?" + Date.now()
  );
  assert.equal(getSupabasePublishableKey(), "legacy-anon");
  if (prevPub === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  else process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = prevPub;
  if (prevAnon === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  else process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = prevAnon;
});