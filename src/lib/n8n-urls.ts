export const CANONICAL_N8N_BASE_URL = "https://n8n.heyklever.app";

const LEGACY_N8N_HOSTS = new Set(["n8n.dencker.no", "www.n8n.dencker.no"]);

function stripTrailingSlash(url: string): string {
  return url.replace(/\/+$/, "");
}

export function resolveN8nBaseUrl(): string {
  const configured = process.env.N8N_BASE_URL?.trim();
  if (!configured) return CANONICAL_N8N_BASE_URL;
  try {
    const parsed = new URL(configured);
    if (LEGACY_N8N_HOSTS.has(parsed.hostname)) return CANONICAL_N8N_BASE_URL;
    return stripTrailingSlash(configured);
  } catch {
    return CANONICAL_N8N_BASE_URL;
  }
}

export function rewriteN8nWebhookUrl(
  configured: string | undefined | null,
  fallbackPath: string
): string {
  const path = fallbackPath.startsWith("/") ? fallbackPath : `/${fallbackPath}`;
  const trimmed = configured?.trim();
  if (!trimmed) return `${resolveN8nBaseUrl()}${path}`;
  try {
    const parsed = new URL(trimmed);
    if (LEGACY_N8N_HOSTS.has(parsed.hostname)) {
      parsed.protocol = "https:";
      parsed.hostname = "n8n.heyklever.app";
      parsed.port = "";
      return stripTrailingSlash(parsed.toString());
    }
    return stripTrailingSlash(trimmed);
  } catch {
    return `${resolveN8nBaseUrl()}${path}`;
  }
}

export function kioskIntentWebhookUrl(): string {
  return rewriteN8nWebhookUrl(
    process.env.N8N_KIOSK_INTENT_WEBHOOK_URL,
    "/webhook/kiosk-speech-intent"
  );
}

export function storageIngestWebhookUrl(): string | null {
  const configured =
    process.env.N8N_STORAGE_INGEST_WEBHOOK_URL || process.env.N8N_INGEST_WEBHOOK_URL;
  if (!configured?.trim() && !process.env.N8N_BASE_URL?.trim()) {
    return `${CANONICAL_N8N_BASE_URL}/webhook/storage-ingest`;
  }
  return rewriteN8nWebhookUrl(configured, "/webhook/storage-ingest");
}

export function kleverRagWebhookUrl(): string {
  const explicit = process.env.KLEVERAI_WEBHOOK_URL?.trim();
  if (explicit) {
    try {
      const parsed = new URL(explicit);
      const isLegacyHost = LEGACY_N8N_HOSTS.has(parsed.hostname);
      const isKleverRag = parsed.pathname.includes("KleverRAG");
      const isLegacyChatTrigger =
        parsed.pathname.includes("499666c3-d807-4bb7-8195-43932f64a91f") ||
        /\/webhook\/[^/]+\/chat\/?$/.test(parsed.pathname);
      if (!isLegacyHost && isKleverRag) return stripTrailingSlash(explicit);
      if (!isLegacyHost && !isLegacyChatTrigger) return stripTrailingSlash(explicit);
    } catch {
      // Fall through to the canonical KleverRAG webhook.
    }
  }
  return `${resolveN8nBaseUrl()}/webhook/KleverRAG`;
}

export function kioskEmbedWebhookUrl(): string {
  return rewriteN8nWebhookUrl(process.env.N8N_KIOSK_EMBED_WEBHOOK_URL, "/webhook/kiosk-embed");
}

export function kioskExpandWebhookUrl(): string {
  return rewriteN8nWebhookUrl(
    process.env.N8N_KIOSK_EXPAND_WEBHOOK_URL,
    "/webhook/kiosk-query-expand"
  );
}

export function kioskRerankWebhookUrl(): string {
  return rewriteN8nWebhookUrl(process.env.N8N_KIOSK_RERANK_WEBHOOK_URL, "/webhook/kiosk-rerank");
}

export function kioskGroundedAnswerWebhookUrl(): string {
  return rewriteN8nWebhookUrl(
    process.env.N8N_KIOSK_GROUNDED_ANSWER_WEBHOOK_URL,
    "/webhook/kiosk-grounded-answer"
  );
}

export function knowledgeNormalizeWebhookUrl(): string {
  return rewriteN8nWebhookUrl(
    process.env.N8N_KNOWLEDGE_NORMALIZE_WEBHOOK_URL,
    "/webhook/knowledge-article-normalize"
  );
}
