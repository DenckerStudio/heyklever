"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

export function OverviewView() {
  const [sources, setSources] = useState<number | null>(null);
  const [drafts, setDrafts] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const [overviewRes, draftRes] = await Promise.all([
        fetch("/api/dashboard/knowledge-overview"),
        fetch("/api/knowledge/revisions?status=pending_review"),
      ]);
      const overview = overviewRes.ok ? await overviewRes.json() : null;
      const draftPayload = draftRes.ok ? await draftRes.json() : null;
      if (cancelled) return;
      setSources(typeof overview?.enabledBindings === "number" ? overview.enabledBindings : 0);
      setDrafts(Array.isArray(draftPayload?.revisions) ? draftPayload.revisions.length : 0);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const sourceLabel = sources === null ? "…" : `${sources} ${sources === 1 ? "kilde" : "kilder"}`;
  const draftLabel = drafts === null ? "…" : `${drafts} ${drafts === 1 ? "åpent utkast" : "åpne utkast"}`;

  return (
    <div className="p-4 md:p-6 max-w-5xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Overview</h1>
        <p className="text-sm text-muted-foreground mt-1">
          <Link href="/dashboard/knowledge" className="font-medium text-primary hover:underline">
            {sourceLabel}
          </Link>
          {" · "}
          <Link href="/dashboard/knowledge/review" className="font-medium text-primary hover:underline">
            {draftLabel}
          </Link>
        </p>
      </div>
    </div>
  );
}
