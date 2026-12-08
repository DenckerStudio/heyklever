import { createBrowserClient } from '@supabase/ssr';
import { getSupabasePublishableKey, supabaseFetch } from '@/lib/supabase/keys';

export function createSupabaseBrowserClient() {
	const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL as string;
	const publishableKey = getSupabasePublishableKey();
	if (!supabaseUrl) {
		throw new Error('Missing Supabase env: NEXT_PUBLIC_SUPABASE_URL');
	}
	return createBrowserClient(supabaseUrl, publishableKey, {
		global: { fetch: supabaseFetch(publishableKey) },
	});
}


