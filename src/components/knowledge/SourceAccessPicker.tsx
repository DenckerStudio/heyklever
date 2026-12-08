"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { providerLabel, type ConnectorProvider } from "@/lib/connectors/types";

interface BindingRow {
  id: string;
  path_label: string;
  enabled: boolean;
  visibility_scope: string;
  provider: ConnectorProvider;
}

export function SourceAccessPicker({
  selectedIds,
  onChange,
}: {
  selectedIds: string[];
  onChange: (ids: string[]) => void;
}) {
  const [bindings, setBindings] = useState<BindingRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/connectors/bindings")
      .then((res) => res.json())
      .then((data) => {
        if (!cancelled) setBindings(data.bindings ?? []);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground py-4">
        <Loader2 className="h-4 w-4 animate-spin" />
        Loading sources…
      </div>
    );
  }

  if (bindings.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No synced folders yet.{" "}
        <Link href="/dashboard/knowledge" className="text-primary hover:underline">
          Connect a source
        </Link>{" "}
        first, then pick which folders this Client URL can answer from.
      </p>
    );
  }

  const toggle = (id: string) => {
    onChange(selectedIds.includes(id) ? selectedIds.filter((item) => item !== id) : [...selectedIds, id]);
  };

  return (
    <ul className="divide-y rounded-xl border">
      {bindings.map((binding) => {
        const checked = selectedIds.includes(binding.id);
        return (
          <li key={binding.id}>
            <button
              type="button"
              onClick={() => toggle(binding.id)}
              className={cn(
                "w-full text-left px-4 py-3 flex items-center justify-between gap-3",
                checked && "bg-primary/5"
              )}
            >
              <div className="min-w-0">
                <p className="text-sm font-medium truncate">{binding.path_label}</p>
                <p className="text-xs text-muted-foreground">
                  {providerLabel(binding.provider)} · {binding.visibility_scope}
                </p>
              </div>
              <span
                className={cn(
                  "h-4 w-4 rounded border flex items-center justify-center shrink-0",
                  checked ? "bg-primary border-primary" : "border-muted-foreground/40"
                )}
              >
                {checked && <span className="h-2 w-2 rounded-sm bg-primary-foreground" />}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
