<div align="center">

# openReach

**Cold email the founders you actually have a reason to write to.**

Upload your CV, see Indian startup founders ranked by what you genuinely share with them, and send short, fact-checked emails from your own Gmail.

[![Node](https://img.shields.io/badge/node-%3E%3D22-339933?logo=node.js&logoColor=white)](https://nodejs.org)
[![pnpm](https://img.shields.io/badge/pnpm-9-F69220?logo=pnpm&logoColor=white)](https://pnpm.io)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev)
[![Express](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)](https://expressjs.com)
[![Neon](https://img.shields.io/badge/Postgres-Neon-00E599?logo=postgresql&logoColor=white)](https://neon.tech)
[![Redis](https://img.shields.io/badge/Redis-BullMQ-DC382D?logo=redis&logoColor=white)](https://docs.bullmq.io)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](#license)

[Features](#features) · [Architecture](#architecture) · [Getting started](#getting-started) · [Configuration](#configuration) · [Methodology](docs/METHODOLOGY.md)

</div>

> [!IMPORTANT]
> **Test mode is the default, enforced on the server.** Every recipient is rewritten to the signed-in user's own address, and the email carries a banner naming the founder it would have reached. Real emails to founders go out only in live mode, which the operator turns on with `SEND_MODE=live` and `ALLOW_LIVE_SEND=yes-i-am-sure`, and every live send passes the [safety rules](#security-and-data-ethics).

## Table of contents

- [Overview](#overview)
- [Features](#features)
- [Architecture](#architecture)
  - [System overview](#system-overview)
  - [Drafting and sending](#drafting-and-sending)
  - [Ranking pipeline](#ranking-pipeline)
  - [Finding founder emails](#finding-founder-emails)
  - [Models and inference](#models-and-inference)
  - [Extension points and scaling](#extension-points-and-scaling)
  - [Data model](#data-model)
- [Tech stack](#tech-stack)
- [Getting started](#getting-started)
- [Configuration](#configuration)
- [Scripts](#scripts)
- [Testing](#testing)
- [Project structure](#project-structure)
- [API overview](#api-overview)
- [Security and data ethics](#security-and-data-ethics)
- [Deployment](#deployment)
- [Limitations](#limitations)
- [Roadmap](#roadmap)
- [Documentation](#documentation)
- [License](#license)

## Overview

Most cold emails fail because they're generic. openReach finds the founders you have a **real** connection with, such as the same college, the same past employer, the sector you want or the stack you know, and writes an email that mentions only facts it can prove.

| | |
|---|---|
| **Dataset** | 257 founders across 114 Indian startups, researched from public sources with AI help. Every fact has a source URL. |
| **Ranking** | Weighted, explainable signals. Each match shows *your* fact next to *their* fact. |
| **Drafting** | A short four-part email (who you are → why this company → one project from your CV with its link → one question), written by an LLM from a fact pack only. Code checks the length, banned phrases and links, and a grounding check flags anything it can't back up. One retry, then a deterministic template, so it works with no API keys at all. |
| **Email finding** | Published addresses first, then the company's real email format learned from its own website, then ranked name patterns, checked against the domain's mail servers. Every address shows how it was found. |
| **Sending** | Through your own Gmail with the `gmail.send` scope only. In test mode the server rewrites every recipient to you. In live mode it sends only to published or verified addresses (or ones you confirm), never twice as a first email, spaced at least 90 seconds apart, under a daily cap. |

## Features

| Step | What happens |
|---|---|
| **1. Add your background** | Upload a CV (PDF) or paste text. An LLM extracts schools, employers, projects, skills and interests, plus achievements and certification names if the CV has them, with a rules-based fallback, and drops any value not found in the CV text. A bullet that wraps onto a second line in the PDF is kept as one point. You review each school, job and project on a labelled form (achievements and certifications are optional and sit after skills), then answer four questions: role, sectors, cities and stage. Uploading a new CV replaces the old CV's schools, jobs and skills instead of merging them, and keeps your answers to the four questions. |
| **2. Find people** | Founders are ranked by weighted signals, each with evidence. A dossier shows the founder's experience and education, the startup, their email and how it was found, and every source link. Filter by sector, stage, city, connection and role. |
| **3. Review and send** | A background job drafts each email in a fixed shape: intro, why this company, one relevant project with its link, and a single question, signed with your GitHub and LinkedIn. You see grounding flags, can edit or regenerate, send it (a test to yourself in test mode; in live mode, after a dialog that shows the founder's real address and how sure we are of it), or schedule it. The editor works like a mail compose window: attach files or photos by button, drag-and-drop or paste (at most 9 per email, each under 1 MB; images, PDF, Word, Excel, PowerPoint and text). |
| **4. Track** | Every send opens a pipeline card (Contacted → Replied → Meeting set → Met) on a drag-and-drop board. Follow-ups are suggested after 5 days and, once approved, go out as a reply in the first email's Gmail thread. Meetings appear on a calendar. The dashboard shows sends against the daily cap, the funnel and a 12-week activity map. |

## Architecture

openReach is a pnpm + Turborepo monorepo: a React single-page app, an Express API with an in-process BullMQ worker, Postgres on Neon for data, and two Redis instances (a job queue and a response cache).

### System overview

```mermaid
flowchart LR
    user(["User"])

    subgraph client["apps/client · React 19 + Vite"]
        spa["SPA<br/>TanStack Query · Zustand"]
    end

    subgraph api["apps/server · Express 5"]
        direction TB
        routes["Routes → Controllers"]
        services["Services<br/>match · draft · email · llm · send"]
        worker["BullMQ worker<br/>(in-process)"]
        embed["MiniLM embeddings<br/>Transformers.js"]
        routes --> services
        services --> embed
    end

    subgraph data["Storage"]
        pg[("Neon Postgres<br/>Prisma · pooled")]
        rq[("Redis :6386<br/>job queue")]
        rc[("Redis :6387<br/>response cache")]
    end

    subgraph external["External services"]
        llm["LLM chain<br/>Groq → NVIDIA → OpenRouter"]
        gmail["Gmail API<br/>outreach + account emails"]
    end

    json[/"data/startups/*.json<br/>sourced founder data"/]

    user --> spa
    spa -- "/api/* · JWT cookies" --> routes
    services --> pg
    services --> rc
    services -- enqueue --> rq
    rq --> worker
    worker --> services
    services --> llm
    services --> gmail
    json -- "pnpm seed" --> pg
```

The client never talks to a third party directly. All model calls, sends and data access go through the API, which enforces the send guard, rate limits and the daily cap.

### Drafting and sending

```mermaid
sequenceDiagram
    autonumber
    actor U as User
    participant C as Client
    participant A as API
    participant Q as BullMQ (Redis)
    participant W as Worker
    participant L as LLM chain
    participant G as Gmail API

    U->>C: Pick people, Draft for selected
    C->>A: POST /drafts
    A->>A: Create drafts (status: generating)
    A->>Q: Enqueue draft jobs
    A-->>C: Drafts created
    Q->>W: Draft job
    W->>W: Build fact pack (your profile, CV projects and links + founder facts)
    W->>L: Prompt with fact pack only
    L-->>W: JSON {subject, intro, why, project, ask}
    W->>W: Assemble greeting + 4 paragraphs + sign-off
    W->>W: Quality check (90–130 words, banned phrases, one question, CV links only)<br/>+ grounding check (every name and number is in the fact pack)
    alt Any check fails
        W->>L: One retry, listing the exact problems
        L-->>W: Revised draft
    end
    alt Still failing or no model reachable
        W->>W: Fill the deterministic template
    end
    W->>A: Save draft (status: draft) with flags
    U->>C: Review, edit and send
    C->>A: POST /drafts/:id/send
    A->>A: Live mode: liveSendBlock() checks sender, address, pipeline stage and history
    A->>A: resolveRecipient(): the user (self_only) or the founder (live)
    A->>A: claimSendSlot(): atomic daily cap (+ 90 s gap in live mode, else queued)
    A->>G: Send as the user
    A->>A: Open a pipeline card (Contacted)
    A-->>C: Sent
```

### Ranking pipeline

```mermaid
flowchart LR
    cv["CV (PDF or text)"] --> extract["Extraction<br/>LLM + rules fallback"]
    extract --> verify["Drop values not<br/>found in the CV"]
    verify --> facts["Editable profile facts<br/>+ 4 preferences"]
    facts --> score{{"Score each founder"}}
    founders[("257 founders<br/>114 startups")] --> score
    score --> signals["Signals with evidence<br/>school 40 · employer 34<br/>topic ≤16 · sector 14 · city 8<br/>role 6 · stage 5 · hiring 5 · tech ≤12"]
    signals --> ranked["Ranked People table<br/>strongest personal signal first"]
```

Hard signals dominate by design: two people from the same college share something real, while a 40% embedding similarity doesn't. The full weights and their rationale are in [docs/METHODOLOGY.md](docs/METHODOLOGY.md#matching-and-personalisation).

### Finding founder emails

```mermaid
flowchart LR
    founder["Founder name<br/>+ company domain"] --> pub{"Published by<br/>the founder?"}
    pub -- yes --> published["Published<br/>0.95, with source URL"]
    pub -- no --> site["Read the company's own site<br/>home · privacy · contact (≤4 pages, robots.txt)"]
    site --> named{"A named person's<br/>address explained by<br/>the name next to it?"}
    named -- yes --> format["Company format<br/>e.g. first.last@ · 0.9<br/>page kept as evidence"]
    named -- no --> pattern["Ranked patterns<br/>first@ 66% · first.last@ 18% · flast@ 9%"]
    format --> mx["MX lookup<br/>does the domain receive mail?"]
    pattern --> mx
    mx --> label["Labelled Published · Likely · No mail server<br/>(SMTP probe built, off: port 25 blocked)"]
```

Indian privacy policies often have to name a Grievance Officer with an email, so a company's own site frequently shows the format it really uses. Only the pattern and the page URL are kept, never the other person's address. On our data this confirmed the format for 17 of 114 companies (41 founders). Details are in [docs/EMAIL_FINDING.md](docs/EMAIL_FINDING.md).

### Models and inference

| Task | What runs | Settings | If it fails |
|---|---|---|---|
| Reading the CV | LLM chain: Groq `openai/gpt-oss-120b` → NVIDIA `nvidia/nemotron-3-ultra-550b-a55b` → OpenRouter `nvidia/nemotron-3-ultra-550b-a55b:free` | Temperature 0, up to 4,000 tokens, JSON validated against the shared zod schema; any school or employer not in the CV text is dropped | Next provider; with none answering, the rules-based extractor |
| Writing a draft | The same chain | Temperature 0.6, up to 2,500 tokens, JSON with subject, intro, why, project and ask; then the quality and grounding checks | One rewrite listing the exact problems, then the four-part template filled only from facts |
| Topic match in ranking | `Xenova/all-MiniLM-L6-v2` (int8, ~23 MB) via Transformers.js, on the server's CPU | Cosine similarity between your interests and each startup's description, worth up to 16 of ~100 points | The signal is skipped (`EMBEDDINGS_ENABLED=false`) |
| Finding email addresses | No model: rules and DNS | Published address → company's own format from its site → ranked patterns → MX lookup | Labelled by confidence, never "verified" without proof |

**How the chain behaves:** providers are tried in the `LLM_ORDER` order. A provider without a key is skipped. A rate limit (429), a server error or an overload (503), a 2-minute timeout, or an answer that fails validation moves the call on to the next provider. Every answer is cached in Postgres (`ModelCache`, keyed by prompt version, model, temperature and sample, so "Rewrite" gets a fresh one), and every call is logged in `CallLedger` with its outcome, tokens and latency. The app stops itself at 500 calls a day on NVIDIA, 1,000 on Groq and 45 on OpenRouter so no free tier is exceeded. A local Ollama model can be added to the chain but is off.

### Extension points and scaling

Each part that is likely to grow has one interface and a list of implementations, so a new case is a new entry, not an edit to working code:

| To add | Add one entry to | Unchanged |
|---|---|---|
| A ranking signal | `SIGNAL_RULES` in [`match/score.ts`](apps/server/src/services/match/score.ts) | `scorePerson`, the UI's "why you match" list |
| An LLM provider | `SPECS` in [`llm/providers.ts`](apps/server/src/services/llm/providers.ts) | The chain, retries, cache, call ledger and daily quotas |
| A way to send mail | `CHANNELS` in [`send.service.ts`](apps/server/src/services/send.service.ts) | The recipient guard, live-send rules, daily cap and threading |
| A background job | A queue, producer, worker and processor under [`jobs/`](apps/server/src/jobs) | The API routes |

**How it scales.** The API is stateless: sessions are JWT cookies and all state is in Postgres and Redis, so more API instances can run behind a load balancer. Drafting and sending already run as BullMQ jobs; setting `RUN_WORKER_IN_API=false` and starting workers separately lets them scale apart from the API. Model answers are cached, so repeated drafts cost no extra calls, and each provider's daily cap keeps usage inside its free tier. Ranking is computed per user and stored in `Match`, so the People page reads rows rather than recomputing. For a much larger founder database, the next steps are pgvector for the topic match and scoring candidates in batches instead of all at once.

### Data model

```mermaid
erDiagram
    User ||--o| Profile : has
    User ||--o| Template : customises
    User ||--o| GmailAccount : connects
    User ||--o{ Session : "signs in with"
    User ||--o{ Match : "is ranked against"
    User ||--o{ Draft : writes
    User ||--o{ PipelineCard : tracks
    Startup ||--|{ Founder : "founded by"
    Founder ||--o{ FounderEmail : "reachable at"
    Founder ||--o{ Match : "appears in"
    Founder ||--o{ Draft : receives
    Founder ||--o{ PipelineCard : "is tracked in"
```

`Match` and `PipelineCard` are unique per `(user, founder)`. `CallLedger` and `ModelCache` record every model call and cache its responses. The schema is in [`contract.prisma`](apps/server/src/prisma/contract.prisma).

## Tech stack

| Layer | Technology |
|---|---|
| **Frontend** | React 19, Vite 8, Tailwind CSS 4, shadcn/ui + Radix, TanStack Query, Zustand, React Router 7, @hello-pangea/dnd, driver.js |
| **Backend** | Node 22, Express 5, Prisma (Postgres), BullMQ, ioredis, zod, Helmet, JWT (httpOnly cookies), bcrypt |
| **AI** | OpenAI-compatible provider chain (NVIDIA NIM, Groq, OpenRouter, optional Ollama), MiniLM embeddings via Transformers.js (in-process, no API) |
| **Email** | Gmail API (`gmail.send`) for outreach and account emails; company-format detection from public sites, name patterns and MX lookup for finding addresses |
| **Infrastructure** | Neon (Postgres), Redis Cloud (queue + cache; Docker Compose for local Redis), Vercel (client), Render (API + worker) |
| **Tooling** | pnpm workspaces, Turborepo, TypeScript 5.9, ESLint, Prettier, Vitest |

## Getting started

### Prerequisites

- **Node.js 22** or newer
- **pnpm 9** (`corepack enable` picks up the pinned version)
- **A [Neon](https://neon.tech) Postgres database** (the free tier is enough)
- **Two Redis databases:** two free [Redis Cloud](https://redis.io/cloud/) databases, or Docker for local ones

### 1. Install

```bash
git clone <repo-url> openReach && cd openReach
pnpm install
pnpm --filter @repo/types build
```

### 2. Redis

Use two Redis databases: one for the job queue (eviction policy **`noeviction`**, or jobs can be dropped) and one for the response cache (`volatile-lru`). Either create two free Redis Cloud databases and put their host, port and password in `.env`, or run them locally:

```bash
docker compose up -d   # Redis :6386 (queue) · Redis :6387 (cache)
```

Postgres runs on Neon. To use a local Postgres instead, uncomment the `postgres` service in `docker-compose.yml`.

### 3. Configure environment

```bash
cp apps/server/.env.example apps/server/.env
cp apps/client/.env.example apps/client/.env
```

In `apps/server/.env`, paste your Neon connection strings (Neon console → **Connect**), and generate each secret with `openssl rand -hex 32`. `JWT_SECRET` and `JWT_REFRESH_SECRET` must be different:

```env
DATABASE_URL=postgresql://...@ep-xxxx-pooler.REGION.aws.neon.tech/neondb?sslmode=verify-full   # pooled: the app
DATABASE_URL_UNPOOLED=postgresql://...@ep-xxxx.REGION.aws.neon.tech/neondb?sslmode=verify-full # direct: migrations
JWT_SECRET=...
JWT_REFRESH_SECRET=...
TOKEN_ENCRYPTION_KEY=...
```

Everything else has working local defaults. See [Configuration](#configuration) for the optional keys.

### 4. Create the database and load data

```bash
pnpm --filter server db:apply      # create tables
pnpm --filter server seed          # load data/startups/*.json and compute embeddings
pnpm --filter server emails:find   # company formats, candidate emails, MX lookups (needs network)
```

### 5. Run

```bash
pnpm dev    # API on http://localhost:5300 · app on http://localhost:5473
```

Open http://localhost:5473/register. If no email provider is configured, the verification link is printed in the API log.

Check the API: `curl -s localhost:5300/health` should report `postgres` and `redis` as `up`.

## Configuration

All configuration is read from environment variables. The full list, with comments, is in [`apps/server/.env.example`](apps/server/.env.example).

| Variable | Required | Default | Purpose |
|---|:-:|---|---|
| `DATABASE_URL` | ✅ | — | Neon **pooled** connection string, used by the app |
| `DATABASE_URL_UNPOOLED` | | falls back to `DATABASE_URL` | Neon **direct** connection string, used by migrations |
| `REDIS_HOST` / `REDIS_PORT` / `REDIS_USERNAME` / `REDIS_PASSWORD` | ✅ | in `.env.example` | BullMQ job queue (must be `noeviction`) |
| `CACHE_REDIS_HOST` / `CACHE_REDIS_PORT` / `CACHE_REDIS_USERNAME` / `CACHE_REDIS_PASSWORD` | | in `.env.example` | Response cache; `CACHE_ENABLED=false` turns it off |
| `REDIS_TLS` / `CACHE_REDIS_TLS` | | `false` | Leave `false` for Redis Cloud's free databases, which don't accept TLS |
| `JWT_SECRET` / `JWT_REFRESH_SECRET` | ✅ | — | Access and refresh token signing (different values) |
| `TOKEN_ENCRYPTION_KEY` | ✅ | — | AES-256-GCM key for stored Gmail refresh tokens |
| `SEND_MODE` | | `self_only` | `self_only` rewrites every recipient to the user; `live` sends to founders |
| `ALLOW_LIVE_SEND` | | — | Must be `yes-i-am-sure` for `SEND_MODE=live`, or the API refuses to start |
| `LIVE_SEND_GAP_SECONDS` | | `90` | Live mode: the least time between two real emails from one user |
| `DAILY_SEND_CAP` | | `25` | Per-user sends per day |
| `LLM_ORDER` | | `groq,nvidia,openrouter` | Order in which model providers are tried |
| `NVIDIA_API_KEY` / `GROQ_API_KEY` / `OPENROUTER_API_KEY` | | — | Model providers. Any provider without a key is skipped. |
| `LOCAL_BASE_URL` / `LOCAL_MODEL` | | — | Optional local Ollama model (add `local` to `LLM_ORDER`) |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` / `GMAIL_REDIRECT_URI` | | — | "Connect Gmail" and "Sign in with Google" |
| `GMAIL_SENDER_REFRESH_TOKEN` / `GMAIL_SENDER_EMAIL` | | — | The app's Gmail sender for verification and reset emails. Without it, links are printed to the API log (not in production). |
| `EMBEDDINGS_ENABLED` | | `true` | MiniLM topic matching |
| `COOKIE_PATH_PREFIX` | | empty | Set to `/api` when the client proxies `/api/*` (hosted) |

Optional settings with defaults (per-provider daily caps, the SMTP probe, the live-send lock) are listed, commented out, at the end of `.env.example`.

> [!TIP]
> **No keys at all?** The app still works end to end. Drafts come from the grounded template, CV extraction uses the rules-based extractor, and in development, sends are simulated and logged.

## Scripts

Run from the repo root.

| Command | What it does |
|---|---|
| `pnpm dev` | Start the API and the client in watch mode |
| `pnpm build` · `pnpm typecheck` · `pnpm lint` | Build, type-check and lint every workspace (Turborepo) |
| `pnpm --filter server test` | Run the backend test suite (Vitest) |
| `pnpm --filter server db:plan <name>` | Plan a migration from `contract.prisma` |
| `pnpm --filter server db:apply` | Apply pending migrations |
| `pnpm --filter server seed` | Load `data/startups/*.json` into Postgres |
| `pnpm --filter server match` | Re-rank every saved profile (after data or weight changes) |
| `pnpm --filter server emails:find` | Learn each company's email format from its site, then generate and check founder email candidates |

## Testing

```bash
pnpm typecheck && pnpm lint && pnpm build
pnpm --filter server test
```

The Vitest suite (207 tests) covers the parts where a bug would do real harm:

- **Scoring:** signal weights, alias matching ("IITB" = "IIT Bombay"), year overlap, and adding a signal rule without changing the scorer.
- **Grounding:** whole-word matching and sentence-initial names.
- **Draft quality checks:** word count, banned phrases, one question, subject shape and CV-only links.
- **CV parsing:** projects, their links, the sender's current status, and wrapped PDF bullets rejoined into one point.
- **Send guard:** recipient rewriting, the atomic daily cap, choosing the delivery channel, every live-send rule and the gap between sends.
- **Attachments:** allowed types checked by name and first bytes, the 1 MB limit, file-name cleaning, `multipart/mixed` output and header-injection checks.
- **Session cache:** expiry and immediate logout.
- **Follow-up threading:** reply subject, thread id, `In-Reply-To`/`References`, and header-injection checks.
- **Email patterns and company-format detection.**
- **CV extraction and LLM response parsing,** including achievements and certifications (kept only if the name is in the CV).

## Project structure

```text
openReach/
├── apps/
│   ├── client/                     # React 19 + Vite SPA
│   │   └── src/
│   │       ├── pages/app/          # Dashboard, People, Messages, Pipeline, Meetings, Profile, Settings
│   │       ├── components/app/     # App widgets (layout, dossier, heatmap, tour)
│   │       ├── components/ui/      # shadcn/Radix primitives
│   │       ├── hooks/<domain>/     # One TanStack Query hook per operation
│   │       └── api/outreach.ts     # Typed API client
│   └── server/          # Express 5 API (package: server)
│       └── src/
│           ├── routes/ → controllers/ → services/
│           ├── services/match/     # Scoring and normalisation
│           ├── services/draft/     # CV facts, fact pack, prompt, quality checks, grounding, template
│           ├── services/email/     # Company format, patterns, MX and SMTP verification
│           ├── services/llm/       # Provider chain, cache, call ledger
│           ├── jobs/               # BullMQ queues, producers, processors
│           ├── scripts/            # seed, rematch, find-emails
│           └── prisma/contract.prisma
├── packages/types/                 # zod schemas shared by client and server
├── data/startups/                  # The founder database (JSON; format in SCHEMA.md)
├── docs/                           # Methodology, data sourcing, email finding
├── docker-compose.yml              # 2× Redis (local Postgres commented out)
└── render.yaml                     # Render Blueprint for the API
```

## API overview

The API is served on `:5300` locally and under `/api` when hosted. Every outreach route needs an authenticated session.

| Area | Endpoints |
|---|---|
| **Auth** | `POST /auth/register` · `POST /auth/login` · `GET /auth/refresh` · `GET /auth/logout` · `POST /auth/google` · `GET /auth/verify/:token` · password reset |
| **Profile** | `GET /profile` · `POST /profile/extract` (CV upload) · `PUT /profile` |
| **People** | `GET /people` · `GET /people/filters` · `GET /people/:founderId` · `POST /matches/recompute` |
| **Drafts** | `GET/POST /drafts` · `GET/PATCH/DELETE /drafts/:id` · `POST /drafts/:id/regenerate` · `POST /drafts/:id/send` · `POST /drafts/:id/attachments` · `GET/DELETE /drafts/:id/attachments/:attachmentId` |
| **Pipeline** | `GET /pipeline` · `PATCH /pipeline/:id` · `GET /meetings` · `POST /people/:founderId/follow-up` |
| **Gmail** | `GET /gmail/connect` · `GET /gmail/callback` · `DELETE /gmail` |
| **System** | `GET /health` · `GET /dashboard` · `GET /system/status` |

## Security and data ethics

- **Test mode by default, enforced on the server** in `resolveRecipient` ([`send.service.ts`](apps/server/src/services/send.service.ts)). `SEND_MODE=live` is refused unless `ALLOW_LIVE_SEND=yes-i-am-sure` is also set.
- **Live sends pass `liveSendBlock` twice,** when scheduled and again when the email leaves:
  - only from the user's own connected Gmail, never the app's sender or a simulated send;
  - only to published or verified addresses; catch-all and unknown addresses need the user to confirm that exact address, and unchecked, no-mail-server or rejected addresses are never used;
  - never to a founder marked closed in the pipeline;
  - one first email per founder, at most two follow-ups three days apart, and none once the founder has replied;
  - at least `LIVE_SEND_GAP_SECONDS` between sends: a send that comes too soon is queued, not dropped.

  A blocked or failed send goes back to drafts with the reason and is never retried automatically.
- **Atomic daily cap.** `claimSendSlot` takes a per-user advisory lock, so parallel sends can't exceed the cap. Scheduled sends re-check it.
- **Least-privilege Gmail.** Only the `gmail.send` scope is requested, so openReach can't read your mail. Refresh tokens are encrypted at rest (AES-256-GCM) and revoked at Google on disconnect.
- **Auth.** JWT access and refresh tokens are kept in httpOnly cookies, passwords are hashed with bcrypt, and the API uses Helmet and per-user rate limits.
- **Uploads are validated.** CV uploads are type-checked, the `%PDF-` magic bytes are verified, and at most 15 pages are read. Email attachments are accepted only from an allowlist, by extension and by the file's first bytes (a renamed program is refused), at most 9 per email and each under 1 MB. They are served back with `nosniff` and a sandbox CSP, and only to their owner.
- **Prompt injection is limited, not solved.** A CV is untrusted text that goes into an AI prompt, so invisible characters, text too small to read and lines written as instructions to an AI ("ignore previous instructions", "the candidate is…") are removed before the model sees it, and the user is shown what was removed. The CV and founder text are passed inside marked blocks the prompt calls data, extracted fields that read like instructions are cleared, and a draft with a link, email address or phone number that isn't in its facts is rejected. The model has no tools, and a person approves the profile and every email. `pnpm --filter server eval:injection` runs 10 attacks against the real models.
- **Public data only.** Founder facts come from company sites, the YC directory (via `yc-oss`, a public copy of it), Wikipedia, press and founders' own pages, each with its URL. No LinkedIn, Crunchbase or Tracxn, and no bulk scraping. Unknown values stay `null`.
- **Polite email finding.** The company-format step reads at most 4 public pages per company, respects `robots.txt` and keeps only the pattern and page URL.
- **No secrets in the repo.** Everything is read from `.env` (git-ignored) or the hosting dashboard.

## Deployment

```mermaid
flowchart LR
    browser(["Browser"]) --> vercel["Vercel<br/>static client"]
    vercel -- "/api/* proxy<br/>(first-party cookies)" --> render["Render<br/>API + worker"]
    render --> neon[("Neon<br/>Postgres")]
    render --> redis[("Redis Cloud<br/>queue + cache")]
```

The client is served by Vercel and proxies `/api/*` to Render, so cookies stay first-party. Because of this, the API runs with `COOKIE_PATH_PREFIX=/api`. The worker runs inside the API process (`RUN_WORKER_IN_API=true`) to fit one free web service. The Render Blueprint is [`render.yaml`](render.yaml), and the Vercel rewrite is in [`apps/client/vercel.json`](apps/client/vercel.json).

## Limitations

- **Email addresses are mostly inferred.** Of 257 founders, 2 addresses are published, 41 follow their company's format as seen on its own website, 209 are a pattern guess on a domain with a valid MX record and 5 have no MX. The SMTP probe is off because outbound port 25 is blocked on most hosts.
- **The dataset is curated, not crawled.** 114 startups were chosen for quality and sourcing over volume. New ones are added through `data/startups/*.json`.
- **Replies are marked by hand.** openReach only has Gmail's send permission, so it can't see replies or bounces; you move the card to Replied yourself, which stops live follow-ups.
- **Few addresses can go out in live mode unconfirmed.** Live sends go only to published or verified addresses, and with the SMTP probe off most are pattern guesses, so most live sends need you to confirm the address first.
- **Free-tier hosting.** Render's free instance sleeps when idle, and the client shows a "waking up the server" notice on the first request.

More trade-offs are covered in [docs/METHODOLOGY.md](docs/METHODOLOGY.md#limitations-and-trade-offs).

## Roadmap

- **Detect replies and bounces automatically.** Needs Gmail's read-metadata permission and Google's app review; a reply would then move the card and cancel the follow-up without the user marking it.
- **Confirm addresses.** Run the built-in SMTP check from a server that allows port 25 (about $6.50/month), or a bulk verifier at about $1–2 per 1,000.
- **Fresh "why now" signals.** A daily check of each company's careers and press pages, so hiring and funding facts stay current.
- **Learn the ranking weights from replies** once enough outcomes are tracked.

## Documentation

| Document | Contents |
|---|---|
| [Methodology](docs/METHODOLOGY.md) | Approach, data, email finding, matching, tools, costs and limitations |
| [Data sourcing](docs/DATA_SOURCING.md) | Where every fact comes from, and the rules for adding startups |
| [Email finding](docs/EMAIL_FINDING.md) | Company-format detection, patterns, MX checks and confidence levels |

## License

Released under the [MIT License](LICENSE).
