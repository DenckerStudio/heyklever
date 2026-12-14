import type { KioskRunbookView } from "@/components/client/kiosk/KioskRunbookStepper";
import type { KioskGuideOption } from "@/lib/kiosk/guides";
import type { KioskIntent } from "@/lib/kiosk/intents";

export function guideToRunbookView(guide: KioskGuideOption, intent: KioskIntent | null): KioskRunbookView {
  return {
    id: guide.id,
    title: guide.title,
    intent: intent ?? "other",
    prerequisites: [],
    steps: guide.steps.map((step) => ({
      id: step.id,
      title: step.title,
      detail: step.detail,
      verifyQuestion: step.verifyQuestion || "Fungerte det?",
    })),
    escalateIf: "",
    requiresIdentity: false,
  };
}