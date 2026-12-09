"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  FileText,
  Loader2,
  Sparkles,
  XCircle,
} from "lucide-react";
import { KIOSK_MIN_COSINE } from "@/lib/rag/kiosk-score";

interface MatchedDocument {
  fileId?: string;
  fileName?: string;
  similarity?: number;
}

interface Recommendation {
  id: string;
  document_name: string;
  topics: string[];
  summary: string;
  status: "pending" | "created" | "dismissed" | "analyzing";
  metadata_recommendations: {
    action?: string;
    suggestions?: string[];
    priority?: string;
    sample_queries?: string[];
    matched_documents?: MatchedDocument[];
    coverage_score?: number;
    target_file_id?: string | null;
    cluster_stats?: { query_count?: number; avg_problem_score?: number };
  };
  created_at: string;
}

export function HealthView({ teamId }: { teamId: string }) {
  const [loading, setLoading] = useState(true);
  const [recommendations, setRecommendations] = useState<Recommendation[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [updating, setUpdating] = useState<string | null>(null);
  const [dismissReason, setDismissReason] = useState<Record<string, string>>({});

  const fetchRecommendations = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch(`/api/analytics/recommendations?teamId=${teamId}`);
      const data = await res.json();
      setRecommendations(data.recommendations ?? []);
    } finally {
      setLoading(false);
    }
  }, [teamId]);

  useEffect(() => {
    void fetchRecommendations();
  }, [fetchRecommendations]);

  const grouped = useMemo(() => {
    const pending = recommendations.filter((r) => r.status === "pending" || r.status === "analyzing");
    const byDoc = new Map<string, Recommendation[]>();
    for (const rec of pending) {
      const key =
        rec.metadata_recommendations?.target_file_id ||
        rec.document_name.toLowerCase();
      const list = byDoc.get(key) ?? [];
      list.push(rec);
      byDoc.set(key, list);
    }
    const groups = Array.from(byDoc.values()).sort((a, b) => {
      const aCovered = (mergeGroup(a).metadata_recommendations?.coverage_score ?? 0) >= KIOSK_MIN_COSINE;
      const bCovered = (mergeGroup(b).metadata_recommendations?.coverage_score ?? 0) >= KIOSK_MIN_COSINE;
      if (aCovered === bCovered) return 0;
      return aCovered ? 1 : -1;
    });
    return { groups };
  }, [recommendations]);

  const updateStatus = async (id: string, status: string, reason?: string) => {
    setUpdating(id);
    try {
      await fetch("/api/analytics/recommendations", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status, reason }),
      });
      await fetchRecommendations();
    } finally {
      setUpdating(null);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16 text-muted-foreground gap-2">
        <Loader2 className="h-5 w-5 animate-spin" />
        Loading knowledge health…
      </div>
    );
  }

  const pendingCount = grouped.groups.length;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold">Knowledge health</h2>
        <p className="text-sm text-muted-foreground mt-1">
          One action per document. Gaps that already exist in the library are marked as improvements, not new files.
        </p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
        <StatCard label="Open gaps" value={pendingCount} />
        <StatCard label="Resolved" value={recommendations.filter((r) => r.status === "created").length} />
        <StatCard label="Dismissed" value={recommendations.filter((r) => r.status === "dismissed").length} />
      </div>

      {grouped.groups.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <Sparkles className="h-10 w-10 text-muted-foreground/40 mb-3" />
            <p className="text-muted-foreground">No open knowledge gaps</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {grouped.groups.map((group) => {
            const rec = mergeGroup(group);
            const meta = rec.metadata_recommendations || {};
            const matches = meta.matched_documents ?? [];
            const covered = (meta.coverage_score ?? 0) >= 0.72 && matches.length > 0;
            const isExpanded = expandedId === rec.id;
            return (
              <Card key={rec.id}>
                <CardHeader className="py-4 cursor-pointer" onClick={() => setExpandedId(isExpanded ? null : rec.id)}>
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        {rec.status === "analyzing" ? (
                          <Loader2 className="h-4 w-4 animate-spin text-blue-500" />
                        ) : (
                          <Clock className="h-4 w-4 text-amber-500" />
                        )}
                        <CardTitle className="text-base font-medium truncate">{rec.document_name}</CardTitle>
                      </div>
                      <p className="text-sm text-muted-foreground line-clamp-2">{rec.summary}</p>
                      {covered && (
                        <p className="text-xs text-emerald-600 dark:text-emerald-400 mt-2">
                          Already covered by {matches[0]?.fileName || "an existing document"} — improve instead of creating a new file.
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      {covered ? (
                        <Badge variant="secondary" className="text-xs">
                          Already covered
                        </Badge>
                      ) : meta.priority ? (
                        <Badge variant="outline" className="text-xs capitalize">
                          {meta.priority}
                        </Badge>
                      ) : null}
                      {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                    </div>
                  </div>
                </CardHeader>
                {isExpanded && (
                  <CardContent className="pt-0 pb-4 space-y-4">
                    {rec.topics.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {rec.topics.map((topic) => (
                          <Badge key={topic} variant="secondary" className="text-xs">
                            {topic}
                          </Badge>
                        ))}
                      </div>
                    )}
                    {matches.length > 0 && (
                      <div>
                        <p className="text-xs text-muted-foreground mb-1">Already in the library</p>
                        <ul className="text-sm space-y-1">
                          {matches.slice(0, 3).map((doc) => (
                            <li key={doc.fileId || doc.fileName} className="flex items-center gap-2">
                              <FileText className="h-3.5 w-3.5 text-muted-foreground" />
                              <span className="truncate">{doc.fileName}</span>
                              {typeof doc.similarity === "number" && (
                                <span className="text-xs text-muted-foreground">
                                  {Math.round(doc.similarity * 100)}%
                                </span>
                              )}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {rec.status === "pending" && (
                      <div className="space-y-2 pt-2 border-t">
                        <div className="flex flex-wrap gap-2">
                          <Button size="sm" onClick={() => void updateStatus(rec.id, "ai_fix")} disabled={updating === rec.id}>
                            {covered ? "Improve existing" : "Generate draft"}
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => void updateStatus(rec.id, "created")}>
                            <CheckCircle2 className="h-4 w-4 mr-1" />
                            Mark done
                          </Button>
                        </div>
                        <div className="flex flex-wrap gap-2 items-center">
                          <Input
                            value={dismissReason[rec.id] ?? ""}
                            onChange={(event) =>
                              setDismissReason((prev) => ({ ...prev, [rec.id]: event.target.value }))
                            }
                            placeholder="Dismiss reason (optional)"
                            className="h-8 max-w-xs"
                          />
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => void updateStatus(rec.id, "dismissed", dismissReason[rec.id])}
                            disabled={updating === rec.id}
                          >
                            <XCircle className="h-4 w-4 mr-1" />
                            Dismiss
                          </Button>
                        </div>
                      </div>
                    )}
                  </CardContent>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

function mergeGroup(group: Recommendation[]): Recommendation {
  if (group.length === 1) return group[0];
  const topics = Array.from(new Set(group.flatMap((item) => item.topics ?? [])));
  const primary = [...group].sort(
    (a, b) => (b.metadata_recommendations?.coverage_score ?? 0) - (a.metadata_recommendations?.coverage_score ?? 0)
  )[0];
  return { ...primary, topics };
}

function StatCard({ label, value }: { label: string; value: number }) {
  return (
    <Card>
      <CardContent className="pt-4">
        <p className="text-2xl font-bold">{value}</p>
        <p className="text-xs text-muted-foreground">{label}</p>
      </CardContent>
    </Card>
  );
}
