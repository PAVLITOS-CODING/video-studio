# SaaS Platform (photo-animation subscription) Implementation Plan

> **ON HOLD (2026-12-10).** The owner chose a local Blender-based studio first (see `docs/superpowers/specs/2026-12-10-blender-studio-design.md`). Keep this plan for when the product is sold.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Customers sign up, pay a monthly subscription in credits, upload a photo, and get an animated mp4 made by the existing studio engine on one Linux server.

**Architecture:** A new Node web app in `saas/` (accounts, Stripe, credits ledger, job queue in Postgres, storage interface) never runs studio code. A separate worker process on the same VPS polls the web app over HTTP, runs `node studio/cli.mjs animate`, uploads the mp4 through the storage interface, and reports back. Credits are reserved when a job is created and refunded if it fails.

**Tech Stack:** Node 24 ESM (`.mjs`), `node:test`, plain `node:http` with a tiny router (as `studio/ui/server.mjs`), Postgres via `pg` (tests use `@electric-sql/pglite` behind the same `query(sql, params)` interface), `stripe`, FFmpeg, Resend for email.

**Spec:** `docs/superpowers/specs/2026-12-10-saas-platform-design.md` (approved 2026-12-10). Plan decisions the spec left to the builder are marked *(plan call)*.

## Global Constraints

- All new code under `saas/`; tests `saas/test/*.test.mjs`, run with `node --test "saas/test/*.test.mjs"`.
- Customers use the Claude **API** only (`STUDIO_CLAUDE=api`), never `claude -p`. Google Flow and Remotion are not used.
- Animation length 8 to 14 seconds, formats `16:9` and `9:16`; optional customer text at most 200 characters.
- Monthly credits expire at the end of the cycle (no rollover); no top-up packs in phase 1.
- Uploaded photos are kept 30 days, finished videos 90 days, then deleted automatically.
- Credits are reserved before any work starts and refunded exactly once if the job fails.
- A customer can never read another customer's photo, video or job.
- Keys (Stripe, Resend, Anthropic, storage signing, worker secret) live only in server environment variables; never in the browser, the repo, or logs. Stripe runs in test mode until the owner adds live keys.
- UI strings in Greek and English. Never show a mock result as real. Finished exports are never overwritten (new name per build).
- The server fails closed: if required settings are missing, it refuses to start and says which.

## Review Focus

- Stripe delivers the same webhook event twice: credits granted once (Task 8).
- Two submissions at once with credits for only one: exactly one accepted (Tasks 3, 6).
- Worker dies mid-job: job is requeued once, credits neither lost nor refunded twice (Task 6).
- Customer A asks for customer B's job id or an expired download link: 404 or 403 (Tasks 4, 9).
- A file named `.jpg` that is not an image, or an image with huge pixel dimensions, is rejected before it reaches Python (Task 5).

---

### Task 0: Phase 0 benchmark and gate

**Files:**
- Create: `saas/bench/stats.mjs`, `saas/bench/bench-animate.mjs`, `docs/superpowers/specs/2026-12-10-phase0-results.md`
- Test: `saas/test/bench.test.mjs`

**Interfaces:**
- Produces: `summarize(values: number[]) -> { n, min, median, p95, max }`; `parseTimeV(text: string) -> { wallSec: number, maxRssKb: number }` (parses GNU `/usr/bin/time -v` output).

- [ ] **Step 1: Write failing tests** in `bench.test.mjs`: `summarize([1,2,3,4,100])` gives `median 3`, `p95 100`, `n 5`; `parseTimeV` on a sample text containing `Elapsed (wall clock) time (h:mm:ss or m:ss): 1:05.20` and `Maximum resident set size (kbytes): 2048000` returns `{ wallSec: 65.2, maxRssKb: 2048000 }`.
- [ ] **Step 2: Run** `node --test saas/test/bench.test.mjs`; expect FAIL (modules missing).
- [ ] **Step 3: Implement** both functions in `saas/bench/stats.mjs` (nearest-rank percentile).
- [ ] **Step 4: Run tests;** expect PASS.
- [ ] **Step 5: Implement** `bench-animate.mjs <photoDir> [--runs 3]`: for each photo and format (`9:16`, `16:9`) at 10 seconds, spawn `node studio/cli.mjs animate <photo> --seconds 10 --format <f> --json` (on Linux wrapped in `/usr/bin/time -v`), record wall time and memory, print a JSON table plus `summarize` per column. It also prints the Anthropic Console reminder: note the usage figure before and after the batch and divide by the number of runs.
- [ ] **Step 6: Measure on this Windows PC** with at least 5 different real sign/logo photos (owner supplies), write results into `2026-12-10-phase0-results.md`.
- [ ] **Step 7: When the Linux VPS exists,** repeat there (CPU only), add a second table, and confirm `animate` output looks correct (open a frame). Record "works on Linux: yes/no".
- [ ] **Step 8: GATE.** Show the owner time per clip, peak memory, Claude cost per clip and the VPS spec. **Stop and decide with the owner** (acceptable speed/cost, GPU server, lower quality, or another approach) before Task 12. Tasks 1 to 11 do not depend on the outcome except Task 4's price constants and Task 7's worker concurrency. If the gate says GPU, revise Tasks 7 and 12 first.
- [ ] **Step 9: Commit** (only when the owner asks).

### Task 1: Scaffold, config, database

**Files:**
- Create: `saas/package.json`, `saas/src/config.mjs`, `saas/src/db.mjs`, `saas/migrations/001_init.sql`
- Test: `saas/test/db.test.mjs`

**Interfaces:**
- Produces: `loadConfig(env = process.env) -> Config` (throws `Error` listing every missing key); `openDb(url?: string) -> Db` where `Db = { query(sql, params?) -> {rows}, tx(fn: (q) => Promise<T>) -> Promise<T>, close() }`; `migrate(db) -> Promise<void>` (applies `migrations/*.sql` in order, records in `schema_migrations`). `openDb()` with no URL returns an in-memory PGlite.
- Tables (001): `users(id uuid pk, email unique lower, pass_hash, role 'customer'|'admin', verified bool, totp_secret null, credits int not null check (credits >= 0), stripe_customer null, sub_status, sub_period_end, created_at)`, `sessions`, `email_tokens`, `credit_ledger`, `jobs`, `stripe_events(id pk)`, `reports`.

- [ ] **Step 1: Failing tests:** `loadConfig({})` throws with every required name (`DATABASE_URL`, `PUBLIC_URL`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `RESEND_API_KEY`, `ANTHROPIC_API_KEY`, `STORAGE_SIGNING_KEY`, `WORKER_SECRET`) in the message; `migrate` twice on a fresh PGlite is idempotent and `users` exists; `credits` cannot go negative (insert -1 rejects).
- [ ] **Step 2: Run;** expect FAIL.
- [ ] **Step 3: Implement** config, db wrapper (`pg` Pool in production, PGlite when no URL) and `001_init.sql`.
- [ ] **Step 4: Run;** expect PASS. **Step 5: Commit.**

### Task 2: Auth (signup, email verification, login, sessions)

**Files:** Create `saas/src/auth.mjs`, `saas/src/mail.mjs`; Test `saas/test/auth.test.mjs`.

**Interfaces:**
- Consumes: `Db` (Task 1).
- Produces: `signup(db, mail, { email, password }) -> { userId }`; `verifyEmail(db, token) -> userId`; `login(db, { email, password, ip }) -> { sessionToken }` (rejects unverified, rate-limits 5 failures per email per 15 minutes); `userFromSession(db, token) -> User | null`; `logout(db, token)`; `mail.send({ to, subject, text })` (Resend implementation `resendMailer(key)`, `memoryMailer()` for tests).

- [ ] **Step 1: Failing tests:** password hashed with `crypto.scrypt` (stored hash never contains the password); login before verification fails; a verification token works once only; 6th wrong password in 15 minutes is refused even with the right password; session tokens are stored hashed (db row differs from the cookie value); duplicate email (different case) rejected.
- [ ] **Step 2: Run; FAIL. Step 3: Implement. Step 4: Run; PASS. Step 5: Commit.**

### Task 3: Credits ledger

**Files:** Create `saas/src/credits.mjs`; Test `saas/test/credits.test.mjs`.

**Interfaces:**
- Produces: `grant(q, userId, amount, ref)`, `reserve(q, userId, amount, jobId) -> boolean`, `refund(q, userId, jobId) -> boolean` (only if a reserve exists and no refund yet), `expireRemaining(q, userId)`, `balance(db, userId) -> number`. `q` is a `Db` or a transaction handle. Every call inserts a `credit_ledger` row (`delta`, `reason` in `grant|reserve|refund|expire|admin`, `ref`) and updates `users.credits` in the same transaction.
- Invariant: `users.credits = SUM(credit_ledger.delta)` for each user.

- [ ] **Step 1: Failing tests:** reserve more than balance returns `false` and changes nothing; two simultaneous `reserve(…, 10)` with balance 10 (`Promise.all`) yields exactly one `true`; `refund` twice for one job refunds once; `expireRemaining` brings balance to 0 and the ledger sums match `users.credits`.
- [ ] **Step 2: Run; FAIL. Step 3: Implement** reserve as `UPDATE users SET credits = credits - $1 WHERE id = $2 AND credits >= $1 RETURNING credits` plus ledger insert in one `tx`. **Step 4: PASS. Step 5: Commit.**

### Task 4: Pricing and plans

**Files:** Create `saas/src/pricing.mjs`; Test `saas/test/pricing.test.mjs`.

**Interfaces:** `quote({ seconds, format }) -> { credits: number }` (throws for seconds outside 8 to 14 or format not `16:9`/`9:16`); `PLANS = { starter: { stripePriceEnv: 'STRIPE_PRICE_STARTER', monthlyCredits } }`. **Numbers are placeholders** (`CREDITS_PER_SECOND`, plan credits) marked `// SET AFTER PHASE 0` and must be confirmed with the owner after Task 0.

- [ ] **Step 1: Failing tests:** `quote({seconds:7,format:'9:16'})` throws; `quote({seconds:10,format:'4:3'})` throws; longer clips never cost less than shorter ones.
- [ ] **Steps 2 to 5:** run, implement, run, commit.

### Task 5: Storage interface and upload validation

**Files:** Create `saas/src/storage.mjs`, `saas/src/upload.mjs`; Test `saas/test/storage.test.mjs`, `saas/test/upload.test.mjs`, fixtures under `saas/test/fixtures/` (a small real jpg, a text file renamed `.jpg`, a 20000x20000 png header).

**Interfaces:**
- `localStorage({ dir, signingKey, publicUrl }) -> Storage` with `put(key, filePath) -> Promise<void>`, `signedUrl(key, ttlSec) -> string`, `verifyUrl(key, expires, sig) -> boolean`, `open(key) -> ReadStream`, `remove(key)`. Keys are `u/<userId>/<jobId>/<name>`. (A bunny.net implementation of the same interface comes later, outside this plan.)
- `cleanPhoto(inputPath, outPath) -> Promise<{ width, height }>` accepts only JPEG/PNG/WebP by magic bytes, at most 15 MB, at most 4096 px per side and 16 megapixels, then re-encodes with `ffmpeg` to a clean JPEG (metadata stripped); otherwise throws `UploadError(code)`.

- [ ] **Step 1: Failing tests:** text file named `.jpg` throws `not_an_image`; the 20000x20000 png throws `too_large_pixels` without invoking ffmpeg; valid jpg returns dimensions and output has no EXIF; `verifyUrl` fails after expiry and for a tampered key; `open` of a key outside the base dir (`../`) throws.
- [ ] **Steps 2 to 5:** run, implement, run, commit.

### Task 6: Jobs and queue

**Files:** Create `saas/src/jobs.mjs`; Test `saas/test/jobs.test.mjs`.

**Interfaces:**
- Consumes: `reserve`/`refund` (Task 3), `quote` (Task 4).
- Produces: `createJob(db, user, { photoKey, seconds, format, prompt? }) -> Job` (checks `sub_status` is active, `prompt` at most 200 characters, at most 2 unfinished jobs per user, reserves credits in the same transaction); `claimNext(db, workerId) -> Job | null` (atomic: `UPDATE jobs SET status='running', worker=$1, heartbeat=now() WHERE id = (SELECT id FROM jobs WHERE status='queued' ORDER BY created_at LIMIT 1 FOR UPDATE SKIP LOCKED)` or the PGlite-compatible equivalent); `heartbeat(db, jobId, workerId)`; `complete(db, jobId, workerId, outputKey)`; `fail(db, jobId, workerId, message)` (refunds once); `requeueStale(db, olderThanSec) -> number` (a job is requeued at most once; the second stale event fails it and refunds).
- Status values: `queued | running | done | failed`.

- [ ] **Step 1: Failing tests:** two parallel `createJob` with balance for one yields one job and one `insufficient_credits` error; third unfinished job refused; two parallel `claimNext` never return the same job; `fail` twice refunds once; a job with a stale heartbeat is requeued once and then failed with a refund; `complete` by a different worker id is rejected.
- [ ] **Steps 2 to 5:** run, implement, run, commit.

### Task 7: Worker API and worker process

**Files:** Create `saas/src/worker-api.mjs`, `saas/worker/worker.mjs`, `saas/worker/run-animate.mjs`; Test `saas/test/worker.test.mjs`.

**Interfaces:**
- Web side (`handleWorker(req, res, ctx)`, all requests require `Authorization: Bearer <WORKER_SECRET>`, compared in constant time): `POST /worker/claim` returns the job plus a signed photo URL; `POST /worker/jobs/:id/heartbeat`; `POST /worker/jobs/:id/complete` (multipart upload of the mp4 stored via Storage); `POST /worker/jobs/:id/fail`.
- Worker side: `runAnimate({ photoPath, seconds, format, prompt }, { spawn }) -> Promise<{ mp4Path }>` runs `node studio/cli.mjs animate <photo> [prompt] --seconds N --format F --json` with `STUDIO_CLAUDE=api`, reads the final `{"event":"done"}` line. Step 1 records the exact JSON keys of that line by running it once on a sample photo (the mp4 path is in the `build` result). `workerLoop({ api, runAnimate, pollMs, concurrency })` (default concurrency 1, set from the Task 0 result) polls outbound only, sends a heartbeat every 30 seconds, and never exits on a failed job.

- [ ] **Step 1: Run the CLI once** on a sample photo, copy the `done` line shape into a code comment in `run-animate.mjs`.
- [ ] **Step 2: Failing tests:** wrong or missing bearer token returns 401; `workerLoop` with a fake `runAnimate` completes a job; with a fake that throws, the loop reports `fail` and keeps polling; `runAnimate` passes the prompt as one argument (an argument containing `; rm -rf /` stays a single argv entry, no shell).
- [ ] **Steps 3 to 6:** run, implement, run, commit.

### Task 8: Stripe billing

**Files:** Create `saas/src/billing.mjs`; Test `saas/test/billing.test.mjs`.

**Interfaces:**
- `createCheckout(stripe, user, planId, { successUrl, cancelUrl }) -> { url }`; `createPortal(stripe, user, returnUrl) -> { url }`.
- `handleWebhook(db, stripe, { rawBody, signature, secret }) -> { handled: boolean }`: verifies the signature, records `stripe_events.id` first (a repeated event id does nothing), then: `invoice.paid` -> `expireRemaining` then `grant(plan credits)` and set `sub_status='active'`, `sub_period_end`; `invoice.payment_failed` -> `sub_status='past_due'` (new jobs refused, running jobs finish); `customer.subscription.deleted` -> `sub_status='canceled'` after `sub_period_end`.

- [ ] **Step 1: Failing tests** (use `stripe.webhooks.generateTestHeaderString`): bad signature throws and writes nothing; the same `invoice.paid` event delivered twice grants credits once; `invoice.paid` for the next cycle expires leftover credits and grants the plan amount; `payment_failed` makes `createJob` fail with `subscription_inactive`.
- [ ] **Steps 2 to 5:** run, implement, run, commit.

### Task 9: HTTP app and customer pages

**Files:** Create `saas/src/app.mjs`, `saas/src/router.mjs`, `saas/src/i18n.mjs`, `saas/server.mjs`, `saas/public/{index.html,app.js,style.css}`; Test `saas/test/app.test.mjs`.

**Interfaces:** Routes (all JSON except pages and downloads): `POST /api/signup`, `POST /api/verify`, `POST /api/login`, `POST /api/logout`, `GET /api/me`, `POST /api/jobs` (multipart: photo, seconds, format, prompt; runs `cleanPhoto`, stores, `createJob`), `GET /api/jobs`, `GET /api/jobs/:id`, `GET /api/jobs/:id/download` (302 to a signed URL), `GET /files/*` (verifies signature), `POST /api/billing/checkout`, `POST /api/billing/portal`, `POST /stripe/webhook` (raw body), `POST /api/jobs/:id/report`, `DELETE /api/account`, `GET /api/export`. Session cookie is `HttpOnly; Secure; SameSite=Lax`; state-changing routes check the `Origin` header equals `PUBLIC_URL`. The page shows the quote in credits before submit, a Greek/English toggle, the balance, and job progress.

- [ ] **Step 1: Failing tests** (start the app on port 0 with PGlite, memory mailer, fake worker): full flow signup, verify, (test grant), upload, job queued, worker completes, download link works; user B requesting user A's `/api/jobs/:id` or `/download` gets 404; an expired or tampered `/files/` link gets 403; a POST with a foreign `Origin` gets 403; the server refuses to start with missing config and names the missing keys.
- [ ] **Steps 2 to 5:** run, implement, run, commit.

### Task 10: Admin and second factor

**Files:** Create `saas/src/totp.mjs`, `saas/src/admin.mjs`, `saas/public/admin.html`; Test `saas/test/admin.test.mjs`.

**Interfaces:** `totpCode(secretBase32, nowMs) -> string` and `verifyTotp(secret, code, nowMs, window = 1) -> boolean` (RFC 6238, SHA-1, 6 digits, 30 seconds). Admin routes under `/api/admin/*` require `role='admin'` and a session that passed TOTP in the last 12 hours: `GET /users`, `GET /jobs`, `POST /users/:id/credits` (writes an `admin` ledger row with a reason text), `GET /reports`, `GET /stats` (users, jobs per day, failures, Claude cost estimate).

- [ ] **Step 1: Failing tests:** `totpCode` matches the RFC 6238 test vector for time 59 (`94287082` for 8 digits; use the 6-digit tail `287082`); customer role gets 403 on every admin route; admin without TOTP gets 403; adjusting credits writes one ledger row and keeps `users.credits` equal to the ledger sum.
- [ ] **Steps 2 to 5:** run, implement, run, commit.

### Task 11: Retention, account deletion, backups

**Files:** Create `saas/src/retention.mjs`, `saas/scripts/backup-db.sh`, `saas/scripts/purge.mjs`; Test `saas/test/retention.test.mjs`.

**Interfaces:** `purgeExpired(db, storage, now) -> { photos, videos }` (photos older than 30 days, videos older than 90 days, removes from storage and clears the key in `jobs`); `deleteAccount(db, storage, userId)` (removes all files and personal data; keeps anonymous ledger totals for accounting); `exportData(db, userId) -> object`. `backup-db.sh` runs `pg_dump`, compresses, and copies off the server to a location named in `BACKUP_TARGET` (owner chooses; documented in Task 12).

- [ ] **Step 1: Failing tests:** with an injected `now`, a 31-day-old photo is removed and a 31-day-old video stays; `deleteAccount` leaves no file under the user's storage prefix and no row with the email; `exportData` contains only that user's rows.
- [ ] **Steps 2 to 5:** run, implement, run, commit.

### Task 12: Deployment and owner guide

**Files:** Create `deploy/saas.service`, `deploy/saas-worker.service`, `deploy/saas.env.example`, `deploy/purge.timer`, `deploy/backup.timer`, `docs/SAAS.md` (Greek, step by step for someone who has never deployed); Modify `deploy/install-server.sh` (install Postgres, create database, install both services).

- [ ] **Step 1:** `saas.service` runs as user `studio` (no root), listens on `127.0.0.1` only; the worker runs as a separate user with write access only to its own work folder and no access to the web app's env file; firewall stays SSH-only; public access only through the Cloudflare Tunnel (customers do NOT go through Cloudflare Access).
- [ ] **Step 2:** `docs/SAAS.md` covers: Stripe products and webhook URL, Resend domain verification, the env file, first admin creation (`node saas/scripts/make-admin.mjs <email>` prints a TOTP secret once), backup target, and a rollback section.
- [ ] **Step 3: Verify on the real server** (owner buys the VPS): `systemctl status` for both services, `curl https://<host>/api/me` returns 401 JSON, Postgres not reachable from outside.
- [ ] **Step 4: Commit.**

### Task 13: End-to-end acceptance in Stripe test mode

**Files:** Create `saas/test/e2e.checklist.md` (manual) and `saas/scripts/smoke.mjs`.

- [ ] **Step 1:** `smoke.mjs <baseUrl>` signs up a throwaway customer, simulates the Stripe test-mode checkout using the Stripe CLI event trigger, uploads a sample photo, polls until `done`, downloads the mp4, and checks it is a playable video of the requested length with `ffprobe`.
- [ ] **Step 2:** Run it against the real server, then walk the checklist by hand: payment failure (Stripe test card `4000000000000341`), cancel, account delete, a second customer cannot see the first customer's files, a stuck job is retried after killing the worker, a photo that makes Claude's plan invalid ends in `failed` with credits refunded.
- [ ] **Step 3:** Report results to the owner; live Stripe keys are added by the owner only after this passes.

---

## Self-Review

- **Spec coverage:** sign-up/login (2), subscription and credits with expiry (3, 8), quote before generation (4, 9), upload safety (5), queue and worker (6, 7), admin (10), retention, deletion, export, backups (11), deploy and owner guide (12), Phase 0 gate (0), test-mode acceptance (13). Non-goals (AI model hub, motion design, story videos, bunny.net, mobile, API) have no tasks, as the spec requires.
- **Types:** `Db`, `Storage`, `Job` statuses, `reserve`/`refund`, `quote`, `claimNext` names are the same in every task that uses them.
- **Proportion:** one task per spec subsystem; code bodies are left to the implementer.
