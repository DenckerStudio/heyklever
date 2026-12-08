import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { getSupabasePublishableKey, getSupabaseSecretKey, supabaseFetch } from '@/lib/supabase/keys';

export async function createSupabaseServerClient() {
	const cookieStore = await cookies();
	const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL as string;
	const publishableKey = getSupabasePublishableKey();
	if (!supabaseUrl) {
		throw new Error('Missing Supabase env: NEXT_PUBLIC_SUPABASE_URL');
	}
	return createServerClient(supabaseUrl, publishableKey, {
		global: { fetch: supabaseFetch(publishableKey) },
		cookies: {
			get(name) {
				return cookieStore.get(name)?.value;
			},
			set(name, value, options) {
				cookieStore.set({ name, value, ...options });
			},
			remove(name, options) {
				cookieStore.set({ name, value: '', ...options });
			},
		},
	});
}

export async function getServerUser() {
	const supabase = await createSupabaseServerClient();
	const { data } = await supabase.auth.getUser();
	return data.user ?? null;
}


export function createSupabaseServiceRoleClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL as string;
  const secretKey = getSupabaseSecretKey();
  if (!supabaseUrl) {
    throw new Error('Missing Supabase env: NEXT_PUBLIC_SUPABASE_URL');
  }
  // Using fetch directly without cookie binding; the secret key bypasses RLS
  return {
    url: supabaseUrl,
    key: secretKey,
  };
}


