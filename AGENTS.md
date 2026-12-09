# AGENTS.md

## Cursor Cloud specific instructions

### Project overview

HeyKlever ("Klever AI") is a multi-tenant SaaS platform built with **Next.js 15** (App Router), **React 19**, **TypeScript**, **Tailwind CSS 4**, and **Supabase** (PostgreSQL + Auth + Storage). It uses npm as its package manager (`package-lock.json`).

### Standard dev commands

All defined in `package.json`:

- **Dev server:** `npm run dev` (port 3000)
- **Lint:** `npm run lint` (ESLint — warnings only, no errors expected)
- **Build:** `npm run build`
- **Start (prod):** `npm start`

### Environment variables

A `.env.local` file is required at the project root. At minimum, the following must be set for the app to compile and start:

```
NEXT_PUBLIC_SUPABASE_URL
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
SUPABASE_SECRET_KEY
NEXT_PUBLIC_SITE_URL
STRIPE_SECRET_KEY
STRIPE_WEBHOOK_SECRET
SUPABASE_STORAGE_BUCKET

# Whisper kiosk (Client URL with interfaceMode whisper_kiosk)
# Public WSS endpoint. A Cloudflare Worker on whisper.heyklever.app injects the WhisperLive API key.
# Override only for a local WhisperLive server.
NEXT_PUBLIC_WHISPER_WS_URL=wss://whisper.heyklever.app

# Optional overrides for Qdrant
USE_QDRANT=true
QDRANT_URL=http://localhost:6333
QDRANT_API_KEY=your_qdrant_api_key
QDRANT_COLLECTION_NAME=documents
```

Placeholder values allow the app to build and serve the public landing page, sign-in, and sign-up pages. Authenticated features (dashboard, billing, AI chat) require real Supabase and Stripe credentials.

### Key caveats

- **Supabase is required for auth-gated pages.** The middleware at `middleware.ts` calls Supabase Auth on every `/dashboard/*` request. Without a running Supabase instance, only public pages (landing, `/signin`, `/signup`, `/docs`) render.
- **No Docker/docker-compose setup exists** in this repo. Local Supabase requires installing the Supabase CLI and running `supabase start` (which itself needs Docker).
- **79 Supabase migrations** live in `supabase/migrations/`. These apply automatically with `supabase start` or `supabase db push`.
- **ESLint config** uses `next/core-web-vitals` and `next/typescript` with many rules set to `"warn"`. The lint step passes cleanly (exit 0) with warnings only.
- **Supabase Edge Functions** in `supabase/functions/` use Deno runtime and are excluded from the TypeScript/webpack compilation via `tsconfig.json` exclude and `next.config.ts` externals.
- **Team file storage** uses a single Supabase Storage bucket (`SUPABASE_STORAGE_BUCKET`) with per-team prefixes `teams/{teamId}/`. New teams get `supabase_storage` in `team_folders` on create. Legacy teams with `provider: minio` can call `POST /api/teams/migrate-to-supabase` to register Supabase folders (no MinIO file copy; forward-only).
- **n8n webhooks** power most AI features (chat, RAG, ingest, kiosk). Canonical host is `https://n8n.heyklever.app`. Next.js rewrites legacy `n8n.dencker.no` URLs in `src/lib/n8n-urls.ts`. Set these on **Vercel Production** (and Preview) then redeploy:

| Variable | Canonical value |
|----------|-----------------|
| `N8N_BASE_URL` | `https://n8n.heyklever.app` |
| `N8N_KIOSK_INTENT_WEBHOOK_URL` | `https://n8n.heyklever.app/webhook/kiosk-speech-intent` |
| `N8N_STORAGE_INGEST_WEBHOOK_URL` | `https://n8n.heyklever.app/webhook/storage-ingest` |
| `KLEVERAI_WEBHOOK_URL` | `https://n8n.heyklever.app/webhook/KleverRAG` |
| `N8N_KIOSK_EMBED_WEBHOOK_URL` | `https://n8n.heyklever.app/webhook/kiosk-embed` |
| `N8N_KIOSK_EXPAND_WEBHOOK_URL` | `https://n8n.heyklever.app/webhook/kiosk-query-expand` |
| `N8N_KIOSK_RERANK_WEBHOOK_URL` | `https://n8n.heyklever.app/webhook/kiosk-rerank` |
| `N8N_KIOSK_GROUNDED_ANSWER_WEBHOOK_URL` | `https://n8n.heyklever.app/webhook/kiosk-grounded-answer` |
| `N8N_KNOWLEDGE_NORMALIZE_WEBHOOK_URL` | `https://n8n.heyklever.app/webhook/knowledge-article-normalize` |
| `KNOWLEDGE_REVISION_SECRET` | Shared secret for n8n `POST /api/knowledge/revisions`. Falls back to `SUPABASE_SECRET_KEY`. |
| `OLLAMA_BASE_URL` | LAN/Coolify Ollama used for `embeddinggemma:latest` (768-dim). Public `https://ollama.heyklever.app` 404s from the internet; Vercel query embeddings go through `kiosk-embed` on n8n. |

- **Whisper kiosk** Client URLs stream float32 PCM to `wss://whisper.heyklever.app` (Cloudflare Worker in front of Coolify `whisper-live` on `whisper-ws.heyklever.app`). On the Klever Stack, **Ollama runs CPU-only** (`CUDA_VISIBLE_DEVICES=-1`) so Whisper can use the host without GPU contention. **`whisper-live` uses the CPU image** `hwdsl2/whisper-live-server` with `WHISPERLIVE_MODEL=medium` (CUDA `large-v3` / `large-v3-turbo` OOM on this host). Auth and model env come from Coolify service env (`WHISPERLIVE_API_KEY`, `WHISPERLIVE_MODEL`); do not bind-mount `/home/klever-stack/whisper-live.env` (it overrides compose). The kiosk resamples mic audio to 16 kHz in `public/audio-processor.js` before streaming float32 PCM (browsers often run AudioContext at 48 kHz). It sends language `no` or `en` only, opens the WebSocket when the user starts recording, and waits up to 90s for `SERVER_READY` on first model load. Partial transcripts call `POST /api/client/kiosk-intent` then `POST /api/client/live-search`. Live-search embeds with Ollama `embeddinggemma:latest` (local `OLLAMA_BASE_URL` or n8n `kiosk-embed`, 20s timeout) and runs Supabase `match_documents` with client visibility filters. Empty hits retry with n8n `kiosk-query-expand` keywords plus `kiosk-rerank`. A finished utterance goes through `/api/clientChat`, which answers public/kiosk questions from the same retrieve path (not KleverRAG). Retrieve uses cosine similarity (`1 - (embedding <=> query)`), drops hits under 0.55, ignores `doc_intent=reference` and `index_role=source_shadow`, reranks on the first pass, and asks `kiosk-grounded-answer` to refuse when the snippets do not answer. Raw uploads stay `internal` until a team member approves a canonical how-to in Knowledge → Review (`docs/knowledge-article-template.md`). Any team member can connect Google Drive or Microsoft; platform OAuth keys stay in env, and Azure client secrets are not collected in the UI. Team `/api/chat` still calls KleverRAG with a 25s timeout.
- **Notebook files** come from `/api/storage/list`. Supabase Storage folders have `id === null` and are returned as `type: "folder"`. The notebook must not treat an object with `metadata` as a file, and it must not hide the `public` / `private` folders in the bucket.
- **`.env.local` must be regenerated from secrets on each session.** The file is `.gitignore`d. Write it from the injected environment variables (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`). Also set `NEXT_PUBLIC_SITE_URL` to the local dev URL and `SUPABASE_STORAGE_BUCKET` to the bucket name configured in the Supabase project.
- **Supabase API keys.** Prefer the publishable key (`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `sb_publishable_...`) in the browser and the secret key (`SUPABASE_SECRET_KEY`, `sb_secret_...`) on the server. Until Vercel/env files are fully migrated, `src/lib/supabase/keys.ts` also accepts `NEXT_PUBLIC_SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY`. Edge Functions use `SUPABASE_SECRET_KEYS` JSON with a `default` entry. Send these keys on the `apikey` header. `@supabase/supabase-js` 2.120+ does that and does not put a publishable or secret key on `Authorization: Bearer`.
- **Creating test users:** Use the Supabase Auth admin API with the secret key on the `apikey` header: `POST ${NEXT_PUBLIC_SUPABASE_URL}/auth/v1/admin/users` with `"email_confirm": true` to bypass email verification.
- **Stale `next-server` processes:** When restarting the dev server, always kill all `next-server` processes first (`lsof -ti :3000 | xargs -r kill -9`). Next.js will silently pick an alternate port if 3000 is occupied.
- **`GOOGLE_SERVICE_ACCOUNT_KEY` is multiline JSON.** When writing `.env.local`, this value must be kept on a single line (newlines escaped as `\\n`) or the dotenv parser will truncate it. Use a script to handle this properly rather than a heredoc.
- **Full env var list for `.env.local`:** Beyond the minimum listed above, the following injected secrets should also be written: `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`, `SUPABASE_S3_ACCESS_KEY`, `SUPABASE_S3_SECRET_KEY`, `SUPABASE_S3_ENDPOINT`, `N8N_API_KEY`, `N8N_BASE_URL`, `N8N_WEBHOOK_URL`, `KLEVERAI_WEBHOOK_URL`, `N8N_STORAGE_INGEST_WEBHOOK_URL`, `N8N_KIOSK_INTENT_WEBHOOK_URL`, `N8N_KIOSK_EMBED_WEBHOOK_URL`, `N8N_KIOSK_EXPAND_WEBHOOK_URL`, `N8N_KIOSK_RERANK_WEBHOOK_URL`, `OLLAMA_BASE_URL`, `N8N_GENERATE_DOC_WEBHOOK_URL`, `N8N_TRAIN_AI_GENERATE_GUIDELINES_WEBHOOK_URL`, `N8N_GOOGLE_USER_EMAIL`, `OPENAI_API_KEY`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_DRIVE_FOLDER_ID`, `GOOGLE_API_KEY`, `GOOGLE_SERVICE_ACCOUNT_KEY`, `RESEND_API_KEY`, `EMAIL_FROM`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_FROM`, `SMTP_USER`, `SMTP_PASS`, `APP_ADMIN_EMAILS`.
