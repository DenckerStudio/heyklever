/**
 * Cosine similarity gate for kiosk answers.
 * `match_documents` reports `1 - (embedding <=> query)` after migration 0084,
 * so scores are cosine similarity in about [-1, 1]. 0.55 drops loose neighbors
 * (textbook chunks that merely share a word) without requiring an exact match.
 */
export const KIOSK_MIN_COSINE = 0.55;

export const KIOSK_MAX_ANSWER_SOURCES = 2;
