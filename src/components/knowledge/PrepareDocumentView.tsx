"use client";

import { PrepareDocumentPanel } from "./PrepareDocumentPanel";

export function PrepareDocumentView({ teamId }: { teamId: string }) {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold">Prepare document</h2>
        <p className="text-sm text-muted-foreground mt-1">
          Upload a file and rewrite it as Markdown. Klever keeps the original meaning and does not add steps or facts.
        </p>
        <p className="text-xs text-muted-foreground mt-2">
          Scanned PDFs without selectable text are not supported. Use Create when you want a new document drafted from sources.
        </p>
      </div>
      <div className="rounded-xl border p-4">
        <PrepareDocumentPanel teamId={teamId} />
      </div>
    </div>
  );
}
