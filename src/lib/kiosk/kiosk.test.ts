import assert from "node:assert/strict";
import test from "node:test";
import { classifyUtterance, parseNumberedSteps } from "./intents";
import { buildEscalationDescription, buildJiraIssueBody } from "./jira";
import { isDeflected, median, summarizeKioskSessions } from "./metrics";
import { PILOT_RUNBOOKS } from "./pilot";

test("searches general questions once they are long enough to be useful", () => {
  const short = classifyUtterance("help me");
  assert.equal(short.intent, "other");
  assert.equal(short.shouldSearch, true);

  const tiny = classifyUtterance("hi");
  assert.equal(tiny.shouldSearch, false);
});

test("classifies Norwegian password and phishing utterances", () => {
  const password = classifyUtterance("Jeg har glemt passordet og er låst ute");
  assert.equal(password.intent, "password_reset");
  assert.equal(password.urgency, "high");
  assert.equal(password.shouldSearch, true);

  const phishing = classifyUtterance("Jeg fikk en mistenkelig e-post med en lenke");
  assert.equal(phishing.intent, "phishing");
  assert.equal(phishing.urgency, "high");
});

test("parses numbered answer lines into large steps", () => {
  const steps = parseNumberedSteps("1. Forget the network\n2. Reconnect\nDone.");
  assert.equal(steps.length, 2);
  assert.equal(steps[0]?.detail, "Forget the network");
});

test("pilot pack covers nine procedures in two languages", () => {
  const norwegian = PILOT_RUNBOOKS.filter((runbook) => runbook.language === "no");
  const english = PILOT_RUNBOOKS.filter((runbook) => runbook.language === "en");
  assert.equal(norwegian.length, 9);
  assert.equal(english.length, 9);
  assert.equal(norwegian.filter((runbook) => runbook.requiresIdentity).length, 2);
  assert.ok(norwegian.every((runbook) => runbook.steps.length >= 3));
});

test("jira body keeps metadata in the description and optional custom fields", () => {
  const descriptionText = buildEscalationDescription({
    locationId: "oslo-hq-floor1",
    building: "Oslo HQ",
    clientCode: "DESK1",
    sessionId: "session-1",
    language: "no",
    intent: "vpn",
    deflectionAttempted: true,
    transcript: "VPN kobler ikke til",
    answer: "Start klienten på nytt",
    attemptedSteps: [{ title: "Quit the client", result: "retry" }],
    requesterEmail: "ada@example.com",
  });
  assert.match(descriptionText, /oslo-hq-floor1/);
  assert.match(descriptionText, /Deflection attempted: yes/);

  const body = buildJiraIssueBody({
    summary: "VPN: VPN kobler ikke til",
    descriptionText,
    projectKey: "IT",
    issueType: "Service request",
    fieldMapping: { locationField: "customfield_10050", kioskField: "" },
    values: {
      locationId: "oslo-hq-floor1",
      clientCode: "DESK1",
      sessionId: "session-1",
      language: "no",
      deflectionAttempted: "yes",
      intent: "vpn",
    },
  });
  assert.equal((body.fields.project as { key: string }).key, "IT");
  assert.equal(body.fields.customfield_10050, "oslo-hq-floor1");
  assert.equal(body.fields.customfield_kiosk, undefined);
});

test("deflection ignores escalated visits and reports location and intent", () => {
  const summary = summarizeKioskSessions([
    {
      status: "resolved",
      feedback: "resolved",
      intent: "vpn",
      location_id: "oslo-hq-floor1",
      ticket_id: null,
      started_at: "2026-01-01T10:00:00.000Z",
      ended_at: "2026-01-01T10:04:00.000Z",
    },
    {
      status: "escalated",
      feedback: "escalated",
      intent: "vpn",
      location_id: "oslo-hq-floor1",
      ticket_id: "IT-1",
      started_at: "2026-01-01T11:00:00.000Z",
      ended_at: "2026-01-01T11:10:00.000Z",
    },
    {
      status: "active",
      feedback: null,
      intent: null,
      location_id: null,
      ticket_id: null,
      started_at: "2026-01-01T12:00:00.000Z",
      ended_at: null,
    },
  ]);
  assert.equal(summary.completed, 2);
  assert.equal(summary.deflected, 1);
  assert.equal(summary.deflectionRate, 50);
  assert.equal(summary.byLocation[0]?.locationId, "oslo-hq-floor1");
  assert.equal(isDeflected(summary.byIntent[0] ? {
    status: "resolved",
    feedback: "resolved",
    intent: "vpn",
    location_id: "oslo-hq-floor1",
    ticket_id: null,
    started_at: "2026-01-01T10:00:00.000Z",
    ended_at: "2026-01-01T10:04:00.000Z",
  } : {
    status: "active",
    feedback: null,
    intent: null,
    location_id: null,
    ticket_id: null,
    started_at: "2026-01-01T10:00:00.000Z",
    ended_at: null,
  }), true);
  assert.equal(median([10, 30, 20]), 20);
  assert.equal(summary.medianResolvedSeconds, 240);
});
