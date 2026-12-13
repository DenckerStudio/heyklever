"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import {
  Bot,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  Monitor,
  Users,
  X,
} from "lucide-react";
import type { DriveItem } from "@/components/drive/types";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { FileVisibilityMenu } from "@/components/ui/file-visibility-menu";
import { cn } from "@/lib/utils";
import type { ClientKnowledgeSettings } from "@/lib/knowledge/client-access";
import { fileIncludesKnowledgeId, notebookKnowledgeFileId } from "@/lib/knowledge/notebook-file-id";

type PreviewType = "pdf" | "image" | "text" | "other";

function classifyFile(name: string): PreviewType {
  const ext = name.split(".").pop()?.toLowerCase() || "";
  if (ext === "pdf") return "pdf";
  if (["png", "jpg", "jpeg", "gif", "webp", "svg", "bmp", "ico"].includes(ext)) return "image";
  if (["txt", "md", "json", "csv", "log", "xml", "yaml", "yml", "html", "tsx", "ts", "js", "jsx"].includes(ext)) {
    return "text";
  }
  return "other";
}

interface DeskGroupRow {
  id: string;
  name: string;
  settings?: ClientKnowledgeSettings | null;
}

type ClientDeskSettings = ClientKnowledgeSettings & {
  interfaceMode?: "chat" | "whisper_kiosk";
  displayName?: string;
};

interface ClientDeskRow {
  id: string;
  name: string;
  display_code: string;
  knowledge_acl_source?: string | null;
  settings?: ClientDeskSettings | null;
}

interface NotebookFileDetailPanelProps {
  file: DriveItem;
  scope?: "public" | "private";
  onClose: () => void;
  onAskAI: (file: DriveItem) => void;
}

export function NotebookFileDetailPanel({
  file,
  scope = "public",
  onClose,
  onAskAI,
}: NotebookFileDetailPanelProps) {
  const storagePath = file.path || file.name;
  const downloadUrl = `/api/storage/download?scope=${scope}&path=${encodeURIComponent(storagePath)}`;
  const previewType = classifyFile(file.name);
  const fileId = notebookKnowledgeFileId(file);

  const [loadingPreview, setLoadingPreview] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [textContent, setTextContent] = useState<string | null>(null);

  const [groups, setGroups] = useState<DeskGroupRow[]>([]);
  const [desks, setDesks] = useState<ClientDeskRow[]>([]);
  const [loadingMeta, setLoadingMeta] = useState(true);
  const [savingTarget, setSavingTarget] = useState<string | null>(null);

  const loadAssociations = useCallback(async () => {
    setLoadingMeta(true);
    try {
      const [groupRes, deskRes] = await Promise.all([
        fetch("/api/teams/desk-groups"),
        fetch("/api/teams/client-urls"),
      ]);
      const groupBody = groupRes.ok ? await groupRes.json() : { groups: [] };
      const deskBody = deskRes.ok ? await deskRes.json() : { clientUrls: [] };
      setGroups(groupBody.groups ?? []);
      setDesks(deskBody.clientUrls ?? []);
    } finally {
      setLoadingMeta(false);
    }
  }, []);

  useEffect(() => {
    void loadAssociations();
  }, [loadAssociations, file.id]);

  useEffect(() => {
    let cancelled = false;
    setPreviewError(null);
    setBlobUrl(null);
    setTextContent(null);
    setLoadingPreview(true);

    const load = async () => {
      try {
        if (previewType === "pdf" || previewType === "image") {
          const res = await fetch(downloadUrl);
          if (!res.ok) throw new Error("Could not load file");
          const blob = await res.blob();
          if (!cancelled) setBlobUrl(URL.createObjectURL(blob));
        } else if (previewType === "text") {
          const res = await fetch(downloadUrl);
          if (!res.ok) throw new Error("Could not load file");
          const text = await res.text();
          if (!cancelled) setTextContent(text.length > 120_000 ? `${text.slice(0, 120_000)}\n\n…` : text);
        }
      } catch (err) {
        if (!cancelled) {
          setPreviewError(err instanceof Error ? err.message : "Could not preview file");
        }
      } finally {
        if (!cancelled) setLoadingPreview(false);
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [downloadUrl, previewType, file.id]);

  useEffect(() => {
    return () => {
      if (blobUrl?.startsWith("blob:")) URL.revokeObjectURL(blobUrl);
    };
  }, [blobUrl]);

  const updateGroup = async (group: DeskGroupRow, attach: boolean) => {
    const key = `group:${group.id}`;
    setSavingTarget(key);
    try {
      const current = group.settings?.allowedFileIds ?? [];
      const next = attach
        ? [...new Set([...current, fileId])]
        : current.filter((id) => id !== fileId && id !== file.name);
      const res = await fetch(`/api/teams/desk-groups/${group.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          settings: { fileAccessMode: "selected_files", allowedFileIds: next },
        }),
      });
      if (!res.ok) throw new Error((await res.json()).error ?? "Update failed");
      await loadAssociations();
    } catch (err) {
      console.error(err);
    } finally {
      setSavingTarget(null);
    }
  };

  const updateDesk = async (desk: ClientDeskRow, attach: boolean) => {
    if (desk.knowledge_acl_source === "group") return;
    const key = `desk:${desk.id}`;
    setSavingTarget(key);
    try {
      const settings = desk.settings ?? {};
      const current = settings.allowedFileIds ?? [];
      const next = attach
        ? [...new Set([...current, fileId])]
        : current.filter((id) => id !== fileId && id !== file.name);
      const res = await fetch("/api/teams/client-urls", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: desk.id,
          settings: {
            fileAccessMode: attach ? "selected_files" : settings.fileAccessMode,
            allowedFileIds: next,
          },
        }),
      });
      if (!res.ok) throw new Error((await res.json()).error ?? "Update failed");
      await loadAssociations();
    } catch (err) {
      console.error(err);
    } finally {
      setSavingTarget(null);
    }
  };

  const kiosks = desks.filter((d) => d.settings?.interfaceMode === "whisper_kiosk");
  const chatDesks = desks.filter((d) => d.settings?.interfaceMode !== "whisper_kiosk");

  return (
    <div className="flex flex-col h-full min-h-0">
      <header className="h-14 px-4 flex items-center justify-between gap-2 border-b border-border/30 bg-background/40 shrink-0">
        <div className="min-w-0 flex items-center gap-2">
          <FileText className="w-4 h-4 text-primary shrink-0" />
          <h2 className="text-sm font-semibold truncate" title={file.name}>
            {file.name}
          </h2>
        </div>
        <Button type="button" variant="ghost" size="icon" className="shrink-0" onClick={onClose} aria-label="Close file">
          <X className="w-4 h-4" />
        </Button>
      </header>

      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        <p className="text-xs text-muted-foreground truncate" title={storagePath}>
          {storagePath}
        </p>

        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" variant="outline" asChild>
            <a href={downloadUrl} download={file.name}>
              <Download className="w-4 h-4 mr-1" />
              Download
            </a>
          </Button>
          <Button type="button" size="sm" variant="outline" asChild>
            <a href={downloadUrl} target="_blank" rel="noopener noreferrer">
              <ExternalLink className="w-4 h-4 mr-1" />
              Open
            </a>
          </Button>
          <Button type="button" size="sm" variant="secondary" onClick={() => onAskAI(file)}>
            <Bot className="w-4 h-4 mr-1" />
            Ask AI
          </Button>
        </div>

        <section className="rounded-xl border p-4 space-y-3">
          <h3 className="text-sm font-medium">Preview</h3>
          <div className="min-h-[140px] max-h-[320px] overflow-auto rounded-lg border bg-muted/20">
            {loadingPreview ? (
              <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
                <Loader2 className="w-4 h-4 animate-spin" />
                Loading preview…
              </div>
            ) : previewError ? (
              <p className="p-4 text-sm text-muted-foreground">{previewError}</p>
            ) : previewType === "pdf" && blobUrl ? (
              <iframe title={file.name} src={blobUrl} className="w-full h-[300px] border-0" />
            ) : previewType === "image" && blobUrl ? (
              <div className="relative w-full min-h-[160px]">
                <Image src={blobUrl} alt={file.name} fill className="object-contain p-2" unoptimized />
              </div>
            ) : previewType === "text" && textContent !== null ? (
              <pre className="p-3 text-xs whitespace-pre-wrap font-mono">{textContent}</pre>
            ) : (
              <p className="p-4 text-sm text-muted-foreground">
                No inline preview for this file type. Use Open or Download above.
              </p>
            )}
          </div>
        </section>

        <section className="rounded-xl border p-4">
          <h3 className="text-sm font-medium mb-3">Who can see this file</h3>
          <FileVisibilityMenu fileName={file.name} />
        </section>

        <section className="rounded-xl border p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-muted-foreground" />
            <h3 className="text-sm font-medium">Desk groups</h3>
          </div>
          <p className="text-xs text-muted-foreground">
            Attach this file so desks that use the group&apos;s &quot;Selected files&quot; access can answer from it.
          </p>
          {loadingMeta ? (
            <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
          ) : groups.length === 0 ? (
            <p className="text-sm text-muted-foreground">No desk groups yet. Create one under Client desks.</p>
          ) : (
            <ul className="space-y-2">
              {groups.map((group) => {
                const attached = fileIncludesKnowledgeId(group.settings?.allowedFileIds, file);
                const busy = savingTarget === `group:${group.id}`;
                return (
                  <li key={group.id} className="flex items-center justify-between gap-2">
                    <span className="text-sm truncate">{group.name}</span>
                    <Button
                      type="button"
                      size="sm"
                      variant={attached ? "default" : "outline"}
                      disabled={busy}
                      onClick={() => void updateGroup(group, !attached)}
                    >
                      {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : attached ? "In group" : "Add to group"}
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="rounded-xl border p-4 space-y-4">
          <div className="flex items-center gap-2">
            <Monitor className="w-4 h-4 text-muted-foreground" />
            <h3 className="text-sm font-medium">Kiosks & client desks</h3>
          </div>
          <p className="text-xs text-muted-foreground">
            Adds this file to a desk&apos;s selected library. Desks using a group for access are managed in the group above.
          </p>
          {loadingMeta ? (
            <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
          ) : desks.length === 0 ? (
            <p className="text-sm text-muted-foreground">No client desks configured.</p>
          ) : (
            <>
              {kiosks.length > 0 && (
                <DeskToggleList
                  title="Walk-up kiosks"
                  rows={kiosks}
                  file={file}
                  savingTarget={savingTarget}
                  onToggle={updateDesk}
                />
              )}
              {chatDesks.length > 0 && (
                <DeskToggleList
                  title="Chat desks"
                  rows={chatDesks}
                  file={file}
                  savingTarget={savingTarget}
                  onToggle={updateDesk}
                />
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}

function DeskToggleList({
  title,
  rows,
  file,
  savingTarget,
  onToggle,
}: {
  title: string;
  rows: ClientDeskRow[];
  file: DriveItem;
  savingTarget: string | null;
  onToggle: (desk: ClientDeskRow, attach: boolean) => void;
}) {
  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-muted-foreground">{title}</p>
      <ul className="space-y-2">
        {rows.map((desk) => {
          const usesGroup = desk.knowledge_acl_source === "group";
          const attached = fileIncludesKnowledgeId(desk.settings?.allowedFileIds, file);
          const busy = savingTarget === `desk:${desk.id}`;
          const label = desk.settings?.displayName || desk.name || desk.display_code;
          return (
            <li key={desk.id} className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm truncate">{label}</p>
                {usesGroup && (
                  <Badge variant="outline" className="text-[10px] mt-0.5">
                    Uses group ACL
                  </Badge>
                )}
              </div>
              <Button
                type="button"
                size="sm"
                variant={attached ? "default" : "outline"}
                disabled={busy || usesGroup}
                className={cn(usesGroup && "opacity-50")}
                onClick={() => void onToggle(desk, !attached)}
              >
                {busy ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : attached ? (
                  "Attached"
                ) : (
                  "Add to desk"
                )}
              </Button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}