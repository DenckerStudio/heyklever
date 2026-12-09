# Kunnskapsartikkel for kiosk

Kiosk svarer bare fra artikler på denne formen. Rå PDF-er, lærebøker og skjermdumper blir liggende internt til et teammedlem godkjenner en normalisert artikkel.

Én artikkel er ett spørsmål eller én oppgave. Hold stegene korte. Aliaser er måten Whisper-utskrifter («koble gjest til wifi») treffer filen.

```markdown
---
title: Wi-Fi for gjester
intent: how_to
audience: kiosk
systems: [wifi, clearpass]
aliases:
  - gjestenett
  - Viken-Gjest
  - koble gjest til wifi
language: no
visibility: public
---

# Wi-Fi for gjester

## Gjelder
Gjestenett på Viken-Gjest via Clearpass. Ikke ansatt-Wi-Fi og ikke Mac-innstillinger.

## Svar
1. Be gjesten velge nettverket Viken-Gjest.
2. Åpne påloggingssiden og registrer enheten i Clearpass.
3. Bekreft at enheten har nett før du avslutter.

## Ikke dette
- Mac Wi-Fi-innstillinger
- Fylkesbruker-passord
- VLAN og MAC fra datakommunikasjon-læreboka

## Kilder
KBI 000980
```

`intent` er `how_to` for kiosk-svar og `reference` for bakgrunnsstoff som ikke skal brukes som svar. Godkjente artikler lagres under `teams/{teamId}/knowledge/{slug}.md`.
