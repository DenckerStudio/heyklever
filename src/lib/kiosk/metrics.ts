export interface KioskSessionMetric {
  status: string;
  feedback: string | null;
  intent: string | null;
  location_id: string | null;
  ticket_id: string | null;
  started_at: string;
  ended_at: string | null;
}

export interface KioskHeartbeatMetric {
  client_code: string;
  location_id: string | null;
  whisper_ready: boolean;
  whisper_ready_ms: number | null;
  last_error: string | null;
  last_seen_at: string;
}

export interface IntentBreakdown {
  intent: string;
  sessions: number;
  deflected: number;
  escalated: number;
}

export interface LocationBreakdown {
  locationId: string;
  sessions: number;
  deflected: number;
  deflectionRate: number;
}

export interface KioskMetrics {
  sessions: number;
  completed: number;
  deflected: number;
  escalated: number;
  abandoned: number;
  timedOut: number;
  active: number;
  deflectionRate: number;
  fcrRate: number;
  medianResolvedSeconds: number | null;
  byIntent: IntentBreakdown[];
  byLocation: LocationBreakdown[];
}

const RESOLVED = new Set(["resolved"]);

export function isDeflected(row: KioskSessionMetric): boolean {
  const resolved = row.feedback === "resolved" || RESOLVED.has(row.status);
  return resolved && !row.ticket_id;
}

export function isCompleted(row: KioskSessionMetric): boolean {
  return row.status !== "active";
}

function rate(part: number, whole: number): number {
  if (whole <= 0) return 0;
  return Math.round((part / whole) * 1000) / 10;
}

export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    return Math.round((sorted[mid - 1] + sorted[mid]) / 2);
  }
  return sorted[mid];
}

export function summarizeKioskSessions(rows: KioskSessionMetric[]): KioskMetrics {
  const completedRows = rows.filter(isCompleted);
  const deflectedRows = completedRows.filter(isDeflected);
  const escalated = completedRows.filter((row) => row.status === "escalated" || Boolean(row.ticket_id)).length;
  const resolvedOrEscalated = completedRows.filter(
    (row) => isDeflected(row) || row.status === "escalated" || row.status === "resolved" || Boolean(row.ticket_id),
  );
  const durations = completedRows
    .filter((row) => isDeflected(row) && row.ended_at)
    .map((row) => (Date.parse(row.ended_at as string) - Date.parse(row.started_at)) / 1000)
    .filter((seconds) => Number.isFinite(seconds) && seconds >= 0);

  const intentMap = new Map<string, IntentBreakdown>();
  const locationMap = new Map<string, { sessions: number; deflected: number }>();

  for (const row of completedRows) {
    const intent = row.intent || "other";
    const current = intentMap.get(intent) ?? { intent, sessions: 0, deflected: 0, escalated: 0 };
    current.sessions += 1;
    if (isDeflected(row)) current.deflected += 1;
    if (row.status === "escalated" || row.ticket_id) current.escalated += 1;
    intentMap.set(intent, current);

    const locationId = row.location_id || "unassigned";
    const location = locationMap.get(locationId) ?? { sessions: 0, deflected: 0 };
    location.sessions += 1;
    if (isDeflected(row)) location.deflected += 1;
    locationMap.set(locationId, location);
  }

  return {
    sessions: rows.length,
    completed: completedRows.length,
    deflected: deflectedRows.length,
    escalated,
    abandoned: rows.filter((row) => row.status === "abandoned").length,
    timedOut: rows.filter((row) => row.status === "timed_out").length,
    active: rows.filter((row) => row.status === "active").length,
    deflectionRate: rate(deflectedRows.length, completedRows.length),
    fcrRate: rate(deflectedRows.length, resolvedOrEscalated.length),
    medianResolvedSeconds: median(durations),
    byIntent: [...intentMap.values()].sort((a, b) => b.sessions - a.sessions),
    byLocation: [...locationMap.entries()]
      .map(([locationId, value]) => ({
        locationId,
        sessions: value.sessions,
        deflected: value.deflected,
        deflectionRate: rate(value.deflected, value.sessions),
      }))
      .sort((a, b) => b.sessions - a.sessions),
  };
}

export function heartbeatHealth(rows: KioskHeartbeatMetric[], nowMs = Date.now()) {
  const onlineWindowMs = 2 * 60 * 1000;
  return rows.map((row) => {
    const ageMs = nowMs - Date.parse(row.last_seen_at);
    return {
      clientCode: row.client_code,
      locationId: row.location_id,
      online: Number.isFinite(ageMs) && ageMs <= onlineWindowMs,
      whisperReady: row.whisper_ready,
      whisperReadyMs: row.whisper_ready_ms,
      lastError: row.last_error,
      lastSeenAt: row.last_seen_at,
    };
  });
}
