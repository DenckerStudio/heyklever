import { isKioskIntent, type KioskIntent } from "@/lib/kiosk/intents";

export interface KioskGuideStep {
  id: string;
  title: string;
  detail: string;
  verifyQuestion: string;
}

export type KioskGuideConfidence = "high" | "medium" | "low";
export type KioskGuideSource = "runbook" | "synthesized";

export interface KioskGuideOption {
  id: string;
  title: string;
  summary: string;
  source: KioskGuideSource;
  confidence: KioskGuideConfidence;
  steps: KioskGuideStep[];
}

/** Sidebar card (no raw snippets). */
export interface KioskGuideCard {
  id: string;
  title: string;
  summary: string;
  confidence: KioskGuideConfidence;
  source: KioskGuideSource;
  selected?: boolean;
}

export interface KioskRunbookRow {
  id: string;
  slug: string;
  intent: string;
  title: string;
  language: string;
  prerequisites: string[];
  steps: Array<{
    id?: string;
    title: string;
    detail: string;
    verifyQuestion?: string;
  }>;
  escalateIf: string;
  requiresIdentity: boolean;
}

export function stepsFromRunbookRow(row: KioskRunbookRow): KioskGuideStep[] {
  return (row.steps ?? []).map((step, index) => ({
    id: step.id ?? `s${index + 1}`,
    title: step.title,
    detail: step.detail,
    verifyQuestion: step.verifyQuestion ?? "",
  }));
}

export function guideFromRunbook(row: KioskRunbookRow): KioskGuideOption {
  const steps = stepsFromRunbookRow(row);
  const first = steps[0];
  return {
    id: `runbook-${row.id}`,
    title: row.title,
    summary: first ? `${first.title}: ${first.detail}`.slice(0, 160) : row.title,
    source: "runbook",
    confidence: "high",
    steps,
  };
}

export function guideCardFromOption(option: KioskGuideOption, selected?: boolean): KioskGuideCard {
  return {
    id: option.id,
    title: option.title,
    summary: option.summary,
    confidence: option.confidence,
    source: option.source,
    selected,
  };
}

export function parseGuideIntent(value: string | undefined | null): KioskIntent | null {
  if (!value) return null;
  return isKioskIntent(value) ? value : null;
}