import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { resolveClientFileFilter } from "@/lib/knowledge/client-access";
import { kleverRagWebhookUrl } from "@/lib/n8n-urls";
import { kleverRagAnswerIsUsable, parseKleverRagResponse } from "@/lib/rag/parse-klever-rag-response";
import { formatKioskAnswer, retrieveKioskSolutions, synthesizeKioskAnswer } from "@/lib/rag/kiosk-retrieve";
import type { LiveSearchHit } from "@/lib/rag/supabase-vector-search";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const KLEVER_RAG_TIMEOUT_MS = 25_000;

type ChatLanguage = "no" | "en";

function chatLanguage(value: unknown): ChatLanguage {
  return value === "en" ? "en" : "no";
}

/**
 * Client Chat API Route
 * Used by: animated-ai-chat.tsx (client-facing chat) and GlobalChat component
 * Public/kiosk answers retrieve from HeyKlever Supabase. Private chat still
 * calls KleverRAG, with a grounded retrieve fallback if that webhook fails.
 */
export async function POST(req: NextRequest) {
  try {
    const acceptHeader = req.headers.get("accept") || "";
    const body = await req.json();

    const {
      message,
      teamId,
      context,
      clientCode,
      sessionId: bodySessionId,
      streaming: bodyStreaming,
      language,
      fileAccessMode,
      allowedFileIds,
    } = body;

    let streaming = bodyStreaming === true;
    if (acceptHeader.includes("text/event-stream")) {
      streaming = true;
    }

    if (!message || !teamId) {
      return NextResponse.json({ error: "Message and team ID required" }, { status: 400 });
    }

    const team = await loadTeam(String(teamId));
    if (!team) {
      return NextResponse.json({ error: "Team not found" }, { status: 404 });
    }

    const resolvedAccess = await resolveChatKnowledgeAccess({
      teamId,
      clientCode: clientCode || null,
      fileAccessMode,
      allowedFileIds,
    });

    const contextType = context || "public";
    const resolvedLanguage = chatLanguage(language);
    const resolvedTeamCode =
      team.team_code ||
      (team.id || "").toString().replace(/-/g, "").substring(0, 8).toUpperCase() ||
      "unknown";
    const namespace = `team_${resolvedTeamCode}_${contextType}`;
    const sessionId = bodySessionId || req.headers.get("x-session-id") || crypto.randomUUID();
    const storageBucket = process.env.SUPABASE_STORAGE_BUCKET || "documents";
    const folderId = `${storageBucket}/teams/${teamId}/${contextType}`;

    const grounded = await groundedClientAnswer({
      teamId,
      message: String(message),
      clientCode: clientCode ? String(clientCode) : null,
      allowedFileIds: resolvedAccess.allowedFileIds,
      language: resolvedLanguage,
    });

    if (contextType === "public") {
      return jsonChatResponse({
        answer: grounded.answer,
        sources: grounded.sources,
        follow_up_suggestions: grounded.follow_up_suggestions,
        contextType,
        namespace,
        teamId,
        teamName: team.name,
      });
    }

    try {
      const n8nHeaders: HeadersInit = {
        "Content-Type": "application/json",
      };
      if (streaming) {
        n8nHeaders.Accept = "text/event-stream";
      }

      const n8nResponse = await fetch(kleverRagWebhookUrl(), {
        method: "POST",
        headers: n8nHeaders,
        body: JSON.stringify({
          query: message,
          message,
          teamId,
          teamName: team.name,
          teamCode: resolvedTeamCode,
          context: contextType,
          folderId,
          namespace,
          sessionId,
          conversationId: sessionId,
          timestamp: new Date().toISOString(),
          visibilityScope: "client",
          clientCode: clientCode || null,
          allowedClientCodes: clientCode ? [clientCode] : [],
          language: resolvedLanguage,
          fileAccessMode: resolvedAccess.fileAccessMode,
          allowedFileIds: resolvedAccess.allowedFileIds,
          allowedBindingIds: resolvedAccess.allowedBindingIds,
        }),
        signal: AbortSignal.timeout(KLEVER_RAG_TIMEOUT_MS),
        cache: "no-store",
      });

      if (!n8nResponse.ok) {
        throw new Error(`N8N workflow error: ${n8nResponse.status}`);
      }

      const n8nContentType = n8nResponse.headers.get("content-type") || "";

      if (
        streaming &&
        (n8nContentType.includes("text/event-stream") || n8nContentType.includes("text/plain"))
      ) {
        if (!n8nResponse.body) {
          throw new Error("No response body for streaming");
        }

        return new NextResponse(n8nResponse.body, {
          status: 200,
          headers: {
            "Content-Type": "text/event-stream",
            "Cache-Control": "no-cache, no-store, must-revalidate",
            "Connection": "keep-alive",
            "X-Team-Id": teamId,
            "X-Team-Name": encodeURIComponent(team.name),
            "X-Context": contextType,
            "X-Namespace": namespace,
          },
        });
      }

      const parsed = parseKleverRagResponse(await n8nResponse.json());
      if (!kleverRagAnswerIsUsable(parsed.answer)) {
        throw new Error("KleverRAG returned an empty or placeholder answer");
      }

      return jsonChatResponse({
        answer: parsed.answer,
        sources: parsed.sources,
        follow_up_suggestions: parsed.follow_up_suggestions,
        contextType,
        namespace,
        teamId,
        teamName: team.name,
      });
    } catch (n8nError) {
      console.error("N8N workflow error:", n8nError);
      return jsonChatResponse({
        answer: grounded.answer,
        sources: grounded.sources,
        follow_up_suggestions: grounded.follow_up_suggestions,
        contextType,
        namespace,
        teamId,
        teamName: team.name,
      });
    }
  } catch (error) {
    console.error("Error processing chat request:", error);
    return NextResponse.json({ error: "Failed to process request" }, { status: 500 });
  }
}

function jsonChatResponse(input: {
  answer: string;
  sources: unknown;
  follow_up_suggestions: unknown;
  contextType: string;
  namespace: string;
  teamId: string;
  teamName: string;
}) {
  return NextResponse.json({
    response: {
      answer: input.answer,
      sources: input.sources,
      follow_up_suggestions: input.follow_up_suggestions,
    },
    context: input.contextType,
    namespace: input.namespace,
    teamId: input.teamId,
    teamName: input.teamName,
  });
}

async function loadTeam(teamId: string): Promise<{ id: string; name: string; team_code: string | null } | null> {
  try {
    const admin = createSupabaseAdminClient();
    const { data } = await admin
      .from("teams")
      .select("id, name, team_code")
      .eq("id", teamId)
      .maybeSingle();
    if (data) return data;
  } catch (error) {
    console.warn("clientChat admin team lookup failed:", error);
  }

  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("teams")
    .select("id, name, team_code")
    .eq("id", teamId)
    .maybeSingle();
  return data;
}

async function groundedClientAnswer(input: {
  teamId: string;
  message: string;
  clientCode: string | null;
  allowedFileIds: string[] | null;
  language: ChatLanguage;
}): Promise<{
  answer: string;
  sources: LiveSearchHit[];
  follow_up_suggestions: string[];
}> {
  try {
    const admin = createSupabaseAdminClient();
    const hits = await retrieveKioskSolutions({
      admin,
      teamId: input.teamId,
      query: input.message,
      clientCode: input.clientCode || "",
      allowedFileIds: input.allowedFileIds,
      language: input.language,
      retry: true,
    });
    return {
      answer: await synthesizeKioskAnswer(input.message, hits, input.language),
      sources: hits,
      follow_up_suggestions: [],
    };
  } catch (error) {
    console.error("grounded client retrieve failed:", error);
    return {
      answer: formatKioskAnswer([], input.language),
      sources: [],
      follow_up_suggestions: [],
    };
  }
}

async function resolveChatKnowledgeAccess(input: {
  teamId: string;
  clientCode: string | null;
  fileAccessMode?: string;
  allowedFileIds?: string[];
}): Promise<{
  fileAccessMode: string;
  allowedFileIds: string[] | null;
  allowedBindingIds: string[] | null;
}> {
  if (!input.clientCode) {
    const mode = input.fileAccessMode || "all_public";
    return {
      fileAccessMode: mode,
      allowedFileIds: mode === "selected_files" ? input.allowedFileIds || [] : null,
      allowedBindingIds: null,
    };
  }

  const admin = createSupabaseAdminClient();
  const { data: clientUrl } = await admin
    .from("client_urls")
    .select("settings")
    .eq("team_id", input.teamId)
    .eq("display_code", input.clientCode)
    .eq("is_active", true)
    .maybeSingle();

  const settings = (clientUrl?.settings ?? {}) as {
    fileAccessMode?: "all_public" | "selected_files" | "selected_sources";
    allowedFileIds?: string[];
    allowedBindingIds?: string[];
  };
  const allowedFileIds = await resolveClientFileFilter(admin, input.teamId, settings);
  return {
    fileAccessMode: settings.fileAccessMode || "all_public",
    allowedFileIds,
    allowedBindingIds: settings.allowedBindingIds ?? null,
  };
}
