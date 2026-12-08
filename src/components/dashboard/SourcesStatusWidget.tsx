"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { FolderSync, Loader2, PlugZap } from "lucide-react";
import { providerLabel, type ConnectorProvider } from "@/lib/connectors/types";

interface ConnectorRow {
  provider: ConnectorProvider;
  status: string;
  account_email: string | null;
  last_synced_at: string | null;
}

interface OverviewPayload {
  connectors: ConnectorRow[];
  enabledBindings: number;
  lastRun: { started_at: string; status: string } | null;
}

export function SourcesStatusWidget() {
  const [data, setData] = useState<OverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/dashboard/knowledge-overview")
      .then((res) => (res.ok ? res.json() : null))
      .then((payload) => {
        if (!cancelled) setData(payload);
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
        <span className="text-sm">Loading sources…</span>
      </div>
    );
  }

  const connected = (data?.connectors ?? []).filter((c) => c.status === "connected");

  return (
    <div className="rounded-lg border bg-card p-4 min-h-[140px]">
      <div className="flex items-center gap-2 mb-3">
        <PlugZap className="h-4 w-4 text-muted-foreground" />
        <h3 className="font-medium text-sm">Sources</h3>
      </div>
      {connected.length === 0 ? (
        <p className="text-sm text-muted-foreground mb-3">No drives connected yet.</p>
      ) : (
        <ul className="space-y-1.5 mb-3">
          {connected.map((row) => (
            <li key={row.provider} className="text-sm flex justify-between gap-2">
              <span>{providerLabel(row.provider)}</span>
              <span className="text-muted-foreground truncate">
                {row.last_synced_at ? new Date(row.last_synced_at).toLocaleDateString() : "Ready"}
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-muted-foreground mb-2">
        {data?.enabledBindings ?? 0} folder{data?.enabledBindings === 1 ? "" : "s"} syncing automatically
      </p>
      <Link href="/dashboard/knowledge" className="text-sm font-medium text-primary hover:underline inline-flex items-center gap-1">
        <FolderSync className="h-3.5 w-3.5" />
        Manage sources
      </Link>
    </div>
  );
}
