export function kioskCopy(language: string) {
  const en = language === "en";
  return {
    tap: en ? "Tap to talk" : "Trykk for å snakke",
    hint: en ? "Speech stays on this screen and is cleared after you leave." : "Talen blir på skjermen og slettes når du går.",
    listening: en ? "Listening…" : "Lytter…",
    understanding: en ? "Understanding the request…" : "Forstår forespørselen…",
    stop: en ? "Stop" : "Stopp",
    processing: en ? "Working on it…" : "Behandler forespørselen…",
    noSecureGuide: en
      ? "No confident step-by-step guide from your documents. Rephrase or send to IT."
      : "Fant ingen sikker steg-for-steg-guide i dokumentene. Omformuler eller send til IT.",
    reset: en ? "Clear screen" : "Nullstill",
    resolved: en ? "This fixed it" : "Dette løste det",
    unresolved: en ? "Not yet" : "Ikke ennå",
    escalate: en ? "Send to IT" : "Send til IT",
    ticket: en ? "IT ticket" : "IT-sak",
    signIn: en ? "Sign in with work account" : "Logg inn med jobbkonto",
    signInHint: en
      ? "On your phone, open the link and enter this code. The kiosk never sees your password."
      : "På telefonen åpner du lenken og skriver denne koden. Kiosken ser aldri passordet ditt.",
    signedIn: en ? "Signed in" : "Innlogget",
    step: en ? "Step" : "Steg",
    worked: en ? "That worked" : "Det virket",
    retry: en ? "Try again" : "Prøv igjen",
    identityRequired: en
      ? "This procedure needs a confirmed work account before the steps start."
      : "Denne prosedyren krever bekreftet jobbkonto før stegene starter.",
    prerequisites: en ? "Before you start" : "Før du starter",
    speak: en ? "Speak" : "Les opp",
    mute: en ? "Mute" : "Demp",
    location: en ? "Desk" : "Skranke",
  };
}
