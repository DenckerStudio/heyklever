"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Folder, FileText, Loader2 } from "lucide-react";
import { providerLabel, type ConnectorProvider } from "@/lib/connectors/types";

interface InventoryBinding {
  id: string;
  path_label: string;
  provider: ConnectorProvider;
  enabled: boolean;
  visibility_scope: string;
}

interface InventoryFile {
  name: string;
  path: string;
  visibilityScope: string;
}

interface InventoryFolder {
  name: string;
  path: string;
}

interface InventoryResponse {
  bindings: InventoryBinding[];
  bindingFileCounts: Record<string, number>;
  librarySummary: { total: number; indexed: number; pending: number; error: number };
  storageFolders: InventoryFolder[];
  storageFiles: InventoryFile[];
}

export function KnowledgeInventory({ teamId }: { teamId: string }) {
  const [data, setData] = useState<InventoryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/knowledge/inventory?teamId=${encodeURIComponent(teamId)}`);
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Could not load knowledge inventory");
      setData(body as InventoryResponse);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load knowledge inventory");
    } finally {
      setLoading(false);
    }
  }, [teamId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground py-6">
        <Loader2 className="h-4 w-4 animate-spin" />
        Loading knowledge…
      </div>
    );
  }

  if (error || !data) {
    return <p className="text-sm text-destructive">{error || "Could not load knowledge inventory"}</p>;
  }

  const indexed = data.librarySummary?.indexed ?? 0;
  const totalLibrary = data.librarySummary?.total ?? 0;
  const storageCount = data.storageFolders.length + data.storageFiles.length;
  const noConnectors = data.bindings.length === 0;
  const connectorsWithoutFiles = !noConnectors && totalLibrary === 0;

  return (
    <div className="space-y-4 rounded-xl border bg-card p-5">
      <div>
        <h3 className="font-medium">Knowledge this team can use</h3>
        <p className="text-sm text-muted-foreground mt-1">
          Synced folders and files in team storage. Desks answer from the public and restricted items you attach.
        </p>
      </div>

      {noConnectors && storageCount === 0 && (
        <p className="text-sm text-muted-foreground">
          No connectors and no files in team storage yet. Connect a source above, or upload files in Notebook.
        </p>
      )}
      {connectorsWithoutFiles && (
        <p className="text-sm text-amber-700 dark:text-amber-300">
          Folders are connected, but none of their files are in the library yet.{" "}
          <Link href="/dashboard/knowledge/library" className="underline">
            Open Library
          </Link>{" "}
          and run Sync now.
        </p>
      )}
      {!noConnectors && totalLibrary > 0 && indexed === 0 && (
        <p className="text-sm text-muted-foreground">
          {totalLibrary} library file{totalLibrary === 1 ? "" : "s"} queued or failed.{" "}
          <Link href="/dashboard/knowledge/library" className="underline">
            Review Library
          </Link>
          .
        </p>
      )}
      {storageCount > 0 && totalLibrary === 0 && (
        <p className="text-sm text-muted-foreground">
          Files are in storage. They show up in answers after ingest.{" "}
          <Link href="/dashboard/knowledge/library" className="underline">
            Open Library
          </Link>
          .
        </p>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground mb-2">Synced folders</p>
          {data.bindings.length === 0 ? (
            <p className="text-sm text-muted-foreground">No synced folders.</p>
          ) : (
            <ul className="divide-y rounded-lg border">
              {data.bindings.map((binding) => (
                <li key={binding.id} className="px-3 py-2 flex items-center justify-between gap-2">
                  <div className="min-w-0 flex items-center gap-2">
                    <Folder className="h-4 w-4 shrink-0 text-muted-foreground" />
                    <div className="min-w-0">
                      <p className="text-sm truncate">{binding.path_label}</p>
                      <p className="text-xs text-muted-foreground">
                        {providerLabel(binding.provider)} · {data.bindingFileCounts[binding.id] ?? 0} files
                      </p>
                    </div>
                  </div>
                  <Badge variant="outline">{binding.visibility_scope}</Badge>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground mb-2">Team storage</p>
          {storageCount === 0 ? (
            <p className="text-sm text-muted-foreground">No folders or files at the team root.</p>
          ) : (
            <ul className="divide-y rounded-lg border max-h-72 overflow-y-auto">
              {data.storageFolders.map((folder) => (
                <li key={`folder-${folder.path}`} className="px-3 py-2 flex items-center gap-2 text-sm">
                  <Folder className="h-4 w-4 text-muted-foreground" />
                  <span className="truncate">{folder.name}</span>
                  <Badge variant="outline" className="ml-auto">folder</Badge>
                </li>
              ))}
              {data.storageFiles.map((file) => (
                <li key={`file-${file.path}`} className="px-3 py-2 flex items-center gap-2 text-sm">
                  <FileText className="h-4 w-4 text-muted-foreground" />
                  <span className="truncate">{file.name}</span>
                  <Badge variant="outline" className="ml-auto">{file.visibilityScope}</Badge>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
