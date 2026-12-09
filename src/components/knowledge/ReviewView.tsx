"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  parseArticleMarkdown,
  renderArticleMarkdown,
  type ArticleSections,
} from "@/lib/knowledge/article-schema";
import { Check, Loader2, Sparkles, X } from "lucide-react";

interface Revision {
  id: string;
  source_file_name: string | null;
  source_file_id: string;
  proposed_title: string;
  proposed_markdown: string;
  quality_report: {
    issues?: string[];
    reasons?: string[];
    source_excerpt?: string;
  };
  status: string;
  updated_at: string;
}

const QUICK_EDITS = [
  { id: "shorter", label: "Kortere" },
  { id: "clearer", label: "Tydeligere" },
  { id: "steps", label: "Legg til et steg" },
] as const;

function fieldsFromMarkdown(markdown: string): { title: string; sections: ArticleSections } | null {
  const parsed = parseArticleMarkdown(markdown);
  if (!parsed.article) return null;
  return { title: parsed.article.frontmatter.title, sections: parsed.article.sections };
}

function markdownFromFields(title: string, sections: ArticleSections): string {
  return renderArticleMarkdown({
    frontmatter: {
      title: title.trim() || "Uten tittel",
      intent: "how_to",
      audience: "kiosk",
      systems: [],
      aliases: [],
      language: "no",
      visibility: "public",
    },
    sections,
  });
}

function issueLabel(issue: string): string {
  if (issue === "needs_ocr" || issue === "empty_text") return "Vi har ikke lest teksten ennå";
  if (issue.startsWith("missing_")) return "Utkastet mangler en del";
  return issue.replaceAll("_", " ");
}

function ReviewStudio({ teamId }: { teamId: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const selectedId = params.get("id");
  const [revisions, setRevisions] = useState<Revision[]>([]);
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState("");
  const [sections, setSections] = useState<ArticleSections>({
    gjelder: "",
    svar: "",
    ikkeDette: "",
    kilder: "",
  });
  const [selection, setSelection] = useState("");
  const [instruction, setInstruction] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const response = await fetch("/api/knowledge/revisions?status=pending_review");
    const data = await response.json();
    if (!response.ok) {
      setError(data.error || "Kunne ikke hente utkast");
      setRevisions([]);
    } else {
      setError(null);
      setRevisions(data.revisions ?? []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load, teamId]);

  const selected = revisions.find((revision) => revision.id === selectedId) ?? null;

  useEffect(() => {
    if (!selected) return;
    const fields = fieldsFromMarkdown(selected.proposed_markdown);
    if (!fields) return;
    setTitle(fields.title);
    setSections(fields.sections);
    setError(null);
    setMessage(null);
  }, [selected]);

  const open = (id: string) => {
    router.push(`/dashboard/knowledge/review?id=${id}`);
  };

  const currentMarkdown = useMemo(() => markdownFromFields(title, sections), [title, sections]);

  const applyRevision = (revision: Revision) => {
    setRevisions((current) => current.map((item) => (item.id === revision.id ? revision : item)));
    const fields = fieldsFromMarkdown(revision.proposed_markdown);
    if (fields) {
      setTitle(fields.title);
      setSections(fields.sections);
    }
  };

  const rewrite = async (nextInstruction: string) => {
    if (!selected) return;
    setBusy("ai");
    setError(null);
    setMessage("Skriver utkast…");
    try {
      const response = await fetch(`/api/knowledge/revisions/${selected.id}/regenerate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          instruction: selection
            ? `${nextInstruction} Endre bare dette utdraget og behold resten: «${selection}».`
            : nextInstruction,
          markdown: currentMarkdown,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "AI svarte ikke");
      applyRevision(data.revision);
      setSelection("");
      setInstruction("");
      setMessage("Utkastet er oppdatert. Les stegene før du publiserer.");
    } catch (cause) {
      setMessage(null);
      setError(cause instanceof Error ? cause.message : "AI svarte ikke");
    } finally {
      setBusy(null);
    }
  };

  const publish = async () => {
    if (!selected) return;
    setBusy("publish");
    setError(null);
    try {
      const response = await fetch(`/api/knowledge/revisions/${selected.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "approve", markdown: currentMarkdown }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Kunne ikke publisere");
      setMessage("Publisert til kiosken.");
      router.push("/dashboard/knowledge/review");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Kunne ikke publisere");
    } finally {
      setBusy(null);
    }
  };

  const reject = async () => {
    if (!selected) return;
    setBusy("reject");
    setError(null);
    try {
      const response = await fetch(`/api/knowledge/revisions/${selected.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reject", reason: "Ikke publiser" }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Kunne ikke avvise");
      router.push("/dashboard/knowledge/review");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Kunne ikke avvise");
    } finally {
      setBusy(null);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16 text-muted-foreground gap-2">
        <Loader2 className="h-5 w-5 animate-spin" />
        Henter utkast…
      </div>
    );
  }

  if (!selected) {
    return (
      <div className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold">Gjennomgå artikler</h2>
          <p className="text-sm text-muted-foreground mt-1">
            Filer som ikke er klare for kiosken ligger her. Ingenting publiseres før du godkjenner.
          </p>
        </div>
        {error && <p className="text-sm text-destructive">{error}</p>}
        {revisions.length === 0 ? (
          <div className="rounded-xl border border-dashed p-10 text-center text-muted-foreground">
            Ingen utkast venter. Last opp en fil, så skriver AI et forslag når det trengs.
          </div>
        ) : (
          <ul className="divide-y rounded-xl border">
            {revisions.map((revision) => (
              <li key={revision.id}>
                <button
                  type="button"
                  onClick={() => open(revision.id)}
                  className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-muted/40"
                >
                  <span>
                    <span className="block text-sm font-medium">
                      {revision.source_file_name || revision.proposed_title}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {(revision.quality_report.issues ?? []).slice(0, 2).map(issueLabel).join(" · ") ||
                        "Klar for redigering"}
                    </span>
                  </span>
                  <Badge variant="outline">Utkast</Badge>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <button
            type="button"
            className="text-xs text-muted-foreground hover:text-foreground"
            onClick={() => router.push("/dashboard/knowledge/review")}
          >
            Alle utkast
          </button>
          <h2 className="text-lg font-semibold mt-1">{selected.source_file_name || "Utkast"}</h2>
          <p className="text-sm text-muted-foreground">
            Kilden blir liggende internt. Kiosken bruker bare artikkelen du publiserer.
          </p>
        </div>
        <Badge variant="outline">Venter</Badge>
      </div>

      {selected.quality_report.source_excerpt ? (
        <details className="rounded-xl border p-4">
          <summary className="cursor-pointer text-sm font-medium">Kildetekst</summary>
          <pre className="mt-3 max-h-48 overflow-auto whitespace-pre-wrap text-xs text-muted-foreground">
            {selected.quality_report.source_excerpt.slice(0, 4000)}
          </pre>
        </details>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_220px]">
        <div className="space-y-3 rounded-xl border p-4">
          <label className="block space-y-1">
            <span className="text-xs font-medium text-muted-foreground">Tittel</span>
            <Input value={title} onChange={(event) => setTitle(event.target.value)} />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-muted-foreground">Når gjelder dette?</span>
            <Textarea
              value={sections.gjelder}
              onChange={(event) => setSections({ ...sections, gjelder: event.target.value })}
              rows={3}
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-muted-foreground">Steg</span>
            <Textarea
              value={sections.svar}
              onChange={(event) => setSections({ ...sections, svar: event.target.value })}
              onSelect={(event) => {
                const el = event.currentTarget;
                setSelection(el.value.slice(el.selectionStart, el.selectionEnd).trim());
              }}
              rows={8}
            />
            {selection ? (
              <span className="text-xs text-muted-foreground">
                Markert tekst kan skrives om med knappene under.
              </span>
            ) : (
              <span className="text-xs text-muted-foreground">Marker tekst i stegene for å endre bare den delen.</span>
            )}
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-muted-foreground">Dette er ikke svaret på</span>
            <Textarea
              value={sections.ikkeDette}
              onChange={(event) => setSections({ ...sections, ikkeDette: event.target.value })}
              rows={3}
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-muted-foreground">Kilde</span>
            <Input
              value={sections.kilder}
              onChange={(event) => setSections({ ...sections, kilder: event.target.value })}
            />
          </label>
        </div>
        <aside className="rounded-xl border bg-muted/20 p-4 space-y-3 h-fit">
          <p className="text-sm font-medium">Hva kiosken skal si</p>
          <ol className="list-decimal pl-4 text-sm space-y-1 text-muted-foreground">
            {sections.svar
              .split("\n")
              .map((line) => line.replace(/^\d+\.\s*/, "").trim())
              .filter(Boolean)
              .slice(0, 6)
              .map((line) => (
                <li key={line}>{line}</li>
              ))}
          </ol>
        </aside>
      </div>

      <div className="rounded-xl border p-3 space-y-3">
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" className="gap-2" disabled={busy !== null} onClick={() => void rewrite("Skriv et kort utkast fra kilden.")}>
            {busy === "ai" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            Skriv med AI
          </Button>
          {QUICK_EDITS.map((action) => (
            <Button
              key={action.id}
              type="button"
              size="sm"
              variant="outline"
              disabled={busy !== null}
              onClick={() => void rewrite(action.label)}
            >
              {action.label}
            </Button>
          ))}
        </div>
        <div className="flex gap-2">
          <Input
            value={instruction}
            placeholder="Si hva som skal endres"
            onChange={(event) => setInstruction(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && instruction.trim()) void rewrite(instruction.trim());
            }}
          />
          <Button
            type="button"
            variant="secondary"
            disabled={busy !== null || !instruction.trim()}
            onClick={() => void rewrite(instruction.trim())}
          >
            Endre
          </Button>
        </div>
        {message && <p className="text-sm text-muted-foreground">{message}</p>}
        {error && <p className="text-sm text-destructive">{error}</p>}
      </div>

      <div className="flex flex-wrap gap-2">
        <Button type="button" className="gap-2" disabled={busy !== null} onClick={() => void publish()}>
          {busy === "publish" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
          Publiser til kiosken
        </Button>
        <Button type="button" variant="outline" className="gap-2" disabled={busy !== null} onClick={() => void reject()}>
          <X className="h-4 w-4" />
          Ikke publiser
        </Button>
      </div>
    </div>
  );
}

export function ReviewView({ teamId }: { teamId: string }) {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center py-16 text-muted-foreground gap-2">
          <Loader2 className="h-5 w-5 animate-spin" />
          Henter utkast…
        </div>
      }
    >
      <ReviewStudio teamId={teamId} />
    </Suspense>
  );
}
