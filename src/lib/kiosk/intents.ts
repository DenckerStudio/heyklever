export const KIOSK_INTENTS = [
  "password_reset",
  "mfa",
  "vpn",
  "wifi_guest",
  "software_request",
  "hardware",
  "phishing",
  "printer",
  "outlook",
  "other",
] as const;

export type KioskIntent = (typeof KIOSK_INTENTS)[number];

export type KioskUrgency = "low" | "normal" | "high";

export interface ClassifiedUtterance {
  intent: KioskIntent;
  urgency: KioskUrgency;
  searchQuery: string;
  shouldSearch: boolean;
}

const INTENT_PATTERNS: { intent: KioskIntent; pattern: RegExp }[] = [
  { intent: "phishing", pattern: /phish|svindel|mistenkelig\s+(e-?post|mail)|suspicious\s+(e-?mail|mail)/i },
  { intent: "mfa", pattern: /\bmfa\b|authenticator|tofakt|to-faktor|two[- ]factor|\b2fa\b/i },
  { intent: "password_reset", pattern: /passord|password|glemt|låst\s+ute|locked\s+out|reset/i },
  { intent: "vpn", pattern: /\bvpn\b|fortinet|globalprotect|anyconnect|forticlient/i },
  { intent: "wifi_guest", pattern: /wi-?fi|gjestenett|guest\s+(network|wifi)|trådløs|wireless/i },
  { intent: "printer", pattern: /skriver|printer|\bprint\b|utskrift/i },
  { intent: "outlook", pattern: /outlook|e-?post|email|kalender|calendar|postkasse/i },
  { intent: "software_request", pattern: /installer|programvare|software|lisens|license|applikasjon/i },
  { intent: "hardware", pattern: /skjerm|laptop|\bpc\b|tastatur|keyboard|\bmouse\b|\bmus\b|headset|dokking|dock/i },
];

export function isKioskIntent(value: string): value is KioskIntent {
  return (KIOSK_INTENTS as readonly string[]).includes(value);
}

export function intentLabel(intent: KioskIntent, language: string): string {
  const english = language === "en";
  switch (intent) {
    case "password_reset":
      return english ? "Password reset" : "Tilbakestill passord";
    case "mfa":
      return english ? "Multi-factor authentication" : "Tofaktor";
    case "vpn":
      return "VPN";
    case "wifi_guest":
      return english ? "Wi-Fi" : "Wi-Fi";
    case "software_request":
      return english ? "Software request" : "Programvare";
    case "hardware":
      return english ? "Hardware" : "Maskinvare";
    case "phishing":
      return english ? "Suspicious email" : "Mistenkelig e-post";
    case "printer":
      return english ? "Printer" : "Skriver";
    case "outlook":
      return "Outlook";
    case "other":
      return english ? "General IT help" : "Generell IT-hjelp";
    default: {
      const _exhaustive: never = intent;
      return _exhaustive;
    }
  }
}

export function classifyUtterance(transcript: string): ClassifiedUtterance {
  const searchQuery = transcript.replace(/\s+/g, " ").trim().slice(0, 240);
  const match = INTENT_PATTERNS.find((entry) => entry.pattern.test(searchQuery));
  const intent: KioskIntent = match?.intent ?? "other";
  const urgent = /haster|urgent|kritisk|critical|låst|locked|kan ikke jobbe|can't work/i.test(searchQuery);
  const urgency: KioskUrgency = intent === "phishing" || urgent ? "high" : "normal";
  const shouldSearch = intent === "other" ? searchQuery.length >= 12 : searchQuery.length >= 3;
  return { intent, urgency, searchQuery, shouldSearch };
}

export interface NumberedStep {
  title: string;
  detail: string;
}

export function parseNumberedSteps(answer: string): NumberedStep[] {
  const steps: NumberedStep[] = [];
  for (const line of answer.split(/\n+/)) {
    const match = line.match(/^\s*(?:step\s*)?(\d+)[.)]\s+(.+)$/i);
    if (!match) continue;
    steps.push({ title: `Step ${match[1]}`, detail: match[2].trim() });
  }
  return steps;
}
