import { createClient } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";
import { getSupabaseSecretKey, secretSupabaseClientOptions } from "@/lib/supabase/keys";

export const dynamic = "force-dynamic";

const INTENT_TIMEOUT_MS = 20_000;

interface IntentPayload {
  shouldSearch: boolean;
  searchQuery: string;
  intent: string;
  language: string;
}

function kioskIntentWebhookUrl(): string | null {
  const explicit = process.env.N8N_KIOSK_INTENT_WEBHOOK_URL?.trim();
  if (explicit) return explicit;
  const base = process.env.N8N_BASE_URL?.trim().replace(/\/$/, "");
  return base ? `${base}/webhook/kiosk-speech-intent` : null;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function readIntent(payload: unknown): IntentPayload {
  const root = asRecord(payload);
  const nested = asRecord(root?.json) ?? asRecord(root?.body) ?? asRecord(root?.data) ?? root;
  const searchQuery = String(nested?.searchQuery ?? "").replace(/\s+/g, " ").trim();
  const shouldSearch = nested?.shouldSearch === true || nested?.shouldSearch === "true";
  const language = nested?.language === "en" ? "en" : "no";
  return {
    shouldSearch: shouldSearch && searchQuery.length >= 3,
    searchQuery: searchQuery.slice(0, 240),
    intent: String(nested?.intent ?? "").replace(/\s+/g, " ").trim().slice(0, 160),
    language,
  };
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const transcript = String(body.transcript ?? "").trim();
    const teamId = String(body.teamId ?? "").trim();
    const clientCode = String(body.clientCode ?? "").trim().toUpperCase();
    const language = body.language === "en" ? "en" : "no";

    if (transcript.length < 8 || !teamId || !clientCode) {
      return NextResponse.json(
        { error: "transcript, teamId and clientCode are required" },
        { status: 400 }
      );
    }

    const webhookUrl = kioskIntentWebhookUrl();
    if (!webhookUrl) {
      return NextResponse.json({ error: "Kiosk intent webhook is not configured" }, { status: 503 });
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = getSupabaseSecretKey();
    if (!supabaseUrl || !serviceKey) {
      return NextResponse.json({ error: "Supabase is not configured" }, { status: 500 });
    }

    const admin = createClient(supabaseUrl, serviceKey, secretSupabaseClientOptions(serviceKey));
    const { data: clientUrl, error } = await admin
      .from("client_urls")
      .select("id")
      .eq("team_id", teamId)
      .eq("display_code", clientCode)
      .eq("is_active", true)
      .maybeSingle();

    if (error) {
      console.error("kiosk-intent client url lookup:", error);
      return NextResponse.json({ error: "Could not validate client URL" }, { status: 500 });
    }
    if (!clientUrl) {
      return NextResponse.json({ error: "Client URL not found" }, { status: 404 });
    }

    const response = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ transcript, language, teamId, clientCode }),
      signal: AbortSignal.timeout(INTENT_TIMEOUT_MS),
      cache: "no-store",
    });

    if (!response.ok) {
      const detail = await response.text();
      console.error("kiosk-intent webhook:", response.status, detail.slice(0, 300));
      return NextResponse.json({ error: "Intent workflow failed" }, { status: 502 });
    }

    const payload = (await response.json()) as unknown;
    return NextResponse.json(readIntent(payload));
  } catch (err) {
    console.error("kiosk-intent error:", err);
    return NextResponse.json({ error: "Intent request failed" }, { status: 502 });
  }
}
