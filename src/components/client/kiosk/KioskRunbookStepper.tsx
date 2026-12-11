'use client';

import type { KioskIntent } from '@/lib/kiosk/intents';
import { kioskCopy } from '@/lib/kiosk/copy';

export interface KioskRunbookStep {
  id: string;
  title: string;
  detail: string;
  verifyQuestion: string;
}

export interface KioskRunbookView {
  id: string;
  title: string;
  intent: KioskIntent | string;
  prerequisites: string[];
  steps: KioskRunbookStep[];
  escalateIf: string;
  requiresIdentity: boolean;
}

interface KioskRunbookStepperProps {
  runbook: KioskRunbookView;
  stepIndex: number;
  language: string;
  blocked: boolean;
  onWorked: () => void;
  onFailed: () => void;
  onEscalate: () => void;
}

export function KioskRunbookStepper({
  runbook,
  stepIndex,
  language,
  blocked,
  onWorked,
  onFailed,
  onEscalate,
}: KioskRunbookStepperProps) {
  const copy = kioskCopy(language);
  const step = runbook.steps[stepIndex];
  if (!step) return null;
  const position = `${copy.step} ${stepIndex + 1} / ${runbook.steps.length}`;

  return (
    <div className="mt-6 space-y-5">
      <p className="text-xs font-bold uppercase tracking-[0.25em] text-emerald-300/80">{position}</p>
      <h3 className="text-3xl sm:text-5xl font-semibold tracking-tight">{step.title}</h3>
      <p className="text-xl sm:text-2xl leading-relaxed text-white/85">{step.detail}</p>
      <p className="text-lg text-emerald-100">{step.verifyQuestion}</p>
      {runbook.prerequisites.length > 0 && stepIndex === 0 && (
        <div className="rounded-2xl bg-white/5 px-4 py-3 text-sm text-white/70">
          <p className="font-semibold text-white/90">{copy.prerequisites}</p>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {runbook.prerequisites.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      )}
      {blocked ? (
        <p className="text-base text-amber-200">{copy.identityRequired}</p>
      ) : (
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={onWorked}
            className="rounded-full bg-emerald-500 px-6 py-3 text-sm font-semibold uppercase tracking-widest text-black"
          >
            {copy.worked}
          </button>
          <button
            type="button"
            onClick={onFailed}
            className="rounded-full border border-white/15 bg-white/5 px-6 py-3 text-sm uppercase tracking-widest"
          >
            {copy.retry}
          </button>
          <button
            type="button"
            onClick={onEscalate}
            className="rounded-full border border-amber-300/30 px-6 py-3 text-sm uppercase tracking-widest text-amber-100"
          >
            {copy.escalate}
          </button>
        </div>
      )}
      {runbook.escalateIf && (
        <p className="text-sm text-white/45">{runbook.escalateIf}</p>
      )}
    </div>
  );
}
