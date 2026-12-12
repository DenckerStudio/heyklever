"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { FolderPicker } from "./FolderPicker";
import { URLMonitorPanel } from "@/components/train-ai/URLMonitorPanel";
import { KnowledgeInventory } from "./KnowledgeInventory";
import {
  CheckCircle2,
  FolderSync,
  Loader2,
  PlugZap,
  RefreshCw,
  Unplug,
} from "lucide-react";
import type { ConnectorProvider } from "@/lib/connectors/types";
import { providerLabel } from "@/lib/connectors/types";

interface ConnectorCard {
  provider: ConnectorProvider;
  label: string;
  connected: boolean;
  connector: {
    id: string;
    status: string;
    account_email: string | null;
    last_synced_at: string | null;
    last_error: string | null;
  } | null;
  account: { id: string; status: string; email: string | null } | null;
}

interface BindingRow {
  id: string;
  path_label: string;
  enabled: boolean;
  last_synced_at: string | null;
  visibility_scope: string;
  provider: ConnectorProvider;
  connector_id: string;
}

export function SourcesView({ teamId }: { teamId: string }) {
  const [connectors, setConnectors] = useState<ConnectorCard[]>([]);
  const [bindings, setBindings] = useState<BindingRow[]>([]);
  const [capabilities, setCapabilities] = useState({ google: false, microsoft: false });
  const [loading, setLoading] = useState(true);
  const [picker, setPicker] = useState<ConnectorProvider | null>(null);
  const [busyProvider, setBusyProvider] = useState<ConnectorProvider | null>(null);
  const [msClientId, setMsClientId] = useState("");
  const [msClientSecret, setMsClientSecret] = useState("");
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [connRes, bindRes, capRes] = await Promise.all([
        fetch("/api/connectors"),
        fetch("/api/connectors/bindings"),
        fetch("/api/connectors/connect"),
      ]);
      const conn = await connRes.json();
      const bind = await bindRes.json();
      const cap = await capRes.json();
      if (!connRes.ok) {
        setError(conn.error || "Failed to load sources");
        setConnectors([
          { provider: "google_drive", label: "Google Drive", connected: false, connector: null, account: null },
          { provider: "microsoft", label: "Microsoft 365", connected: false, connector: null, account: null },
        ]);
      } else {
        setConnectors(conn.connectors ?? []);
      }
      setBindings(bind.bindings ?? []);
      setCapabilities({ google: Boolean(cap.google), microsoft: Boolean(cap.microsoft) });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load sources");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const connect = async (provider: ConnectorProvider) => {
    setBusyProvider(provider);
    setError(null);
    try {
      const body: Record<string, string> = { provider, teamId };
      if (provider === "microsoft" && !capabilities.microsoft) {
        if (!msClientId || !msClientSecret) {
          throw new Error("Enter Azure app client ID and secret, or configure MICROSOFT_CLIENT_ID.");
        }
        body.clientId = msClientId;
        body.clientSecret = msClientSecret;
      }
      const res = await fetch("/api/connectors/connect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to start connection");
      if (data.authUrl) {
        window.location.href = data.authUrl;
        return;
      }
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Connect failed");
    } finally {
      setBusyProvider(null);
    }
  };

  const disconnect = async (provider: ConnectorProvider) => {
    if (!confirm("Disconnect this source? Folder bindings stay until you remove them.")) return;
    const res = await fetch("/api/integrations/disconnect", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ teamId, provider }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error || "Failed to disconnect");
      return;
    }
    await load();
  };

  const syncNow = async (bindingId?: string) => {
    setError(null);
    const res = await fetch("/api/connectors/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(bindingId ? { bindingId, teamId } : { teamId }),
    });
    const data = await res.json();
    if (!res.ok) setError(data.error || "Sync failed");
    await load();
  };

  const removeBinding = async (id: string) => {
    await fetch(`/api/connectors/bindings/${id}`, { method: "DELETE" });
    await load();
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16 text-muted-foreground gap-2">
        <Loader2 className="h-5 w-5 animate-spin" />
        Loading sources…
      </div>
    );
  }

  const pickerConnector = connectors.find((c) => c.provider === picker)?.connector;

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-lg font-semibold">Data sources</h2>
        <p className="text-sm text-muted-foreground mt-1">
          Connect a service, pick folders, and Klever keeps the knowledge base in sync. No re-upload when a file changes.
        </p>
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}

      <div className="grid gap-4 md:grid-cols-2">
        {connectors.map((card) => {
          const icon = card.provider === "google_drive" ? "/google-drive.png" : "/onedrive.png";
          const connected = card.connected;
          return (
            <div key={card.provider} className="rounded-xl border bg-card p-5 flex flex-col gap-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="h-11 w-11 rounded-lg bg-muted/60 flex items-center justify-center p-1.5">
                    <Image src={icon} alt={card.label} width={32} height={32} />
                  </div>
                  <div>
                    <h3 className="font-medium">{card.label}</h3>
                    {connected ? (
                      <span className="inline-flex items-center gap-1 text-xs text-emerald-600 dark:text-emerald-400 mt-1">
                        <CheckCircle2 className="h-3 w-3" />
                        Connected{card.account?.email || card.connector?.account_email ? ` as ${card.account?.email || card.connector?.account_email}` : ""}
                      </span>
                    ) : (
                      <span className="text-xs text-muted-foreground">Not connected</span>
                    )}
                  </div>
                </div>
                <PlugZap className="h-4 w-4 text-muted-foreground" />
              </div>

              {card.provider === "microsoft" && !connected && !capabilities.microsoft && (
                <div className="grid gap-2">
                  <Input
                    placeholder="Azure client ID"
                    value={msClientId}
                    onChange={(e) => setMsClientId(e.target.value)}
                  />
                  <Input
                    type="password"
                    placeholder="Azure client secret"
                    value={msClientSecret}
                    onChange={(e) => setMsClientSecret(e.target.value)}
                  />
                </div>
              )}

              {card.connector?.last_error && (
                <p className="text-xs text-destructive">{card.connector.last_error}</p>
              )}

              <div className="flex flex-wrap gap-2 mt-auto">
                {connected ? (
                  <>
                    <Button size="sm" onClick={() => setPicker(card.provider)}>
                      <FolderSync className="h-4 w-4 mr-1" />
                      Choose folders
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => void syncNow()}>
                      <RefreshCw className="h-4 w-4 mr-1" />
                      Sync now
                    </Button>
                    <Button size="sm" variant="ghost" className="text-destructive" onClick={() => void disconnect(card.provider)}>
                      <Unplug className="h-4 w-4 mr-1" />
                      Disconnect
                    </Button>
                  </>
                ) : (
                  <Button
                    size="sm"
                    onClick={() => void connect(card.provider)}
                    disabled={busyProvider === card.provider}
                    className="w-full"
                  >
                    {busyProvider === card.provider ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
                    Connect {providerLabel(card.provider)}
                  </Button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {picker && pickerConnector && (
        <div className="rounded-xl border bg-card p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-medium">Select folders to keep in sync</h3>
              <p className="text-sm text-muted-foreground">Updates in this folder replace the previous version automatically.</p>
            </div>
            <Button variant="ghost" size="sm" onClick={() => setPicker(null)}>
              Close
            </Button>
          </div>
          <FolderPicker
            provider={picker}
            connectorId={pickerConnector.id}
            onBound={() => void load()}
          />
        </div>
      )}

      <KnowledgeInventory teamId={teamId} />

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-medium">Synced folders</h3>
          {bindings.length > 0 && (
            <Button size="sm" variant="outline" onClick={() => void syncNow()}>
              Sync all
            </Button>
          )}
        </div>
        {bindings.length === 0 ? (
          <p className="text-sm text-muted-foreground">No folders connected yet.</p>
        ) : (
          <ul className="divide-y rounded-xl border">
            {bindings.map((binding) => (
              <li key={binding.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium truncate">{binding.path_label}</p>
                  <p className="text-xs text-muted-foreground">
                    {providerLabel(binding.provider)} · {binding.enabled ? "Automatic" : "Paused"}
                    {binding.last_synced_at ? ` · ${new Date(binding.last_synced_at).toLocaleString()}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Badge variant="outline">{binding.visibility_scope}</Badge>
                  <Button size="sm" variant="outline" onClick={() => void syncNow(binding.id)}>
                    Sync
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => void removeBinding(binding.id)}>
                    Remove
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="rounded-xl border bg-card p-5">
        <h3 className="font-medium mb-1">Watched URLs</h3>
        <p className="text-sm text-muted-foreground mb-4">
          Web pages that should stay in the knowledge base when they change.
        </p>
        <URLMonitorPanel teamId={teamId} />
      </div>
    </div>
  );
}
