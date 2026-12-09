"use client";

import { useCallback, useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataIngestionPanel } from "@/components/ui/data-ingestion-panel";
import { FileText, Loader2, RefreshCw } from "lucide-react";
import { providerLabel, type ConnectorProvider } from "@/lib/connectors/types";

interface LibraryFile {
  id: string;
  file_name: string;
  canonical_file_id?: string | null;
  ingest_status: string;
  last_synced_at: string | null;
  last_error: string | null;
  data_connector_bindings?: { path_label: string; provider: ConnectorProvider };
}

interface ConnectorRun {
  id: string;
  status: string;
  started_at: string;
  files_added: number;
  files_updated: number;
  files_failed: number;
  log_summary: string | null;
}

const STATUS_LABEL: Record<string, string> = {
  pending: "Queued",
  indexing: "Indexing",
  indexed: "Synced",
  updated: "Updated",
  skipped: "Unchanged",
  error: "Error",
  deleted: "Removed",
};

export function LibraryView({ teamId }: { teamId: string }) {
  const [files, setFiles] = useState<LibraryFile[]>([]);
  const [runs, setRuns] = useState<ConnectorRun[]>([]);
  const [loading, setLoading] = useState(true);
  const [showUpload, setShowUpload] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/connectors/files");
      const data = await res.json();
      setFiles(data.files ?? []);
      setRuns(data.runs ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, teamId]);

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold">Library</h2>
          <p className="text-sm text-muted-foreground mt-1">
            Everything currently indexed. Updated files replace the previous version.
          </p>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={() => void load()}>
            <RefreshCw className="h-4 w-4 mr-1" />
            Refresh
          </Button>
          <Button size="sm" variant={showUpload ? "secondary" : "outline"} onClick={() => setShowUpload((v) => !v)}>
            Upload file
          </Button>
        </div>
      </div>

      {showUpload && (
        <div className="rounded-xl border bg-muted/20 p-4">
          <DataIngestionPanel teamId={teamId} onSuccess={() => void load()} />
        </div>
      )}

      {runs[0] && (
        <p className="text-xs text-muted-foreground">
          Last sync {new Date(runs[0].started_at).toLocaleString()}: {runs[0].files_added} added, {runs[0].files_updated}{" "}
          updated, {runs[0].files_failed} failed
          {runs[0].log_summary ? ` — ${runs[0].log_summary}` : ""}
        </p>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-16 text-muted-foreground gap-2">
          <Loader2 className="h-5 w-5 animate-spin" />
          Loading library…
        </div>
      ) : files.length === 0 ? (
        <div className="rounded-xl border border-dashed p-10 text-center text-muted-foreground">
          <FileText className="h-8 w-8 mx-auto mb-2 opacity-50" />
          <p>No synced files yet. Connect a source or upload a document.</p>
        </div>
      ) : (
        <ul className="divide-y rounded-xl border">
          {files.map((file) => (
            <li key={file.id} className="flex items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <p className="text-sm font-medium truncate">{file.file_name}</p>
                <p className="text-xs text-muted-foreground truncate">
                  {file.data_connector_bindings
                    ? `${providerLabel(file.data_connector_bindings.provider)} · ${file.data_connector_bindings.path_label}`
                    : "Uploaded"}
                  {file.last_synced_at ? ` · ${new Date(file.last_synced_at).toLocaleString()}` : ""}
                </p>
                {file.last_error && <p className="text-xs text-destructive">{file.last_error}</p>}
              </div>
              <div className="flex items-center gap-2">
                {file.canonical_file_id && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      void fetch("/api/knowledge/revisions/enqueue", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          sourceFileId: file.canonical_file_id,
                          fileName: file.file_name,
                        }),
                      })
                        .then((response) => response.json())
                        .then((data) => {
                          if (data.revisionId) {
                            window.location.assign(`/dashboard/knowledge/review?id=${data.revisionId}`);
                          }
                        });
                    }}
                  >
                    Forbered for kiosk
                  </Button>
                )}
                <Badge variant={file.ingest_status === "error" ? "destructive" : "outline"}>
                  {STATUS_LABEL[file.ingest_status] ?? file.ingest_status}
                </Badge>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
