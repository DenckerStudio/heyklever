"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PILOT_JIRA_FIELD_MAPPING } from "@/lib/kiosk/pilot";
import type { JiraFieldMapping } from "@/lib/kiosk/jira";
import { Loader2 } from "lucide-react";

interface WalkUpKioskSettingsProps {
  teamId: string;
  canAdmin: boolean;
}

const FIELD_LABELS: Array<[keyof JiraFieldMapping, string]> = [
  ["locationField", "Location custom field"],
  ["kioskField", "Kiosk custom field"],
  ["sessionField", "Session custom field"],
  ["languageField", "Language custom field"],
  ["deflectionField", "Deflection custom field"],
  ["intentField", "Intent custom field"],
];

export function WalkUpKioskSettings({ teamId, canAdmin }: WalkUpKioskSettingsProps) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [siteUrl, setSiteUrl] = useState("");
  const [email, setEmail] = useState("");
  const [apiToken, setApiToken] = useState("");
  const [tokenHint, setTokenHint] = useState("");
  const [projectKey, setProjectKey] = useState("IT");
  const [issueType, setIssueType] = useState("Service request");
  const [fieldMapping, setFieldMapping] = useState<JiraFieldMapping>(PILOT_JIRA_FIELD_MAPPING);
  const [entraEnabled, setEntraEnabled] = useState(false);
  const [tenantId, setTenantId] = useState("");
  const [clientId, setClientId] = useState("");
  const [clientSecret, setClientSecret] = useState("");
  const [secretHint, setSecretHint] = useState("");
  const [runbookCount, setRunbookCount] = useState(0);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      try {
        const [jiraRes, entraRes, runbookRes] = await Promise.all([
          fetch(`/api/integrations/jira-sm?teamId=${teamId}`),
          fetch(`/api/integrations/entra-kiosk?teamId=${teamId}`),
          fetch(`/api/kiosk/runbooks?teamId=${teamId}`),
        ]);
        const jira = await jiraRes.json();
        const entra = await entraRes.json();
        const runbooks = await runbookRes.json();
        if (cancelled) return;
        if (jiraRes.ok && jira.connected) {
          setSiteUrl(jira.siteUrl ?? "");
          setEmail(jira.email ?? "");
          setProjectKey(jira.projectKey ?? "IT");
          setIssueType(jira.issueType ?? "Service request");
          setFieldMapping({ ...PILOT_JIRA_FIELD_MAPPING, ...(jira.fieldMapping ?? {}) });
          setTokenHint(jira.tokenHint ?? "");
        }
        if (entraRes.ok) {
          setEntraEnabled(Boolean(entra.enabled));
          setTenantId(entra.tenantId ?? "");
          setClientId(entra.clientId ?? "");
          setSecretHint(entra.secretHint ?? "");
        }
        if (runbookRes.ok) setRunbookCount((runbooks.runbooks ?? []).length);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [teamId]);

  async function saveJira() {
    setSaving("jira");
    setError(null);
    setMessage(null);
    const response = await fetch("/api/integrations/jira-sm", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ teamId, siteUrl, email, apiToken, projectKey, issueType, fieldMapping }),
    });
    const data = await response.json();
    setSaving(null);
    if (!response.ok) {
      setError(data.error ?? "Could not save Jira");
      return;
    }
    setTokenHint(data.tokenHint ?? "");
    setApiToken("");
    setMessage("Jira Service Management saved. Escalations from the kiosk open tickets in this project.");
  }

  async function saveEntra() {
    setSaving("entra");
    setError(null);
    setMessage(null);
    const response = await fetch("/api/integrations/entra-kiosk", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        teamId,
        enabled: entraEnabled,
        tenantId,
        clientId,
        clientSecret,
      }),
    });
    const data = await response.json();
    setSaving(null);
    if (!response.ok) {
      setError(data.error ?? "Could not save Entra");
      return;
    }
    setSecretHint(data.secretHint ?? "");
    setClientSecret("");
    setMessage("Work-account sign-in saved. Password and MFA runbooks wait for this sign-in.");
  }

  async function seedRunbooks() {
    setSaving("runbooks");
    setError(null);
    setMessage(null);
    const response = await fetch("/api/kiosk/runbooks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ teamId, action: "seed-pilot" }),
    });
    const data = await response.json();
    setSaving(null);
    if (!response.ok) {
      setError(data.error ?? "Could not install runbooks");
      return;
    }
    setRunbookCount(data.seeded ?? runbookCount);
    setMessage(`Installed ${data.seeded} pilot runbooks (Norwegian and English).`);
  }

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {error && <p className="text-sm text-destructive">{error}</p>}
      {message && <p className="text-sm text-emerald-600 dark:text-emerald-400">{message}</p>}

      <section className="rounded-2xl border border-border/30 bg-background/60 p-6 space-y-4">
        <div>
          <h3 className="text-lg font-semibold">Pilot runbooks</h3>
          <p className="text-sm text-muted-foreground">
            Nine floor procedures: password, MFA, VPN, Wi-Fi, software, hardware, phishing, printer, and Outlook.
            Published runbooks are what the kiosk walks through. {runbookCount} stored now.
          </p>
        </div>
        <Button onClick={() => void seedRunbooks()} disabled={!canAdmin || saving === "runbooks"}>
          {saving === "runbooks" ? <Loader2 className="h-4 w-4 animate-spin" /> : "Install pilot runbooks"}
        </Button>
      </section>

      <section className="rounded-2xl border border-border/30 bg-background/60 p-6 space-y-4">
        <div>
          <h3 className="text-lg font-semibold">Jira Service Management</h3>
          <p className="text-sm text-muted-foreground">
            Unresolved kiosk visits create a request in this project. Leave custom field ids empty to keep location,
            kiosk, session, language, deflection, and intent in the description. Use text field ids such as customfield_10050.
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Site URL" value={siteUrl} onChange={setSiteUrl} placeholder="https://company.atlassian.net" disabled={!canAdmin} />
          <Field label="Email" value={email} onChange={setEmail} placeholder="it-bot@company.com" disabled={!canAdmin} />
          <Field label="API token" value={apiToken} onChange={setApiToken} placeholder={tokenHint || "API token"} disabled={!canAdmin} type="password" />
          <Field label="Project key" value={projectKey} onChange={setProjectKey} placeholder="IT" disabled={!canAdmin} />
          <Field label="Issue type" value={issueType} onChange={setIssueType} placeholder="Service request" disabled={!canAdmin} />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {FIELD_LABELS.map(([key, label]) => (
            <Field
              key={key}
              label={label}
              value={fieldMapping[key] ?? ""}
              placeholder="customfield_"
              disabled={!canAdmin}
              onChange={(value) => setFieldMapping((current) => ({ ...current, [key]: value }))}
            />
          ))}
        </div>
        <Button onClick={() => void saveJira()} disabled={!canAdmin || saving === "jira"}>
          {saving === "jira" ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save Jira"}
        </Button>
      </section>

      <section className="rounded-2xl border border-border/30 bg-background/60 p-6 space-y-4">
        <div>
          <h3 className="text-lg font-semibold">Work account sign-in</h3>
          <p className="text-sm text-muted-foreground">
            Entra ID device code. The visitor approves on their phone. Password reset and MFA runbooks stay locked until this succeeds.
            Register the redirect is not required; enable public client device code on the app registration.
          </p>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={entraEnabled}
            disabled={!canAdmin}
            onChange={(event) => setEntraEnabled(event.target.checked)}
          />
          Enable sign-in on kiosks
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Tenant ID" value={tenantId} onChange={setTenantId} placeholder="tenant guid" disabled={!canAdmin} />
          <Field label="Application ID" value={clientId} onChange={setClientId} placeholder="client id" disabled={!canAdmin} />
          <Field label="Client secret" value={clientSecret} onChange={setClientSecret} placeholder={secretHint || "Only for confidential apps"} disabled={!canAdmin} type="password" />
        </div>
        <Button onClick={() => void saveEntra()} disabled={!canAdmin || saving === "entra"}>
          {saving === "entra" ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save sign-in"}
        </Button>
      </section>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  disabled,
  type = "text",
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  type?: string;
}) {
  return (
    <label className="space-y-1 text-sm">
      <span className="font-medium">{label}</span>
      <Input value={value} type={type} placeholder={placeholder} disabled={disabled} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}
