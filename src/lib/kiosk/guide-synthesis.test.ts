import assert from "node:assert/strict";
import test from "node:test";
import { mergeRunbooksAndSynthesis } from "./guide-synthesis";
import { guideFromRunbook, type KioskRunbookRow } from "./guides";

const wifiRunbook: KioskRunbookRow = {
  id: "rb-1",
  slug: "wifi",
  intent: "wifi_guest",
  title: "Koble til Wi-Fi",
  language: "no",
  prerequisites: [],
  steps: [
    { id: "s1", title: "Glem nettverket", detail: "Wi-Fi-innstillinger → Glem.", verifyQuestion: "Ferdig?" },
  ],
  escalateIf: "",
  requiresIdentity: false,
};

test("mergeRunbooksAndSynthesis prefers runbooks and dedupes titles", () => {
  const merged = mergeRunbooksAndSynthesis(
    [wifiRunbook],
    [
      {
        ...guideFromRunbook(wifiRunbook),
        id: "synth-dup",
        source: "synthesized",
        confidence: "medium",
      },
      {
        id: "synth-2",
        title: "Gjestenett",
        summary: "For telefon",
        source: "synthesized",
        confidence: "medium",
        steps: [
          { id: "s1", title: "Velg nett", detail: "...", verifyQuestion: "?" },
          { id: "s2", title: "Logg inn", detail: "...", verifyQuestion: "?" },
        ],
      },
    ],
    3,
  );
  assert.equal(merged.length, 2);
  assert.equal(merged[0]?.source, "runbook");
  assert.equal(merged[1]?.title, "Gjestenett");
});