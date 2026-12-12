"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronRight, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface RunbookStep {
  id: string;
  title: string;
  detail: string;
  verifyQuestion: string;
}

interface KioskRunbook {
  id: string;
  slug: string;
  intent: string;
  title: string;
  language: string;
  prerequisites: string[];
  steps: RunbookStep[];
  escalateIf: string;
  requiresIdentity: boolean;
  isPublished: boolean;
}

const INTENT_LABELS: Record<string, string> = {
  password_reset: "Password",
  mfa: "MFA",
  vpn: "VPN",
  wifi_guest: "Wi-Fi",
  software_request: "Software",
  hardware: "Hardware",
  phishing: "Phishing",
  printer: "Printer",
  outlook: "Outlook",
  other: "Other",
};

function languageLabel(code: string): string {
  if (code === "no") return "Norwegian";
  if (code === "en") return "English";
  return code;
}

interface KioskKnowledgePanelProps {
  teamId: string;
  canAdmin: boolean;
}

export function KioskKnowledgePanel({ teamId, canAdmin }: KioskKnowledgePanelProps) {
  const [runbooks, setRunbooks] = useState<KioskRunbook[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [languageFilter, setLanguageFilter] = useState<"all" | "no" | "en">("all");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/kiosk/runbooks?teamId=${teamId}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Could not load kiosk knowledge");
      setRunbooks(data.runbooks ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load kiosk knowledge");
    } finally {
      setLoading(false);
    }
  }, [teamId]);

  useEffect(() => {
    void load();
  }, [load]);

  const visible = useMemo(() => {
    const filtered = languageFilter === "all"
      ? runbooks
      : runbooks.filter((runbook) => runbook.language === languageFilter);
    const rank = (code: string) => {
      const index = ["no", "en"].indexOf(code);
      return index === -1 ? 2 : index;
    };
    return [...filtered].sort((a, b) => {
      const lang = rank(a.language) - rank(b.language);
      if (lang !== 0) return lang;
      return a.title.localeCompare(b.title);
    });
  }, [languageFilter, runbooks]);

  const publishedCount = runbooks.filter((runbook) => runbook.isPublished).length;

  async function installPilot() {
    setSaving("seed");
    setError(null);
    setMessage(null);
    const response = await fetch("/api/kiosk/runbooks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ teamId, action: "seed-pilot" }),
    });
    const data = await response.json();
    setSaving(null);
    if (!response.ok) {
      setError(data.error ?? "Could not install procedures");
      return;
    }
    setMessage(`Installed ${data.seeded} floor procedures. English desks use the English set. Every other desk language uses Norwegian.`);
    await load();
  }

  async function setPublished(runbook: KioskRunbook, isPublished: boolean) {
    setSaving(runbook.id);
    setError(null);
    const response = await fetch("/api/kiosk/runbooks", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ teamId, id: runbook.id, isPublished }),
    });
    const data = await response.json();
    setSaving(null);
    if (!response.ok) {
      setError(data.error ?? "Could not update this procedure");
      return;
    }
    setRunbooks((current) => current.map((item) => (
      item.id === runbook.id ? { ...item, isPublished } : item
    )));
  }

  return (
    <section className="rounded-2xl border border-border/40 bg-background/60 p-5 space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold">Kiosk knowledge</h2>
          <p className="text-sm text-muted-foreground mt-1">
            These are the step-by-step procedures a walk-up kiosk follows. They are not files in the library.
            A desk set to English uses the English procedures. Every other language uses Norwegian.
            Unpublished procedures stay hidden from the kiosk.
          </p>
          {!loading && (
            <p className="text-sm mt-2">
              {publishedCount} of {runbooks.length} published
            </p>
          )}
        </div>
        <Button onClick={() => void installPilot()} disabled={!canAdmin || saving === "seed"} className="shrink-0">
          {saving === "seed" ? <Loader2 className="h-4 w-4 animate-spin" /> : "Install pilot procedures"}
        </Button>
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}
      {message && <p className="text-sm text-emerald-600 dark:text-emerald-400">{message}</p>}

      {loading ? (
        <div className="flex justify-center py-8">
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        </div>
      ) : runbooks.length === 0 ? (
        <p className="text-sm text-muted-foreground rounded-xl border border-dashed p-4">
          No floor procedures yet. Until you install them, a kiosk can only answer from the documents attached to that desk.
        </p>
      ) : (
        <>
          <div className="flex gap-2">
            {([
              ["all", "All"],
              ["no", "Norwegian"],
              ["en", "English"],
            ] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setLanguageFilter(id)}
                className={cn(
                  "rounded-full px-3 py-1 text-xs font-medium",
                  languageFilter === id ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
                )}
              >
                {label}
              </button>
            ))}
          </div>
          <ul className="space-y-2">
            {visible.map((runbook) => {
              const open = openId === runbook.id;
              return (
                <li key={runbook.id} className="rounded-xl border border-border/40">
                  <div className="flex items-start gap-3 p-3">
                    <button
                      type="button"
                      className="flex min-w-0 flex-1 items-start gap-2 text-left"
                      onClick={() => setOpenId(open ? null : runbook.id)}
                    >
                      <ChevronRight className={cn("mt-0.5 h-4 w-4 shrink-0 transition-transform", open && "rotate-90")} />
                      <span className="min-w-0">
                        <span className="block text-sm font-medium">{runbook.title}</span>
                        <span className="mt-0.5 block text-xs text-muted-foreground">
                          {languageLabel(runbook.language)}
                          {" · "}
                          {INTENT_LABELS[runbook.intent] ?? runbook.intent}
                          {" · "}
                          {runbook.steps.length} steps
                          {runbook.requiresIdentity ? " · Sign-in required" : ""}
                          {runbook.isPublished ? "" : " · Hidden from kiosk"}
                        </span>
                      </span>
                    </button>
                    <label className="flex items-center gap-2 text-xs shrink-0">
                      <input
                        type="checkbox"
                        checked={runbook.isPublished}
                        disabled={!canAdmin || saving === runbook.id}
                        onChange={(event) => void setPublished(runbook, event.target.checked)}
                      />
                      Published
                    </label>
                  </div>
                  {open && (
                    <div className="border-t border-border/40 px-4 py-3 space-y-3 text-sm">
                      {runbook.prerequisites.length > 0 && (
                        <div>
                          <p className="text-xs font-medium text-muted-foreground">Before starting</p>
                          <ul className="mt-1 list-disc pl-5 space-y-1">
                            {runbook.prerequisites.map((item) => <li key={item}>{item}</li>)}
                          </ul>
                        </div>
                      )}
                      <ol className="space-y-3">
                        {runbook.steps.map((step, index) => (
                          <li key={step.id}>
                            <p className="font-medium">{index + 1}. {step.title}</p>
                            {step.detail && <p className="text-muted-foreground">{step.detail}</p>}
                            {step.verifyQuestion && (
                              <p className="text-xs text-muted-foreground">Check: {step.verifyQuestion}</p>
                            )}
                          </li>
                        ))}
                      </ol>
                      {runbook.escalateIf && (
                        <p className="text-xs text-muted-foreground">Escalate if: {runbook.escalateIf}</p>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
