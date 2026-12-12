"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import type { KioskMetrics } from "@/lib/kiosk/metrics";

interface KioskHealth {
  clientCode: string;
  locationId: string | null;
  online: boolean;
  whisperReady: boolean;
  whisperReadyMs: number | null;
  lastError: string | null;
  lastSeenAt: string;
}

interface KioskAnalyticsResponse {
  windowDays: number;
  metrics: KioskMetrics;
  kiosks: KioskHealth[];
}

export function KioskDeflectionView() {
  const [data, setData] = useState<KioskAnalyticsResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/analytics/kiosk")
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error ?? "Could not load kiosk analytics");
        if (!cancelled) setData(body as KioskAnalyticsResponse);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not load kiosk analytics");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (error) return <p className="p-6 text-sm text-destructive">{error}</p>;
  if (!data) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const { metrics, kiosks } = data;
  return (
    <div className="h-full overflow-y-auto px-6 py-4">
      <div className="mx-auto max-w-screen-xl space-y-6">
        <p className="text-sm text-muted-foreground">Last {data.windowDays} days of walk-up kiosk visits.</p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="Deflection" value={`${metrics.deflectionRate}%`} detail={`${metrics.deflected} resolved without a ticket`} />
          <Stat label="First contact" value={`${metrics.fcrRate}%`} detail="Resolved with no escalation, among handled visits" />
          <Stat
            label="Median resolve"
            value={metrics.medianResolvedSeconds == null ? "—" : formatDuration(metrics.medianResolvedSeconds)}
            detail={`${metrics.completed} completed · ${metrics.escalated} escalated`}
          />
          <Stat label="Active now" value={String(metrics.active)} detail={`${metrics.timedOut} privacy timeouts · ${metrics.abandoned} abandoned`} />
        </div>

        <section className="rounded-xl border border-border/40">
          <header className="border-b border-border/40 px-4 py-3 text-sm font-semibold">By intent</header>
          <table className="w-full text-sm">
            <thead className="text-left text-muted-foreground">
              <tr>
                <th className="px-4 py-2 font-medium">Intent</th>
                <th className="px-4 py-2 font-medium">Visits</th>
                <th className="px-4 py-2 font-medium">Deflected</th>
                <th className="px-4 py-2 font-medium">Escalated</th>
              </tr>
            </thead>
            <tbody>
              {metrics.byIntent.length === 0 && (
                <tr>
                  <td className="px-4 py-4 text-muted-foreground" colSpan={4}>
                    No completed kiosk visits yet.
                  </td>
                </tr>
              )}
              {metrics.byIntent.map((row) => (
                <tr key={row.intent} className="border-t border-border/30">
                  <td className="px-4 py-2">{row.intent}</td>
                  <td className="px-4 py-2">{row.sessions}</td>
                  <td className="px-4 py-2">{row.deflected}</td>
                  <td className="px-4 py-2">{row.escalated}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="rounded-xl border border-border/40">
          <header className="border-b border-border/40 px-4 py-3 text-sm font-semibold">By location</header>
          <ul className="divide-y divide-border/30">
            {metrics.byLocation.length === 0 && <li className="px-4 py-4 text-sm text-muted-foreground">No locations yet.</li>}
            {metrics.byLocation.map((row) => (
              <li key={row.locationId} className="flex items-center justify-between px-4 py-3 text-sm">
                <span>{row.locationId}</span>
                <span className="text-muted-foreground">
                  {row.deflected}/{row.sessions} deflected ({row.deflectionRate}%)
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-xl border border-border/40">
          <header className="border-b border-border/40 px-4 py-3 text-sm font-semibold">Kiosk health</header>
          <ul className="divide-y divide-border/30">
            {kiosks.length === 0 && (
              <li className="px-4 py-4 text-sm text-muted-foreground">No heartbeat yet. Open a kiosk page to register it.</li>
            )}
            {kiosks.map((kiosk) => (
              <li key={kiosk.clientCode} className="px-4 py-3 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <span className="font-medium">{kiosk.clientCode}</span>
                  <span className={kiosk.online ? "text-emerald-600" : "text-muted-foreground"}>
                    {kiosk.online ? "Online" : "Offline"}
                  </span>
                </div>
                <p className="text-muted-foreground">
                  {kiosk.locationId || "No location"} · Whisper {kiosk.whisperReady ? "ready" : "not ready"}
                  {kiosk.whisperReadyMs != null ? ` in ${Math.round(kiosk.whisperReadyMs / 1000)}s` : ""}
                  {kiosk.lastError ? ` · ${kiosk.lastError}` : ""}
                </p>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}

function Stat({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <div className="rounded-xl border border-border/40 bg-card/50 p-4">
      <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-semibold">{value}</p>
      <p className="mt-1 text-xs text-muted-foreground">{detail}</p>
    </div>
  );
}

function formatDuration(seconds: number) {
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return `${minutes}m ${rest}s`;
}
