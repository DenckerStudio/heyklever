import type { KioskGuideOption } from "@/lib/kiosk/guides";

/** Synthesized guides with low confidence are withheld from the kiosk UI. */
export function isUsableKioskGuide(guide: KioskGuideOption): boolean {
  return guide.source === "runbook" || guide.confidence !== "low";
}

export function filterUsableKioskGuides(guides: KioskGuideOption[]): KioskGuideOption[] {
  return guides.filter(isUsableKioskGuide);
}

/** Auto-apply only when there is a high-confidence guide (published runbooks count as high). */
export function pickAutoKioskGuide(guides: KioskGuideOption[]): KioskGuideOption | null {
  const usable = filterUsableKioskGuides(guides);
  return usable.find((guide) => guide.confidence === "high") ?? null;
}

/** Show the picker sidebar only when two or more high-confidence alternatives exist. */
export function shouldShowKioskGuidePicker(guides: KioskGuideOption[]): boolean {
  const usable = filterUsableKioskGuides(guides);
  return usable.filter((guide) => guide.confidence === "high").length >= 2;
}