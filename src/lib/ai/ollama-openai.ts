import { createOpenAI } from "@ai-sdk/openai";

const DEFAULT_BASE_URL = "http://127.0.0.1:11434/v1";
const DEFAULT_MODEL = "llama3.2";

/** OpenAI-compatible chat provider (Ollama on the Klever stack). */
export function kioskGuideModel() {
  const baseURL = (process.env.OLLAMA_OPENAI_BASE_URL ?? process.env.OPENAI_BASE_URL ?? DEFAULT_BASE_URL).trim();
  const apiKey = (process.env.OLLAMA_API_KEY ?? process.env.OPENAI_API_KEY ?? "ollama").trim() || "ollama";
  const modelId = (process.env.KIOSK_GUIDE_MODEL ?? process.env.OLLAMA_MODEL ?? DEFAULT_MODEL).trim() || DEFAULT_MODEL;

  const provider = createOpenAI({ baseURL, apiKey, name: "ollama" });
  return { languageModel: provider.chat(modelId), modelId, baseURL };
}

export function isKioskGuideLlmConfigured(): boolean {
  const baseURL = (process.env.OLLAMA_OPENAI_BASE_URL ?? process.env.OPENAI_BASE_URL ?? "").trim();
  const model = (process.env.KIOSK_GUIDE_MODEL ?? process.env.OLLAMA_MODEL ?? "").trim();
  return Boolean(baseURL || model);
}