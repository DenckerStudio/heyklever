"use client";

import { useCallback, useState } from "react";
import { useDropzone } from "react-dropzone";
import { ArrowLeft, FileCode, Loader2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn, normalizeFileName } from "@/lib/utils";
import { DocumentPreview, type SaveOptions } from "@/components/train-ai/DocumentPreview";

interface PrepareDocumentPanelProps {
  teamId: string;
}

type Step = "upload" | "preview";

export function PrepareDocumentPanel({ teamId }: PrepareDocumentPanelProps) {
  const [step, setStep] = useState<Step>("upload");
  const [file, setFile] = useState<File | null>(null);
  const [language, setLanguage] = useState<"en" | "no">("en");
  const [runbookMode, setRunbookMode] = useState(false);
  const [document, setDocument] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onDrop = useCallback((accepted: File[]) => {
    setFile(accepted[0] ?? null);
    setError(null);
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    maxFiles: 1,
    accept: {
      "application/pdf": [".pdf"],
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document": [".docx"],
      "application/msword": [".doc"],
      "text/plain": [".txt"],
      "text/markdown": [".md", ".markdown"],
    },
  });

  const generate = useCallback(async () => {
    if (!file) return;
    setIsGenerating(true);
    setError(null);
    setStep("preview");
    setDocument("");

    const formData = new FormData();
    formData.append("file", file);
    formData.append("teamId", teamId);
    formData.append("language", language);
    formData.append("runbookMode", runbookMode ? "true" : "false");

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 300000);

    try {
      const response = await fetch("/api/knowledge/normalize-markdown", {
        method: "POST",
        body: formData,
        signal: controller.signal,
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(typeof body.error === "string" ? body.error : "Could not prepare document");
      }
      if (typeof body.document !== "string" || body.document.trim().length === 0) {
        throw new Error("The workflow returned empty Markdown");
      }
      setDocument(body.document);
    } catch (err) {
      const aborted = err instanceof Error && err.name === "AbortError";
      setError(aborted ? "Preparation timed out. Try a smaller file." : err instanceof Error ? err.message : "Could not prepare document");
      setStep("upload");
    } finally {
      clearTimeout(timeoutId);
      setIsGenerating(false);
    }
  }, [file, language, runbookMode, teamId]);

  const handleApprove = async (editedDocument: string, saveOptions?: SaveOptions) => {
    try {
    const timestamp = new Date().toISOString().split("T")[0];
    const fileName = normalizeFileName(`prepared-${timestamp}.md`);

    if (saveOptions) {
      const uploadStartRes = await fetch("/api/storage/upload/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fileName,
          fileSize: new Blob([editedDocument]).size,
          contentType: "text/markdown",
          scope: saveOptions.scope,
          path: saveOptions.folderPath,
        }),
      });

      if (!uploadStartRes.ok) {
        const errData = await uploadStartRes.json().catch(() => ({}));
        throw new Error(errData.error || "Failed to get upload URL");
      }

      const { uploadUrl, token, path: objectPath, bucketId } = await uploadStartRes.json();
      const uploadRes = await fetch(uploadUrl, {
        method: "PUT",
        headers: {
          "Content-Type": "text/markdown",
          Authorization: `Bearer ${token}`,
        },
        body: editedDocument,
      });
      if (!uploadRes.ok) {
        throw new Error("Failed to upload file to storage");
      }

      const ingestRes = await fetch("/api/storage/ingest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bucketId,
          objectPath,
          fileName,
          content: editedDocument,
          visibilityScope: saveOptions.visibilityScope,
          allowedClientCodes: saveOptions.allowedClientCodes,
        }),
      });
      if (!ingestRes.ok) {
        console.error("Ingest webhook failed but file was uploaded");
      }
    }

    const response = await fetch("/api/train-ai/approve", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        teamId,
        document: editedDocument,
        sourceContent: file ? [{ type: "file", name: file.name }] : [],
        outputType: "markdown-normalize",
        storageScope: saveOptions?.scope,
      }),
    });

    if (!response.ok) {
      let message = "Failed to approve document";
      try {
        const body = await response.json();
        if (body?.error) message = body.error;
        if (body?.details) message += `: ${body.details}`;
      } catch {
        // ignore non-JSON body
      }
      throw new Error(message);
    }

    setFile(null);
    setDocument("");
    setStep("upload");
    } catch (err) {
      console.error("Prepare approve error:", err);
      alert(err instanceof Error ? err.message : "Failed to save document");
    }
  };

  if (step === "preview") {
    return (
      <div className="space-y-4">
        <Button type="button" variant="ghost" size="sm" onClick={() => setStep("upload")} disabled={isGenerating}>
          <ArrowLeft className="h-4 w-4 mr-1" />
          Back
        </Button>
        {error && <p className="text-sm text-destructive">{error}</p>}
        <DocumentPreview
          document={document}
          isGenerating={isGenerating}
          outputType="markdown-normalize"
          onApprove={handleApprove}
          onRegenerate={() => {
            void generate();
          }}
        />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div
        {...getRootProps()}
        className={cn(
          "rounded-xl border border-dashed p-8 text-center cursor-pointer transition-colors",
          isDragActive ? "border-primary bg-primary/5" : "border-border hover:bg-muted/30"
        )}
      >
        <input {...getInputProps()} />
        <Upload className="h-8 w-8 mx-auto text-muted-foreground mb-3" />
        <p className="text-sm font-medium">Drop a PDF, Word, text, or Markdown file</p>
        <p className="text-xs text-muted-foreground mt-1">One file, up to 20 MB</p>
        {file && <p className="text-sm mt-3">{file.name}</p>}
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <label className="text-sm flex items-center gap-2">
          Language
          <select
            value={language}
            onChange={(event) => setLanguage(event.target.value === "no" ? "no" : "en")}
            className="rounded-md border bg-background px-2 py-1 text-sm"
          >
            <option value="en">English</option>
            <option value="no">Norsk</option>
          </select>
        </label>
        <label className="text-sm flex items-center gap-2">
          <input
            type="checkbox"
            checked={runbookMode}
            onChange={(event) => setRunbookMode(event.target.checked)}
          />
          Runbook-friendly headings and numbered steps
        </label>
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}

      <Button type="button" onClick={() => void generate()} disabled={!file || isGenerating}>
        {isGenerating ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <FileCode className="h-4 w-4 mr-2" />}
        Prepare Markdown
      </Button>
    </div>
  );
}
