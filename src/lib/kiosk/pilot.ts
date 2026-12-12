import type { KioskIntent } from "./intents";

export const PILOT_DESK = {
  locationId: "oslo-hq-floor1",
  building: "Oslo HQ",
  supportTier: "tier-1",
  escalationQueue: "it-walkup",
  language: "no" as const,
  interfaceMode: "whisper_kiosk" as const,
  privacyTimeoutSec: 90,
};

export const PILOT_JIRA_FIELD_MAPPING = {
  locationField: "",
  kioskField: "",
  sessionField: "",
  languageField: "",
  deflectionField: "",
  intentField: "",
};

export interface PilotRunbookStep {
  id: string;
  title: string;
  detail: string;
  verifyQuestion: string;
}

export interface PilotRunbook {
  slug: string;
  intent: KioskIntent;
  title: string;
  language: "no" | "en";
  prerequisites: string[];
  steps: PilotRunbookStep[];
  escalateIf: string;
  requiresIdentity: boolean;
}

function steps(
  items: Array<[string, string, string]>,
): PilotRunbookStep[] {
  return items.map(([title, detail, verifyQuestion], index) => ({
    id: `s${index + 1}`,
    title,
    detail,
    verifyQuestion,
  }));
}

const NORWEGIAN: PilotRunbook[] = [
  {
    slug: "password-reset",
    intent: "password_reset",
    title: "Tilbakestill passord",
    language: "no",
    requiresIdentity: true,
    prerequisites: ["Jobbkonto er bekreftet på kiosken", "Mobil med autentisering er tilgjengelig"],
    escalateIf: "Kontoen er låst av administrator, eller brukeren ikke kjenner igjen enheten.",
    steps: steps([
      ["Bekreft identitet", "Sjekk at navnet på skjermen er den som står foran kiosken.", "Er dette riktig person?"],
      ["Åpne selvbetjent tilbakestilling", "På mobilen, åpne https://aka.ms/sspr og velg jobbkontoen.", "Kom du til tilbakestillingssiden?"],
      ["Velg ny metode", "Bruk authenticator eller SMS som allerede er registrert. Ikke oppgi koder høyt.", "Fikk du en ny kode?"],
      ["Logg inn på nytt", "Lås PC-en og logg inn med det nye passordet.", "Kom du inn?"],
    ]),
  },
  {
    slug: "mfa",
    intent: "mfa",
    title: "Tofaktor virker ikke",
    language: "no",
    requiresIdentity: true,
    prerequisites: ["Jobbkonto er bekreftet"],
    escalateIf: "Authenticator-appen er slettet og ingen annen metode er registrert.",
    steps: steps([
      ["Sjekk klokke", "På telefonen: Innstillinger → Dato og tid → automatisk tid på.", "Er klokken riktig?"],
      ["Godkjenn varsel", "Åpne Authenticator og godta varselet, eller les av 6-sifret kode.", "Kom du videre?"],
      ["Prøv annen metode", "På innloggingsskjermen velg «Jeg kan ikke bruke Microsoft Authenticator».", "Finnes en annen metode?"],
    ]),
  },
  {
    slug: "vpn",
    intent: "vpn",
    title: "VPN kobler ikke til",
    language: "no",
    requiresIdentity: false,
    prerequisites: ["PC er på jobbnett eller kjent gjestenett"],
    escalateIf: "Feilen sier sertifikat eller konto deaktivert.",
    steps: steps([
      ["Avslutt klienten", "Høyreklikk VPN-ikonet og velg Avslutt. Åpne klienten på nytt.", "Startet klienten?"],
      ["Koble til kontorprofilen", "Velg profilen «Office» eller «Oslo» og koble til med jobbkonto.", "Ble status Connected?"],
      ["Test et internt nettsted", "Åpne intranettet. Hvis det laster, er tunnelen oppe.", "Laster intranettet?"],
    ]),
  },
  {
    slug: "wifi-guest",
    intent: "wifi_guest",
    title: "Koble til Wi-Fi",
    language: "no",
    requiresIdentity: false,
    prerequisites: [],
    escalateIf: "Jobbnettet krever sertifikat som ikke er installert.",
    steps: steps([
      ["Glem nettverket", "Wi-Fi-innstillinger → nettverksnavnet → Glem.", "Er nettverket glemt?"],
      ["Koble til på nytt", "Velg jobbnettet og logg inn med jobbkonto. Gjestenett brukes bare for private telefoner.", "Fikk du IP-adresse?"],
      ["Test", "Åpne https://www.microsoft.com. Hvis siden laster, er du på nett.", "Laster siden?"],
    ]),
  },
  {
    slug: "software-request",
    intent: "software_request",
    title: "Be om programvare",
    language: "no",
    requiresIdentity: false,
    prerequisites: ["Navn på programmet"],
    escalateIf: "Programmet ikke finnes i firmaportalen.",
    steps: steps([
      ["Åpne firmaportalen", "Start-menyen → Company Portal eller tilsvarende.", "Ser du portalen?"],
      ["Søk og installer", "Søk etter programmet og velg Installer. La PC-en stå på.", "Startet installasjonen?"],
      ["Start programmet", "Når status er Installed, åpne programmet fra Start-menyen.", "Åpnet programmet?"],
    ]),
  },
  {
    slug: "hardware",
    intent: "hardware",
    title: "PC, skjerm eller tilbehør",
    language: "no",
    requiresIdentity: false,
    prerequisites: [],
    escalateIf: "Enheten er fysisk skadet, eller ingen ledig lånemaskin finnes.",
    steps: steps([
      ["Strøm og kabel", "Sjekk at strømadapter og skjermkabel sitter i. Prøv en annen port.", "Fikk du bilde eller lys?"],
      ["Omstart", "Start maskinen på nytt. Vent til innlogging.", "Kom du til innlogging?"],
      ["Beskriv feilen", "Hvis den fortsatt feiler, eskaler med modell og hva som skjedde.", "Skal IT ta saken?"],
    ]),
  },
  {
    slug: "phishing",
    intent: "phishing",
    title: "Mistenkelig e-post",
    language: "no",
    requiresIdentity: false,
    prerequisites: ["Ikke klikk lenker og ikke oppgi passord"],
    escalateIf: "Brukeren allerede klikket en lenke eller oppga passord.",
    steps: steps([
      ["Ikke klikk", "Lukk e-posten. Ikke last ned vedlegg.", "Er e-posten lukket uten klikk?"],
      ["Rapporter", "I Outlook: Rapporter → Phishing, eller videresend til sikkerhet som avtalt.", "Ble den rapportert?"],
      ["Bytt passord hvis du klikket", "Hvis du skrev inn passord, gå til passord-løpet og eskaler med en gang.", "Oppga du passord?"],
    ]),
  },
  {
    slug: "printer",
    intent: "printer",
    title: "Skriveren skriver ikke",
    language: "no",
    requiresIdentity: false,
    prerequisites: [],
    escalateIf: "Køen viser offline etter omstart, eller papirstopp du ikke får ut.",
    steps: steps([
      ["Sjekk skriveren", "Se etter papir, feil-lampe og at den er på riktig etasje.", "Er skriveren klar?"],
      ["Tøm køen", "Innstillinger → Skrivere → åpne kø → avbryt gamle jobber.", "Er køen tom?"],
      ["Skriv ut testsiden", "Skriv ut én side på nytt. Hent den før du sender flere.", "Kom siden ut?"],
    ]),
  },
  {
    slug: "outlook",
    intent: "outlook",
    title: "Outlook åpner ikke eller synker ikke",
    language: "no",
    requiresIdentity: false,
    prerequisites: [],
    escalateIf: "Feilen sier postkasse full eller konto deaktivert.",
    steps: steps([
      ["Lukk Outlook helt", "Høyreklikk Outlook i oppgavelinjen → Lukk vindu. Åpne på nytt.", "Åpnet Outlook?"],
      ["Send og motta", "Velg Send/Receive → Send/Receive All Folders. Vent ett minutt.", "Kom ny e-post inn?"],
      ["Webmail som reserve", "Åpne https://outlook.office.com og logg inn. Bruk den til saken er løst.", "Kom du inn i webmail?"],
    ]),
  },
];

const ENGLISH: PilotRunbook[] = [
  {
    slug: "password-reset",
    intent: "password_reset",
    title: "Reset a password",
    language: "en",
    requiresIdentity: true,
    prerequisites: ["Work account confirmed on the kiosk", "Phone with the registered authenticator is available"],
    escalateIf: "An administrator locked the account, or the person does not recognize the device.",
    steps: steps([
      ["Confirm identity", "Check that the name on screen is the person standing at the kiosk.", "Is this the right person?"],
      ["Open self-service reset", "On the phone, open https://aka.ms/sspr and choose the work account.", "Did the reset page open?"],
      ["Use a registered method", "Approve authenticator or SMS. Do not read codes out loud.", "Did you receive a new code?"],
      ["Sign in again", "Lock the PC and sign in with the new password.", "Did you get in?"],
    ]),
  },
  {
    slug: "mfa",
    intent: "mfa",
    title: "MFA is not working",
    language: "en",
    requiresIdentity: true,
    prerequisites: ["Work account confirmed"],
    escalateIf: "The authenticator app was removed and no other method is registered.",
    steps: steps([
      ["Check the phone clock", "Settings, Date and time, turn automatic time on.", "Is the clock correct?"],
      ["Approve the prompt", "Open Authenticator and approve the prompt, or read the 6-digit code.", "Did sign-in continue?"],
      ["Try another method", "On the sign-in screen choose I can't use my Microsoft Authenticator.", "Is another method listed?"],
    ]),
  },
  {
    slug: "vpn",
    intent: "vpn",
    title: "VPN will not connect",
    language: "en",
    requiresIdentity: false,
    prerequisites: ["The PC is on the office network or a known guest network"],
    escalateIf: "The error mentions a certificate or a disabled account.",
    steps: steps([
      ["Quit the client", "Right-click the VPN icon, choose Quit, then open it again.", "Did the client start?"],
      ["Connect the office profile", "Choose the Office or Oslo profile and connect with the work account.", "Does the status say Connected?"],
      ["Open the intranet", "If the intranet loads, the tunnel is up.", "Does the intranet load?"],
    ]),
  },
  {
    slug: "wifi-guest",
    intent: "wifi_guest",
    title: "Connect to Wi-Fi",
    language: "en",
    requiresIdentity: false,
    prerequisites: [],
    escalateIf: "The work network requires a certificate that is not installed.",
    steps: steps([
      ["Forget the network", "Wi-Fi settings, the network name, Forget.", "Is the network forgotten?"],
      ["Reconnect", "Choose the work network and sign in with the work account. Guest Wi-Fi is for personal phones.", "Did the PC get an address?"],
      ["Test", "Open https://www.microsoft.com. If it loads, you are online.", "Does the page load?"],
    ]),
  },
  {
    slug: "software-request",
    intent: "software_request",
    title: "Request software",
    language: "en",
    requiresIdentity: false,
    prerequisites: ["The application name"],
    escalateIf: "The app is not in the company portal.",
    steps: steps([
      ["Open the company portal", "Start menu, Company Portal.", "Do you see the portal?"],
      ["Search and install", "Search for the app and choose Install. Leave the PC on.", "Did installation start?"],
      ["Launch the app", "When status is Installed, open it from the Start menu.", "Did the app open?"],
    ]),
  },
  {
    slug: "hardware",
    intent: "hardware",
    title: "PC, display, or accessory",
    language: "en",
    requiresIdentity: false,
    prerequisites: [],
    escalateIf: "The device is physically damaged, or no loaner is available.",
    steps: steps([
      ["Check power and cable", "Reseat the power adapter and display cable. Try another port.", "Did you get a picture or a light?"],
      ["Restart", "Restart the machine and wait for the sign-in screen.", "Did you reach sign-in?"],
      ["Describe the fault", "If it still fails, escalate with the model and what happened.", "Should IT take the case?"],
    ]),
  },
  {
    slug: "phishing",
    intent: "phishing",
    title: "Suspicious email",
    language: "en",
    requiresIdentity: false,
    prerequisites: ["Do not click links and do not enter a password"],
    escalateIf: "The person already clicked a link or entered a password.",
    steps: steps([
      ["Do not click", "Close the message. Do not download attachments.", "Is the message closed without a click?"],
      ["Report it", "In Outlook choose Report, Phishing, or forward it to security as agreed.", "Was it reported?"],
      ["Reset if you entered a password", "If a password was typed, start the password runbook and escalate now.", "Was a password entered?"],
    ]),
  },
  {
    slug: "printer",
    intent: "printer",
    title: "Printer will not print",
    language: "en",
    requiresIdentity: false,
    prerequisites: [],
    escalateIf: "The queue stays offline after a restart, or paper is jammed and cannot be cleared.",
    steps: steps([
      ["Check the printer", "Look for paper, an error light, and that it is the printer on this floor.", "Is the printer ready?"],
      ["Clear the queue", "Settings, Printers, open the queue, cancel old jobs.", "Is the queue empty?"],
      ["Print one test page", "Print a single page again and collect it before sending more.", "Did the page come out?"],
    ]),
  },
  {
    slug: "outlook",
    intent: "outlook",
    title: "Outlook will not open or sync",
    language: "en",
    requiresIdentity: false,
    prerequisites: [],
    escalateIf: "The error says the mailbox is full or the account is disabled.",
    steps: steps([
      ["Quit Outlook fully", "Right-click Outlook on the taskbar, Close window, then open it again.", "Did Outlook open?"],
      ["Send and receive", "Choose Send/Receive, Send/Receive All Folders. Wait one minute.", "Did new mail arrive?"],
      ["Use webmail as backup", "Open https://outlook.office.com and sign in until the desktop app is fixed.", "Did webmail open?"],
    ]),
  },
];

export const PILOT_RUNBOOKS: PilotRunbook[] = [...NORWEGIAN, ...ENGLISH];

export function pilotRunbooksForLanguage(language: string): PilotRunbook[] {
  return PILOT_RUNBOOKS.filter((runbook) => runbook.language === (language === "en" ? "en" : "no"));
}
