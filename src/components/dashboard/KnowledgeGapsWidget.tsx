"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { HeartPulse, Loader2 } from "lucide-react";

export function KnowledgeGapsWidget() {
  const [pending, setPending] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/dashboard/knowledge-overview")
      .then((res) => (res.ok ? res.json() : null))
      .then((payload) => {
        if (!cancelled) setPending(payload?.pendingGaps ?? 0);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) {
    return (
      <div className="rounded-lg border bg-card p-4 flex items-center justify-center gap-2 text-muted-foreground min-h-[140px]">
        <Loader2 className="h-4 w-4 animate-spin" />
        <span className="text-sm">Loading health…</span>
      </div>
    );
  }

  return (
    <div className="rounded-lg border bg-card p-4 flex flex-col min-h-[140px]">
      <div className="flex items-center gap-2 mb-3">
        <HeartPulse className="h-4 w-4 text-muted-foreground" />
        <h3 className="font-medium text-sm">Knowledge health</h3>
      </div>
      <p className="text-3xl font-semibold">{pending ?? 0}</p>
      <p className="text-sm text-muted-foreground mb-3">open gap{pending === 1 ? "" : "s"}</p>
      <Link href="/dashboard/analytics?tab=health" className="text-sm font-medium text-primary hover:underline mt-auto">
        Review inbox
      </Link>
    </div>
  );
}
