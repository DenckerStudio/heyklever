import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { kleverRagWebhookUrl } from "@/lib/n8n-urls";
import { parseKleverRagResponse } from "@/lib/rag/parse-klever-rag-response";

export const dynamic = 'force-dynamic';

/**
 * Main Chat API Route
 * Used by: ai-chat-panel.tsx (via ai-chat-wrapper.tsx - internal team chat)
 * Webhook: KLEVERAI_WEBHOOK_URL (env variable)
 * Context: Dynamic - 'public' or 'private' (passed from client)
 * 
 * Supports both streaming and non-streaming responses.
 * Team chat has access to both 'internal' and 'public' documents
 */
export async function POST(req: NextRequest) {
  try {
    const contentType = req.headers.get("content-type") || "";
    const acceptHeader = req.headers.get("accept") || "";
    let message: string;
    let teamId: string;
    let context: string;
    let file: File | null = null;
    let sessionId: string | null = null;
    let streaming = false;

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      message = formData.get("message") as string;
      teamId = formData.get("teamId") as string;
      context = formData.get("context") as string;
      file = formData.get("file") as File | null;
      sessionId = formData.get("sessionId") as string | null;
      streaming = formData.get("streaming") === "true";
    } else {
      const body = await req.json();
      message = body.message;
      teamId = body.teamId;
      context = body.context;
      sessionId = body.sessionId;
      streaming = body.streaming === true;
    }

    // Also check Accept header for streaming request
    if (acceptHeader.includes("text/event-stream")) {
      streaming = true;
    }

    if (!message || !teamId) {
      return NextResponse.json({ error: "Message and team ID required" }, { status: 400 });
    }

    // Get team information from Supabase
    const supabase = await createSupabaseServerClient();
    const { data: team } = await supabase
      .from('teams')
      .select('id, name, team_code')
      .eq('id', teamId)
      .single();

    if (!team) {
      return NextResponse.json({ error: "Team not found" }, { status: 404 });
    }

    // Determine context (public/private) - default to private for security
    const contextType = context || 'private';
    
    // Create namespace based on team and context (fallback if team_code is null)
    const resolvedTeamCode = team.team_code || (team.id || '').toString().replace(/-/g, '').substring(0, 8).toUpperCase() || 'unknown';
    const namespace = `team_${resolvedTeamCode}_${contextType}`;

    const n8nWebhookUrl = kleverRagWebhookUrl();
    const resolvedSessionId = sessionId || crypto.randomUUID();
    const storageBucket = process.env.SUPABASE_STORAGE_BUCKET || "documents";
    const folderId = `${storageBucket}/teams/${teamId}/${contextType}`;

    try {
      const n8nHeaders: HeadersInit = {};
      if (streaming) {
        n8nHeaders['Accept'] = 'text/event-stream';
      }

      let n8nBody: BodyInit;
      if (file) {
        const n8nFormData = new FormData();
        n8nFormData.append('query', message);
        n8nFormData.append('message', message);
        n8nFormData.append('teamId', teamId);
        n8nFormData.append('teamName', team.name);
        n8nFormData.append('teamCode', resolvedTeamCode);
        n8nFormData.append('context', contextType);
        n8nFormData.append('folderId', folderId);
        n8nFormData.append('namespace', namespace);
        n8nFormData.append('sessionId', resolvedSessionId);
        n8nFormData.append('conversationId', resolvedSessionId);
        n8nFormData.append('timestamp', new Date().toISOString());
        n8nFormData.append('visibilityScope', 'team');
        n8nFormData.append('file', file);
        n8nBody = n8nFormData;
      } else {
        n8nHeaders['Content-Type'] = 'application/json';
        n8nBody = JSON.stringify({
          query: message,
          message,
          teamId,
          teamName: team.name,
          teamCode: resolvedTeamCode,
          context: contextType,
          folderId,
          namespace,
          sessionId: resolvedSessionId,
          conversationId: resolvedSessionId,
          timestamp: new Date().toISOString(),
          visibilityScope: 'team',
        });
      }

      const n8nResponse = await fetch(n8nWebhookUrl, {
        method: 'POST',
        headers: n8nHeaders,
        body: n8nBody,
      });

      if (!n8nResponse.ok) {
        throw new Error(`N8N workflow error: ${n8nResponse.status}`);
      }

      const n8nContentType = n8nResponse.headers.get('content-type') || '';

      // Handle streaming response
      if (streaming && (n8nContentType.includes('text/event-stream') || n8nContentType.includes('text/plain'))) {
        // Pipe the stream directly to the client
        if (!n8nResponse.body) {
          throw new Error('No response body for streaming');
        }

        return new NextResponse(n8nResponse.body, {
          status: 200,
          headers: {
            'Content-Type': 'text/event-stream',
            'Cache-Control': 'no-cache, no-store, must-revalidate',
            'Connection': 'keep-alive',
            'X-Team-Id': teamId,
            'X-Team-Name': encodeURIComponent(team.name),
            'X-Context': contextType,
            'X-Namespace': namespace,
          },
        });
      }

      const n8nData = await n8nResponse.json();
      const parsed = parseKleverRagResponse(n8nData);
      
      return NextResponse.json({
        response: {
          answer: parsed.answer,
          sources: parsed.sources,
          follow_up_suggestions: parsed.follow_up_suggestions,
        },
        context: contextType,
        namespace,
        teamId,
        teamName: team.name,
      });

    } catch (n8nError) {
      console.error('N8N workflow error:', n8nError);
      
      // Fallback response if n8n is unavailable
      const fallbackResponses = [
        "I'd be happy to help you with that! Let me search through the available information.",
        "That's a great question. Based on the information I have access to, here's what I can tell you...",
        "I can help you with that. Let me look through the relevant documents and provide you with an answer.",
        "Thank you for your question. I'll search through the available resources to give you the best answer possible.",
      ];

      const fallbackResponse = fallbackResponses[Math.floor(Math.random() * fallbackResponses.length)];

      // For streaming requests, return error as SSE
      if (streaming) {
        const errorStream = new ReadableStream({
          start(controller) {
            const errorMessage = `${fallbackResponse} (Note: RAG system is temporarily unavailable)`;
            controller.enqueue(new TextEncoder().encode(`data: ${JSON.stringify({ content: errorMessage, error: true })}\n\n`));
            controller.enqueue(new TextEncoder().encode('data: [DONE]\n\n'));
            controller.close();
          }
        });

        return new NextResponse(errorStream, {
          status: 200,
          headers: {
            'Content-Type': 'text/event-stream',
            'Cache-Control': 'no-cache, no-store, must-revalidate',
          },
        });
      }

      return NextResponse.json({
        response: {
          answer: `${fallbackResponse} (Note: RAG system is temporarily unavailable)`,
          sources: [],
          follow_up_suggestions: [],
        },
        context: contextType,
        namespace,
        teamId,
        teamName: team.name,
        error: "RAG system unavailable",
      });
    }

  } catch (error) {
    console.error("Error processing chat request:", error);
    return NextResponse.json({ error: "Failed to process request" }, { status: 500 });
  }
}
