import { generateObject } from "ai";
import { z } from "zod";
import { kioskGuideModel } from "@/lib/ai/ollama-openai";
import { buildGuideContext } from "@/lib/kiosk/chunk-sanitize";
import {
  guideFromRunbook,
  type KioskGuideOption,
  type KioskRunbookRow,
} from "@/lib/kiosk/guides";
import type { RetrievedChunk } from "@/lib/rag/live-vector-search";

const SYNTHESIS_TIMEOUT_MS = 45_000;
const MAX_CONTEXT_CHARS = 14_000;

const synthesizedGuideSchema = z.object({
  guides: z
    .array(
      z.object({
        title: z.string().min(3).max(120),
        summary: z.string().min(8).max(220),
        confidence: z.enum(["high", "medium", "low"]),
        steps: z
          .array(
            z.object({
              title: z.string().min(2).max(80),
              detail: z.string().min(4).max(500),
              verifyQuestion: z.string().min(4).max(200),
            }),
          )
          .min(2)
          .max(8),
      }),
    )
    .min(1)
    .max(3),
});

function normalizeTitle(title: string): string {
  return title.toLowerCase().replace(/\s+/g, " ").trim();
}

export function mergeRunbooksAndSynthesis(
  runbooks: KioskRunbookRow[],
  synthesized: KioskGuideOption[],
  maxGuides = 3,
): KioskGuideOption[] {
  const merged: KioskGuideOption[] = [];
  const seenTitles = new Set<string>();

  for (const row of runbooks) {
    const guide = guideFromRunbook(row);
    const key = normalizeTitle(guide.title);
    if (seenTitles.has(key)) continue;
    seenTitles.add(key);
    merged.push(guide);
    if (merged.length >= maxGuides) return merged;
  }

  for (const guide of synthesized) {
    const key = normalizeTitle(guide.title);
    if (seenTitles.has(key)) continue;
    seenTitles.add(key);
    merged.push(guide);
    if (merged.length >= maxGuides) break;
  }

  return merged;
}

export async function synthesizeGuidesFromChunks(input: {
  query: string;
  language: "no" | "en";
  chunks: RetrievedChunk[];
}): Promise<KioskGuideOption[]> {
  const context = buildGuideContext(
    input.chunks.map((c) => ({ content: c.content, fileName: c.fileName })),
    MAX_CONTEXT_CHARS,
  );
  if (context.length < 80) {
    return [];
  }

  const langLabel = input.language === "en" ? "English" : "Norwegian";
  const system = `You write short IT help desk guides for a walk-up kiosk. Use ONLY facts from the provided document excerpts. If excerpts do not support a clear answer, return confidence "low" and fewer steps — do not invent Wi-Fi names, passwords, or URLs. Never include author names, ticket IDs, or document management metadata. Output ${langLabel}. Each guide must be actionable step-by-step (3–7 steps) with a verify question per step.`;

  const prompt = `User question: ${input.query}

Document excerpts:
${context}

Return 1–3 distinct guides only when excerpts support different procedures (e.g. guest vs work Wi-Fi). Otherwise return one guide.`;

  try {
    const { languageModel } = kioskGuideModel();
    const result = await generateObject({
      model: languageModel,
      schema: synthesizedGuideSchema,
      system,
      prompt,
      abortSignal: AbortSignal.timeout(SYNTHESIS_TIMEOUT_MS),
    });

    return result.object.guides.map((guide, index) => ({
      id: `synth-${index + 1}-${normalizeTitle(guide.title).slice(0, 24).replace(/\W+/g, "-")}`,
      title: guide.title,
      summary: guide.summary,
      source: "synthesized" as const,
      confidence: guide.confidence,
      steps: guide.steps.map((step, stepIndex) => ({
        id: `s${stepIndex + 1}`,
        title: step.title,
        detail: step.detail,
        verifyQuestion: step.verifyQuestion,
      })),
    }));
  } catch (err) {
    console.error("kiosk guide synthesis failed:", err instanceof Error ? err.message : err);
    return [];
  }
}