import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { syncBinding } from "@/lib/connectors/sync";

/**
 * Google Drive push notification receiver for connector bindings.
 * Channel token is the binding id set when the watch is created.
 */
export async function POST(req: NextRequest) {
  const resourceState = req.headers.get("x-goog-resource-state");
  if (resourceState === "sync") {
    return NextResponse.json({ ok: true });
  }

  const bindingId =
    req.headers.get("x-goog-channel-token") ||
    req.headers.get("x-goog-channel-id")?.replace(/^binding-/, "");

  if (!bindingId) {
    return NextResponse.json({ ok: true, ignored: true });
  }

  const admin = createSupabaseAdminClient();
  const { data: binding } = await admin
    .from("data_connector_bindings")
    .select("id, enabled")
    .eq("id", bindingId)
    .maybeSingle();

  if (!binding?.enabled) {
    const { data: byChannel } = await admin
      .from("data_connector_bindings")
      .select("id, enabled")
      .eq("notification_channel_id", req.headers.get("x-goog-channel-id"))
      .maybeSingle();
    if (!byChannel?.enabled) {
      return NextResponse.json({ ok: true, ignored: true });
    }
    await syncBinding(admin, byChannel.id as string);
    return NextResponse.json({ ok: true });
  }

  await syncBinding(admin, binding.id as string);
  return NextResponse.json({ ok: true });
}
