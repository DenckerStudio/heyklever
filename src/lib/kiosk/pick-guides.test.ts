import assert from "node:assert/strict";
import test from "node:test";
import {
  filterUsableKioskGuides,
  pickAutoKioskGuide,
  shouldShowKioskGuidePicker,
} from "./pick-guides";
import type { KioskGuideOption } from "./guides";

const synth = (confidence: KioskGuideOption["confidence"], id: string): KioskGuideOption => ({
  id,
  title: id,
  summary: "s",
  source: "synthesized",
  confidence,
  steps: [
    { id: "s1", title: "a", detail: "b", verifyQuestion: "c" },
    { id: "s2", title: "d", detail: "e", verifyQuestion: "f" },
  ],
});

test("filterUsableKioskGuides drops low-confidence synthesized guides", () => {
  const guides = [synth("high", "h"), synth("low", "l"), synth("medium", "m")];
  const usable = filterUsableKioskGuides(guides);
  assert.deepEqual(usable.map((g) => g.id), ["h", "m"]);
});

test("pickAutoKioskGuide requires high confidence", () => {
  assert.equal(pickAutoKioskGuide([synth("medium", "m")]), null);
  assert.equal(pickAutoKioskGuide([synth("high", "h")])?.id, "h");
});

test("shouldShowKioskGuidePicker needs two high-confidence guides", () => {
  assert.equal(shouldShowKioskGuidePicker([synth("high", "a")]), false);
  assert.equal(shouldShowKioskGuidePicker([synth("high", "a"), synth("high", "b")]), true);
  assert.equal(shouldShowKioskGuidePicker([synth("high", "a"), synth("medium", "b")]), false);
});