# Walk-up endpoint assist

This note is the architecture for seeing a visitor's computer and running a small set of fixes from the HeyKlever kiosk. It is not implemented. The kiosk already deflects tier-1 issues with voice, runbooks, and a Jira Service Management ticket. Endpoint assist is the later step for cases the runbook cannot finish.

## Why a cable is not the first design

A USB cable that mounts the visitor's disk gives the kiosk broad access to a managed laptop. Corporate devices block that with USB policy, disk encryption, and endpoint protection. A cable also makes the kiosk a place where malware can move between machines. The design below keeps the visitor in control and limits the kiosk to an allowlist.

## Pieces

```text
Kiosk browser
  |  session id, intent, consent
  v
HeyKlever API
  |  signed help-session
  +--> Jira Service Management (already)
  |
  +--> Klever Bridge (optional desk box)
  |      read-only log bundle the visitor exports
  |
  +--> Endpoint agent (Intune)
         allowlisted tasks, results back to the session
```

### 1. Help session

A kiosk visit already has `kiosk_sessions.id`. A future help session row points at that id and stores:

- requester Entra object id, captured by the device-code sign-in
- consent timestamp and which task ids were offered
- status: offered, accepted, running, finished, declined
- result summary safe to paste into the Jira ticket

The kiosk never receives a shell. It receives task names and a short result.

### 2. Endpoint agent

Deploy with Intune to company laptops. The agent polls HeyKlever with the device's Entra identity. It runs only tasks that are:

- signed by the team
- present in a catalog checked into the repo or the team's runbook record
- matched to the kiosk session the signed-in user accepted

Examples of allowlisted tasks: VPN client restart, print spooler restart, disk free-space report, certificate expiry, a sanitized export of the last application error. No arbitrary PowerShell from the model. Each task has a timeout, a maximum output size, and a redaction step before the text is stored on the session.

The agent reports success or failure. The kiosk runbook stepper can show that result as the next step. If the task fails, the existing escalate path opens the Jira ticket with the task output attached.

### 3. Klever Bridge

A small computer at the desk (NUC or similar) for the case where the laptop has no agent yet. The visitor plugs in a cable only to charge and, if they agree, to copy a log bundle they already exported. The bridge reads that bundle and posts it to the help session. It does not mount the whole disk and it does not execute files from the laptop.

Screen share, if added later, is a separate consent: a capture device shows the visitor's display to the kiosk so the runbook can say "the window on the left". The visitor still clicks. Remote control stays with an existing tool (Quick Assist or the customer's remote-support product), launched only after the same consent, and recorded as a session event.

### 4. What stays out

- No general remote shell from the language model
- No silent collection of event logs
- No USB mass-storage trust between visitor laptops
- No second ITSM. Jira Service Management remains the ticket system; the help session only adds evidence to the ticket the kiosk already creates
