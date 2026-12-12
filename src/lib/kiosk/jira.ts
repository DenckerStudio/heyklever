export interface JiraFieldMapping {
  locationField?: string;
  kioskField?: string;
  sessionField?: string;
  languageField?: string;
  deflectionField?: string;
  intentField?: string;
}

export interface JiraIssueDraft {
  summary: string;
  descriptionText: string;
  projectKey: string;
  issueType: string;
  fieldMapping: JiraFieldMapping;
  values: {
    locationId: string;
    clientCode: string;
    sessionId: string;
    language: string;
    deflectionAttempted: string;
    intent: string;
  };
}

interface AdfNode {
  type: string;
  text?: string;
  content?: AdfNode[];
}

export function textToAdf(text: string): { type: "doc"; version: 1; content: AdfNode[] } {
  const blocks = text
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean);
  const content = (blocks.length > 0 ? blocks : [text.trim() || "Kiosk escalation"]).map((block) => ({
    type: "paragraph",
    content: [{ type: "text", text: block.slice(0, 4000) }],
  }));
  return { type: "doc", version: 1, content };
}

export function buildJiraIssueBody(draft: JiraIssueDraft): { fields: Record<string, unknown> } {
  const fields: Record<string, unknown> = {
    project: { key: draft.projectKey },
    summary: draft.summary.replace(/\s+/g, " ").trim().slice(0, 255),
    issuetype: { name: draft.issueType },
    description: textToAdf(draft.descriptionText),
  };

  const pairs: Array<[keyof JiraFieldMapping, string]> = [
    ["locationField", draft.values.locationId],
    ["kioskField", draft.values.clientCode],
    ["sessionField", draft.values.sessionId],
    ["languageField", draft.values.language],
    ["deflectionField", draft.values.deflectionAttempted],
    ["intentField", draft.values.intent],
  ];

  for (const [key, value] of pairs) {
    const fieldId = draft.fieldMapping[key]?.trim();
    if (!fieldId || !value) continue;
    fields[fieldId] = value;
  }

  return { fields };
}

export function buildEscalationDescription(input: {
  locationId: string;
  building: string;
  clientCode: string;
  sessionId: string;
  language: string;
  intent: string;
  deflectionAttempted: boolean;
  transcript: string;
  answer: string;
  attemptedSteps: Array<{ title?: string; result?: string }>;
  requesterEmail: string;
}): string {
  const steps =
    input.attemptedSteps.length === 0
      ? "None recorded."
      : input.attemptedSteps
          .map((step) => `${step.title ?? "Step"}: ${step.result ?? "attempted"}`)
          .join("\n");

  return [
    "Walk-up kiosk escalation",
    `Location: ${input.locationId || "unknown"}`,
    `Building: ${input.building || "unknown"}`,
    `Kiosk: ${input.clientCode}`,
    `Session: ${input.sessionId}`,
    `Language: ${input.language}`,
    `Intent: ${input.intent || "other"}`,
    `Deflection attempted: ${input.deflectionAttempted ? "yes" : "no"}`,
    `Requester: ${input.requesterEmail || "anonymous"}`,
    "",
    "Problem",
    input.transcript || "No transcript.",
    "",
    "Assistant answer",
    input.answer || "No answer.",
    "",
    "Attempted steps",
    steps,
  ].join("\n");
}

export function jiraBrowseUrl(siteUrl: string, issueKey: string): string {
  const base = siteUrl.replace(/\/$/, "");
  return `${base}/browse/${issueKey}`;
}
