import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';

export async function POST(req: NextRequest) {
    try {
        const supabase = await createSupabaseServerClient();
        const { data: auth } = await supabase.auth.getUser();
        const user = auth.user;
        if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

        const body = await req.json();
        const { teamId, provider } = body as { teamId: string; provider: 'google_drive' | 'onedrive' | 'microsoft' };
        if (!teamId || !provider) return NextResponse.json({ error: 'Missing teamId/provider' }, { status: 400 });

        // Ensure caller is a team admin
        const { data: member, error: memberErr } = await supabase
            .from('team_members')
            .select('role')
            .eq('team_id', teamId)
            .eq('user_id', user.id)
            .maybeSingle();
        if (memberErr) return NextResponse.json({ error: memberErr.message }, { status: 400 });
        if (!member) {
            return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
        }

        let providersToDelete = [provider];
        if (provider === 'onedrive' || provider === 'microsoft') {
            providersToDelete = ['onedrive', 'microsoft'];
        }

        const admin = createSupabaseAdminClient();
        const { error: delErr } = await admin
            .from('integration_accounts')
            .delete()
            .eq('team_id', teamId)
            .in('provider', providersToDelete);
        if (delErr) return NextResponse.json({ error: delErr.message }, { status: 400 });

        const connectorProviders = providersToDelete.filter((p) => p === 'google_drive' || p === 'microsoft');
        if (connectorProviders.length > 0) {
            await admin
                .from('data_connectors')
                .update({
                    status: 'disconnected',
                    last_error: null,
                    integration_account_id: null,
                    updated_at: new Date().toISOString(),
                })
                .eq('team_id', teamId)
                .in('provider', connectorProviders);
        }

        return NextResponse.json({ ok: true });
    } catch (err: any) {
        return NextResponse.json({ error: err.message || 'Server error' }, { status: 500 });
    }
}


