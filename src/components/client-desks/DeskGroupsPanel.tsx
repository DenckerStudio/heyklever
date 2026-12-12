"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Loader2, Users } from "lucide-react";
import { SourceAccessPicker } from "@/components/knowledge/SourceAccessPicker";
import { FileAccessSelector } from "@/components/settings/FileAccessSelector";
import { knowledgeAccessWarning, type ClientKnowledgeSettings } from "@/lib/knowledge/client-access";

interface DeskGroup {
  id: string;
  name: string;
  settings: ClientKnowledgeSettings;
}

export function DeskGroupsPanel({ teamId }: { teamId: string }) {
  const [groups, setGroups] = useState<DeskGroup[]>([]);
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [fileGroupId, setFileGroupId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch(`/api/teams/desk-groups?teamId=${encodeURIComponent(teamId)}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not load groups");
      setGroups(data.groups ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load groups");
    } finally {
      setLoading(false);
    }
  }, [teamId]);

  useEffect(() => {
    void load();
  }, [load]);

  const createGroup = async () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    setError(null);
    const response = await fetch("/api/teams/desk-groups", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ teamId, name: trimmed, settings: { fileAccessMode: "all_public" } }),
    });
    const data = await response.json();
    if (!response.ok) {
      setError(data.error || "Could not create group");
      return;
    }
    setName("");
    setGroups((prev) => [...prev, data.group].sort((a, b) => a.name.localeCompare(b.name)));
  };

  const saveSettings = async (group: DeskGroup, settings: Partial<ClientKnowledgeSettings>) => {
    const response = await fetch(`/api/teams/desk-groups/${group.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ teamId, settings }),
    });
    const data = await response.json();
    if (!response.ok) {
      setError(data.error || "Could not update group");
      return;
    }
    setGroups((prev) => prev.map((item) => (item.id === group.id ? data.group : item)));
  };

  const removeGroup = async (group: DeskGroup) => {
    const response = await fetch(`/api/teams/desk-groups/${group.id}`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ teamId }),
    });
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      setError(data.error || "Could not delete group");
      return;
    }
    setGroups((prev) => prev.filter((item) => item.id !== group.id));
  };

  return (
    <section className="rounded-xl border bg-card p-5 space-y-4">
      <div>
        <div className="flex items-center gap-2">
          <Users className="h-4 w-4 text-primary" />
          <h2 className="text-sm font-medium">Desk groups</h2>
        </div>
        <p className="text-sm text-muted-foreground mt-1">
          Put desks in a group so they share one set of folders and files. A desk uses the group or its own access, not both.
        </p>
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
      <div className="flex gap-2">
        <Input value={name} placeholder="Lobby kiosks" onChange={(event) => setName(event.target.value)} />
        <Button type="button" onClick={() => void createGroup()} disabled={!name.trim()}>
          Add group
        </Button>
      </div>
      {loading ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading groups…
        </div>
      ) : groups.length === 0 ? (
        <p className="text-sm text-muted-foreground">No groups yet.</p>
      ) : (
        <ul className="space-y-4">
          {groups.map((group) => {
            const mode = group.settings?.fileAccessMode || "all_public";
            const warning = knowledgeAccessWarning(group.settings);
            return (
              <li key={group.id} className="rounded-lg border p-4 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <p className="font-medium">{group.name}</p>
                  <Button type="button" variant="ghost" size="sm" onClick={() => void removeGroup(group)}>
                    Delete
                  </Button>
                </div>
                {warning && <p className="text-sm text-amber-700 dark:text-amber-300">{warning}</p>}
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      ["all_public", "All public"],
                      ["selected_sources", "Selected folders"],
                      ["selected_files", "Selected files"],
                    ] as const
                  ).map(([value, label]) => (
                    <Button
                      key={value}
                      type="button"
                      size="sm"
                      variant={mode === value ? "default" : "outline"}
                      onClick={() => void saveSettings(group, { fileAccessMode: value })}
                    >
                      {label}
                    </Button>
                  ))}
                </div>
                {mode === "selected_sources" && (
                  <SourceAccessPicker
                    selectedIds={group.settings?.allowedBindingIds || []}
                    onChange={(ids) => {
                      void saveSettings(group, { allowedBindingIds: ids });
                    }}
                  />
                )}
                {mode === "selected_files" && (
                  <Button type="button" variant="outline" size="sm" onClick={() => setFileGroupId(group.id)}>
                    {(group.settings?.allowedFileIds || []).length} files selected
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {fileGroupId && (
        <FileAccessSelector
          open
          onOpenChange={(open) => {
            if (!open) setFileGroupId(null);
          }}
          selectedFileIds={groups.find((group) => group.id === fileGroupId)?.settings?.allowedFileIds || []}
          onSelectionChange={(fileIds) => {
            const group = groups.find((item) => item.id === fileGroupId);
            if (group) void saveSettings(group, { allowedFileIds: fileIds });
          }}
        />
      )}
    </section>
  );
}
