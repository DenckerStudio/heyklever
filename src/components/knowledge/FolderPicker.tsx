"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { ChevronRight, File, Folder, HardDrive, Loader2, Server, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ConnectorProvider } from "@/lib/connectors/types";

interface PickerItem {
  id: string;
  name: string;
  folder?: boolean | Record<string, unknown>;
  type?: string;
  mimeType?: string;
  driveId?: string;
  parentReference?: { driveId?: string };
}

interface FolderPickerProps {
  provider: ConnectorProvider;
  connectorId: string;
  onBound?: () => void;
}

export function FolderPicker({ provider, connectorId, onBound }: FolderPickerProps) {
  const [path, setPath] = useState<Array<{ id: string; name: string; type: string; driveId?: string }>>([
    { id: "root", name: provider === "google_drive" ? "My Drive" : "Microsoft 365", type: "root" },
  ]);
  const [items, setItems] = useState<PickerItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [binding, setBinding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const current = path[path.length - 1];

  const fetchItems = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (provider === "google_drive") {
        const folderId = current.id === "root" ? "root" : current.id;
        const res = await fetch(`/api/connectors/google/list?id=${encodeURIComponent(folderId)}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to list folders");
        setItems(data.value || []);
        return;
      }

      const params = new URLSearchParams();
      params.set("type", current.type);
      if (current.id !== "root") params.set("id", current.id);
      if (current.driveId) params.set("driveId", current.driveId);
      const res = await fetch(`/api/integrations/microsoft/list?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to list Microsoft items");
      setItems(data.value || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to list items");
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [current.id, current.type, current.driveId, provider]);

  useEffect(() => {
    void fetchItems();
  }, [fetchItems]);

  const isFolder = (item: PickerItem) =>
    Boolean(item.folder) ||
    item.type === "category" ||
    item.mimeType === "application/vnd.google-apps.folder";

  const handleNavigate = (item: PickerItem) => {
    if (!isFolder(item)) return;
    let nextType = "folder";
    if (provider === "microsoft") {
      if (current.type === "root") nextType = item.id;
      else if (current.type === "sites") nextType = "site";
      else if (current.type === "site") nextType = "drive";
      else if (current.type === "teams") nextType = "team";
      else if (current.type === "team") nextType = "channel";
      else nextType = "folder";
    }
    const driveId =
      item.parentReference?.driveId ||
      item.driveId ||
      (current.type === "drive" ? current.id : current.driveId);
    setPath([...path, { id: item.id, name: item.name, type: nextType, driveId }]);
  };

  const bindCurrent = async (item?: PickerItem) => {
    const target = item ?? {
      id: current.id,
      name: path.map((p) => p.name).join(" / "),
      folder: true,
      driveId: current.driveId,
    };
    if (target.id === "root" && provider === "microsoft" && current.type === "root") {
      setError("Choose a folder, library, or site first.");
      return;
    }
    setBinding(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/connectors/bindings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          connectorId,
          externalId: target.id === "root" ? "root" : target.id,
          driveId: target.parentReference?.driveId || target.driveId || current.driveId || null,
          pathLabel: item ? `${path.map((p) => p.name).join(" / ")} / ${item.name}` : path.map((p) => p.name).join(" / "),
          syncNow: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to bind folder");
      const sync = data.sync;
      setMessage(
        sync
          ? `Indexing started (${sync.added ?? 0} new, ${sync.updated ?? 0} updated).`
          : "Folder connected."
      );
      onBound?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to connect folder");
    } finally {
      setBinding(false);
    }
  };

  return (
    <div className="flex flex-col h-full min-h-[320px]">
      <div className="flex items-center gap-1 text-sm text-muted-foreground px-1 pb-3 flex-wrap">
        {path.map((crumb, index) => (
          <button
            key={`${crumb.id}-${index}`}
            className="hover:text-foreground inline-flex items-center gap-1"
            onClick={() => setPath(path.slice(0, index + 1))}
          >
            {index > 0 && <ChevronRight className="h-3 w-3" />}
            {crumb.name}
          </button>
        ))}
      </div>

      {error && <p className="text-sm text-destructive mb-2">{error}</p>}
      {message && <p className="text-sm text-emerald-600 dark:text-emerald-400 mb-2">{message}</p>}

      <div className="flex-1 overflow-y-auto border rounded-lg divide-y min-h-[200px]">
        {loading ? (
          <div className="flex items-center justify-center h-40 text-muted-foreground gap-2">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading…
          </div>
        ) : items.length === 0 ? (
          <p className="text-sm text-muted-foreground p-4">No items in this folder.</p>
        ) : (
          items.map((item) => (
            <div
              key={item.id}
              className={cn(
                "flex items-center justify-between gap-3 px-3 py-2",
                isFolder(item) && "cursor-pointer hover:bg-muted/50"
              )}
            >
              <button
                className="flex items-center gap-2 min-w-0 text-left flex-1"
                onClick={() => handleNavigate(item)}
                disabled={!isFolder(item)}
              >
                <ItemIcon item={item} currentType={current.type} />
                <span className="truncate text-sm">{item.name}</span>
              </button>
              {isFolder(item) && current.type !== "root" && (
                <Button size="sm" variant="outline" disabled={binding} onClick={() => void bindCurrent(item)}>
                  Sync this
                </Button>
              )}
            </div>
          ))
        )}
      </div>

      <div className="pt-3 flex justify-end">
        <Button onClick={() => void bindCurrent()} disabled={binding || (provider === "microsoft" && current.type === "root")}>
          {binding ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
          Use this folder
        </Button>
      </div>
    </div>
  );
}

function ItemIcon({ item, currentType }: { item: PickerItem; currentType: string }) {
  if (currentType === "root") {
    if (item.id === "onedrive") return <HardDrive className="h-4 w-4 text-blue-500" />;
    if (item.id === "sites") return <Server className="h-4 w-4 text-teal-500" />;
    if (item.id === "teams") return <Users className="h-4 w-4 text-indigo-500" />;
  }
  if (item.folder || item.mimeType === "application/vnd.google-apps.folder" || item.type === "category") {
    return <Folder className="h-4 w-4 text-amber-500" />;
  }
  return <File className="h-4 w-4 text-muted-foreground" />;
}
