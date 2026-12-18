# CLAUDE.md

Guidance for Claude Code when working in this repository.

## Project overview

openReach is a cold-email tool for reaching founders of Indian startups. It was built for Proofr's founding-engineer assignment (due **Mon 7 Dec 2026, 6 PM IST**) and is kept as a resume project.

**Flow:** CV → editable facts → explainable ranking → grounded drafts → Gmail send (test mode by default, live behind safety rules) → pipeline.

**Stack:** a pnpm + Turborepo monorepo. React 19 + Vite client; Express 5 + Prisma API with an in-process BullMQ worker; Postgres on **Neon**; two Redis databases on **Redis Cloud** (a queue and a cache; Docker Compose can run them locally). Public docs are `README.md` and three files in `docs/` (see the docs map).

## Session workflow

1. **Start:** read `tracker.md` (current state, next action), `memory.md` (lasting facts, lessons) and `require.md` (what's waiting on the user).
2. **Work:** follow the hard rules and conventions below. Use the project skills when they fit.
3. **Finish:** run the `session-close` skill before ending any session that changed files or learned something.

**Project skills** (`.claude/skills/`):
- `run-app`: start and check the app locally.
- `add-startup`: add or correct startups and founders.
- `verify-emails`: run or explain the email finder.
- `session-close`: record the session in `tracker.md` and `memory.md`.

## Hard rules

These are non-negotiable. If a task seems to need breaking one, stop and ask the user.

- **Real founders are emailed only in live mode, and only the user turns it on.** `self_only` is the default: every send goes to the user's own inbox (`resolveRecipient`). `live` needs `SEND_MODE=live` and `ALLOW_LIVE_SEND=yes-i-am-sure`. Never set or change these, and never send a real email yourself, even to test.
- **Don't weaken the live-send rules** in `send.service.ts` (`liveSendBlock`, `paceWaitMs`, `channelsFor`), and keep their tests passing. Every rule is checked at scheduling and again when the email leaves:
  - The email goes only from the user's own connected Gmail, never the app sender or a simulated send.
  - Only published or verified addresses are sendable. Catch-all and unknown addresses need the user to confirm that exact address. Unchecked, `no_mx` and invalid addresses are never sent to.
  - A founder whose pipeline card is `closed` is never emailed.
  - One first email per founder. At most 2 follow-ups, 3 days apart, and none after the card says replied, meeting set or completed.
  - At least `LIVE_SEND_GAP_SECONDS` (90) between sends; the daily cap still applies.
  - A blocked or failed send goes back to drafts with the reason. Never retry it automatically.
- **Founder data comes from public sources only,** each fact with a URL in `sourceUrls`. No LinkedIn, Crunchbase or Tracxn, and no bulk scraping. Unknown means `null`.
- **No keys in tracked files.** Secrets live in `.env` (git-ignored) or the hosting dashboards. Never print key values in output.
- **Drafts may only state facts from the fact pack** (`services/draft/facts.ts`). Changes to drafting must keep the grounding check (`grounding.ts`) and the template fallback.
- **Git is the user's job.** Don't commit or push unless they ask in that session.

## Commands

```bash
docker compose up -d                              # only for local Redis :6386 (queue), :6387 (cache); normally Redis Cloud
pnpm --filter server dev                # API :5300 (worker in-process)
pnpm --filter client dev                          # app :5473
pnpm --filter server test               # vitest
pnpm --filter server seed | match | emails:find
pnpm --filter server db:plan <name>     # then: db:apply
pnpm --filter @repo/types build                   # after changing packages/types
pnpm typecheck && pnpm lint && pnpm build         # run before calling work done
```

Health check: `curl -s localhost:5300/health` should show postgres and redis `up`.

## Architecture

The layout has the same shape as `~/Code/e-commerce`.

### `apps/client`: React 19 + Vite + Tailwind 4 + shadcn/Radix
- Pages are in `src/pages/app` and widgets in `src/components/app`. UI primitives are in `src/components/ui`.
- Hooks follow `src/hooks/<domain>/useXxx.ts`, **one per operation**, wrapping `src/api/outreach.ts`.
- Query keys are in `src/hooks/queryKeys.ts`. **Don't reuse `"profile"`**; it belongs to auth.

### `apps/server` (package `server`): Express 5
- Layered: **route → controller → service → Prisma**. Keep business logic in services.
- The schema is `src/prisma/contract.prisma`.
- Code areas:
  - `services/match`: scoring and normalisation.
  - `services/draft`: CV facts (`cv.ts`), fact pack, prompt, assembly and quality checks (`quality.ts`), grounding, template fallback.
  - `services/email`: the company's email format from its own site (`siteFormat.ts`), name patterns, MX and SMTP verification.
  - `services/send.service.ts`: the self-only guard, the live-send rules, pacing, the daily cap, and follow-ups as replies in the first email's Gmail thread (`replyContext`).
  - `services/attachment.service.ts`: draft attachments (at most 9, each under 1 MB; `ATTACHMENT_LIMITS` in `@repo/types`), typed by extension and first bytes. Mail with files goes through Gmail's upload endpoint.
  - `services/llm`: OpenAI-compatible provider chain, cache, call ledger.
  - `jobs/`: BullMQ queues: `outreach` (draft, send), `email`, `maintenance`.
  - `scripts/`: seed, rematch, find-emails.

### Shared code and data
- `packages/types`: zod schemas shared by both sides. Rebuild after changing them; the client reads the source directly.
- `data/startups/*.json`: the founder database. The format is in `data/startups/SCHEMA.md`.

### LLM chain
- Providers are tried in `LLM_ORDER`, currently `groq,nvidia,openrouter`. Groq is primary (~5 s a draft); NVIDIA (~29 s) and OpenRouter are fallbacks. Measured from `CallLedger` on 2026-12-07.
- A provider without a key is skipped. With none, drafts use the grounded template.
- The local model (Ollama) is off: `LOCAL_*` is commented out in `.env`.

## Conventions

- **TypeScript everywhere.** Validate request bodies with the zod schemas from `@repo/types`.
- **Write CSS class strings directly in JSX `className`,** never in constants.
- **UI follows `docs/design/DESIGN.md`** (the "Warm Paper" light theme). Use the existing tokens (`bg-butter`, `shadow-card`, `bg-cta` and others) instead of new colours.
- **Animations** use `tw-animate-css` classes (`animate-in fade-in …`) plus `animate-float` and `animate-bar-grow` from `App.css`.
  - When a transition is also on the element, use `animation-duration-*` and `[animation-delay:…]`, not `duration-*` or `delay-*`, which also change transitions.
  - `App.css` turns all motion off under `prefers-reduced-motion`.
- **Tests:** add or update Vitest tests when changing scoring, grounding, draft quality checks, email patterns or company-format detection, the send guard or threading, or parsing.
- **Email finding stays polite:** the company-format step reads at most 4 pages per company and respects `robots.txt`. Don't add probing (Gravatar lookups, account-recovery or calendar tricks), and don't use GitHub data to contact people: GitHub's Acceptable Use Policy forbids it.
- **Done means** `pnpm typecheck && pnpm lint && pnpm build` and the backend tests all pass. For UI work, also check the page in a browser.

## Gotchas

- **Stopping servers:** run `pkill -f "[s]rc/index.ts"` (or `"[v]ite"`) **in its own Bash call**. A pattern that also appears in the same command line kills your own shell (exit 144). `pnpm dev` runs `tsx/dist/cli.mjs watch src/index.ts`, so `"tsx src/index"` doesn't match it and leaves an orphaned API (and its queue worker) running. Check with `ss -ltnp | grep 5300`.
- **The user often runs the API in their own terminal.** Before starting one, check port 5300. Never kill their processes; if theirs needs a restart (e.g. after a `.env` change), ask them to do it.
- **Groq's gpt-oss needs `reasoning_effort: "low"`** (set in `llm/providers.ts`). At the default it sometimes spends the whole token budget reasoning and returns empty content (`finishReason: length`).
- **NVIDIA 503 "overloaded"** means the chain falls back to OpenRouter. That's expected behaviour, not a bug.
- **Port 5473 may be `vite preview`,** which serves a stale `dist/`. Rebuild, or stop it and run `vite dev`, before judging UI changes.
- **Port 25 is blocked** on this laptop and on Render, so the SMTP probe stays off (`SMTP_PROBE=on` only on a VPS that allows it).
- **Prisma 8 contract:** no list columns. Arrays are `Json`; wrap interface values with `asJson()`.
- **onnxruntime-node** installs with `onnxruntime-node-install-cuda=skip` (`.npmrc`).
- **Neon:** the app uses the pooled `DATABASE_URL`. Migrations need the direct endpoint: `prisma.config.ts` uses `DATABASE_URL_UNPOOLED` if set, else derives it by dropping `-pooler` from the host (the pooler rejects the migrator's `lc_monetary` startup option). Writes are slow from here (US East), so seeding takes ~5 min. The IPv4 pin lives in `src/prisma/db.ts`, so every entry point gets it; without it, WSL2 times out. Lock with `pg_advisory_xact_lock` only (transaction-scoped); session-level locks break behind the pooler.
- **Hosted:** the client proxies `/api/*` to Render, so the API runs with `COOKIE_PATH_PREFIX=/api` (`docs/DEPLOY.md`).
- **Env changes need a restart.** The API reads `.env` at startup.
- **Never `source` the `.env`.** The `&` in the Neon URLs makes the shell print secrets. Use `node --env-file=.env`.
- **Redis Cloud's free databases don't accept TLS:** keep `REDIS_TLS` and `CACHE_REDIS_TLS` `false`. The queue database must be `noeviction`.
- **Temp scripts that import `draft.service` (or anything that queues jobs) never exit** because BullMQ holds Redis open. End them with `process.exit(0)`.
- **Render build:** `render.yaml` installs with `NODE_ENV=development` because the build needs devDependencies (`tsc`).
- **Gmail threading:** every send stores `gmailThreadId`, `rfcMessageId` and `sentFrom`. A follow-up threads only while its subject stays "Re: <first subject>", and the thread id is used only from the same mailbox. Not yet confirmed against a real Gmail send.
- **Sends without Gmail are simulated** in development (logged to the API console), which is how to test the send flow safely.

## Docs map

Only `README.md`, `CLAUDE.md`, `LICENSE` and the first three `docs/` files below are pushed. The rest of `docs/`, `.claude/`, `answer.md`, `tracker.md`, `memory.md` and `require.md` are git-ignored and exist only locally.

| File | Use it for |
|---|---|
| `README.md` | Public overview, architecture diagrams, setup |
| `docs/METHODOLOGY.md` | The assignment write-up (headings in the brief's order) |
| `docs/DATA_SOURCING.md` · `docs/EMAIL_FINDING.md` | Data and email rules |
| `docs/DECISIONS.md` | Why things are the way they are |
| `docs/DEPLOY.md` | Vercel, Render, Neon and Redis setup |
| `docs/design/DESIGN.md` | Design tokens and page recipes |
| `docs/SUBMISSION_NOTES.md` · `answer.md` | Text for the submission form; notes on going beyond "the data isn't public" for emails |
