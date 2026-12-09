"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

export function NewDraftForm() {
  const router = useRouter();
  const [text, setText] = useState("");
  const [fileName, setFileName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onFile = async (file: File | null) => {
    if (!file) {
      setFileName("");
      return;
    }
    setFileName(file.name);
    const lower = file.name.toLowerCase();
    const isText = file.type.startsWith("text/") || lower.endsWith(".txt") || lower.endsWith(".md");
    if (!isText) return;
    const fileText = (await file.text()).trim();
    if (!fileText) return;
    setText((current) => (current.trim() ? current : fileText));
  };

  const submit = async () => {
    const trimmed = text.trim();
    if (!trimmed && !fileName) {
      setError("Lim inn tekst, eller velg en fil.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/knowledge/drafts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: trimmed,
          fileName: fileName || "utkast.md",
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Kunne ikke skrive utkast");
      router.push(`/dashboard/knowledge/review?id=${data.revisionId}`);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Kunne ikke skrive utkast");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-xl border p-4 space-y-3">
      <div>
        <h3 className="text-sm font-medium">Nytt utkast</h3>
        <p className="text-sm text-muted-foreground mt-1">
          Lim inn teksten eller velg en txt- eller md-fil. Ollama skriver artikkelen med en gang.
        </p>
      </div>
      <Textarea
        value={text}
        onChange={(event) => setText(event.target.value)}
        rows={8}
        placeholder="Lim inn kilden her"
        disabled={busy}
      />
      <label className="block text-sm text-muted-foreground">
        Fil
        <input
          type="file"
          accept=".txt,.md,.pdf,text/plain,text/markdown"
          className="mt-1 block w-full text-sm"
          disabled={busy}
          onChange={(event) => void onFile(event.target.files?.[0] ?? null)}
        />
      </label>
      {error && <p className="text-sm text-destructive">{error}</p>}
      <Button type="button" disabled={busy} onClick={() => void submit()}>
        {busy ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
        {busy ? "Skriver utkast…" : "Skriv utkast"}
      </Button>
    </div>
  );
}
