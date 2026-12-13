"use client";

import { useCallback, useState } from "react";
import { useDropzone } from "react-dropzone";
import { AlertTriangle, CheckCircle2, FileText, Loader2, Upload, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn, normalizeFileName } from "@/lib/utils";
import { markdownLibraryName } from "@/lib/knowledge/library-status";

interface LibraryUploadPanelProps {
  teamId: string;
  onSuccess?: () => void;
}

type UploadState = "idle" | "normalizing" | "saving" | "success" | "needs_team" | "error";

interface UploadResult {
  fileName: string;
  markdownName: string;
  status: UploadState;
  issues: string[];
  error?: string;
}

async function putMarkdown(fileName: string, markdown: string, sourceName: string) {
  const blob = new Blob([markdown], { type: "text/markdown" });
  const startRes = await fetch("/api/storage/upload/start", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      fileName,
      fileSize: blob.size,
      contentType: "text/markdown",
      scope: "public",
    }),
  });
  if (!startRes.ok) {
    const body = await startRes.json().catch(() => ({}));
    throw new Error(typeof body.error === "string" ? body.error : "Failed to get upload URL");
  }
  const { uploadUrl, path: objectPath, bucketId } = await startRes.json();
  const uploadRes = await fetch(uploadUrl, { method: "PUT", body: blob });
  if (!uploadRes.ok) throw new Error("Failed to store Markdown");

  const ingestRes = await fetch("/api/storage/ingest", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      bucketId,
      objectPath,
      fileName,
      content: markdown,
      visibilityScope: "internal",
      sourceFileName: sourceName,
    }),
  });
  if (!ingestRes.ok) {
    const body = await ingestRes.json().catch(() => ({}));
    throw new Error(typeof body.error === "string" ? body.error : "Indexing failed");
  }
}

export function LibraryUploadPanel({ teamId, onSuccess }: LibraryUploadPanelProps) {
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<UploadResult[]>([]);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop: (accepted) => setFiles((prev) => [...prev, ...accepted]),
    disabled: busy,
    accept: {
      "application/pdf": [".pdf"],
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document": [".docx"],
      "application/msword": [".doc"],
      "text/plain": [".txt"],
      "text/markdown": [".md", ".markdown"],
    },
  });

  const handleUpload = useCallback(async () => {
    if (files.length === 0) return;
    setBusy(true);
    const next: UploadResult[] = [];

    for (const file of files) {
      const markdownName = normalizeFileName(markdownLibraryName(file.name));
      const current: UploadResult = {
        fileName: file.name,
        markdownName,
        status: "normalizing",
        issues: [],
      };
      setResults([...next, current]);

      try {
        const formData = new FormData();
        formData.append("file", file);
        formData.append("teamId", teamId);
        const normalizeRes = await fetch("/api/knowledge/normalize-markdown", {
          method: "POST",
          body: formData,
        });
        const body = await normalizeRes.json().catch(() => ({}));
        if (!normalizeRes.ok) {
          throw new Error(typeof body.error === "string" ? body.error : "Could not convert to Markdown");
        }
        const document = typeof body.document === "string" ? body.document : "";
        const issues = Array.isArray(body.issues) ? (body.issues as string[]) : [];
        current.status = "saving";
        current.issues = issues;
        setResults([...next, { ...current }]);

        await putMarkdown(markdownName, document, file.name);
        current.status = issues.length > 0 ? "needs_team" : "success";
      } catch (err) {
        current.status = "error";
        current.error = err instanceof Error ? err.message : "Upload failed";
      }
      next.push(current);
      setResults([...next]);
    }

    setBusy(false);
    setFiles([]);
    onSuccess?.();
  }, [files, onSuccess, teamId]);

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Uploads become Markdown without adding facts. If extraction is weak, you will be asked to fill the gaps.
      </p>
      <div
        {...getRootProps()}
        className={cn(
          "border-2 border-dashed rounded-xl p-6 text-center cursor-pointer",
          isDragActive ? "border-primary bg-primary/5" : "border-border/60 hover:border-primary/50",
          busy && "opacity-50 pointer-events-none"
        )}
      >
        <input {...getInputProps()} />
        <Upload className="h-6 w-6 mx-auto mb-2 text-primary" />
        <p className="text-sm font-medium">{isDragActive ? "Drop files here" : "PDF, Word, or Markdown"}</p>
      </div>

      {files.length > 0 && (
        <ul className="space-y-1 text-sm">
          {files.map((file) => (
            <li key={file.name} className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-muted-foreground" />
              {file.name}
            </li>
          ))}
        </ul>
      )}

      {files.length > 0 && (
        <Button type="button" onClick={() => void handleUpload()} disabled={busy} className="w-full">
          {busy ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Upload className="h-4 w-4 mr-2" />}
          Convert and index {files.length} file{files.length === 1 ? "" : "s"}
        </Button>
      )}

      {results.length > 0 && (
        <ul className="space-y-3">
          {results.map((result) => (
            <li key={result.fileName} className="rounded-lg border p-3 space-y-1">
              <div className="flex items-center gap-2 text-sm font-medium">
                {result.status === "success" && <CheckCircle2 className="h-4 w-4 text-emerald-500" />}
                {result.status === "needs_team" && <AlertTriangle className="h-4 w-4 text-amber-500" />}
                {result.status === "error" && <XCircle className="h-4 w-4 text-destructive" />}
                {(result.status === "normalizing" || result.status === "saving") && (
                  <Loader2 className="h-4 w-4 animate-spin" />
                )}
                <span className="truncate">{result.fileName}</span>
                <span className="text-xs text-muted-foreground truncate">→ {result.markdownName}</span>
              </div>
              {result.error && <p className="text-xs text-destructive">{result.error}</p>}
              {result.issues.map((issue) => (
                <p key={issue} className="text-xs text-amber-700 dark:text-amber-300">
                  {issue}
                </p>
              ))}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}