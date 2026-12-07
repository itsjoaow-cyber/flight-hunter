# NIP Hunter operations runbook

For the owner running NIP Hunter (Flight Hunter) on Windows 11 who wants to start it once and then mostly monitor it. Commands are for PowerShell unless noted. Written 2026-12-06 for issue #131. Some features named here (search caps, provider auth pause, `[provider:…]` logs, the proxy skipping `/api/health`) arrive with the Phase 1 reliability PRs. Where that applies it says "after #131 merges". `/api/health` and `HEALTH_TOKEN` themselves arrive with #134; until it merges, the health and token steps below do not apply.

## Railway deployment and backups (issue #145)

- [DEPLOY-RAILWAY.md](DEPLOY-RAILWAY.md): step-by-step owner guide for Railway + Supabase Free + Resend SMTP, the uptime monitor, spending limits, rollback and monthly cost. Prepared only; nothing has been deployed.
- [BACKUP-RECOVERY.md](BACKUP-RECOVERY.md) (arrives with Phase 2 PR C2): weekly age-encrypted Supabase backup, the daily keepalive that prevents Free-plan pausing, restore steps and the quarterly drill. On Railway, the section 4 Vercel steps are replaced by DEPLOY-RAILWAY.md, and section 7's "Supabase restore" by BACKUP-RECOVERY.md.

## 1. Prerequisites

| Item | Needed? | Notes |
|---|---|---|
| Node.js 24 LTS | **Needed** | Same major as CI. Check with `node -v`. |
| Git + a clone of the repo | **Needed** | `npm ci` installs the exact locked dependencies. |
| Supabase project (free tier) | Needed for real sign-in and shared data | Without it the app runs in demo mode: in-memory data, demo personas. |
| Supabase CLI | Optional | Only to apply migrations from your machine (`supabase db push`) or to run the pgTAP tests (those also need Docker). |
| Provider keys (SerpApi, Duffel, Travelpayouts) | Optional | With none, every fare is labelled sample data. Each key can cost money or quota: decide budgets first (section 6). |
| Vercel account | Recommended for hosting | See section 4. |

## 2. Secrets handling

- **`.env.local` is gitignored.** Put local secrets there, never in `.env.example`, code, issues, PRs or screenshots.
- **Hosted:** set secrets as host environment variables (Vercel → Project → Settings → Environment Variables) and, if a workflow ever needs them, as GitHub Actions secrets. Nothing in CI needs a secret today.
- **Never paste keys into a chat with an AI agent**, including this repo's agents. Don't paste or share `.env.local` either. It is gitignored, so keep it on your machine only.
- **Server-only secrets never get the `NEXT_PUBLIC_` prefix:** `APP_SECRET`, `HEALTH_TOKEN`, `SUPABASE_SERVICE_ROLE_KEY`, and all provider keys. `NEXT_PUBLIC_*` values are inlined into browser JavaScript at build time.
- **Build and runtime must match.** `NEXT_PUBLIC_*` values (and the CSP's Supabase origin in `next.config.ts`) are frozen when `next build` runs (`node_modules/next/dist/docs/01-app/02-guides/environment-variables.md`). After changing one, rebuild. On Vercel, redeploy.

Generate `APP_SECRET` and `HEALTH_TOKEN` (two **different** values, 64 hex characters each):

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

`HEALTH_TOKEN` must be at least 32 characters. Shorter or unset turns the detailed health view off.

## 3. Start it locally

**Demo (no credentials):**

```powershell
npm ci
npm run dev          # http://localhost:3000, demo personas and sample fares
```

**Local production build (still demo, no Supabase):**

```powershell
npm ci
npm run build
$env:ALLOW_DEMO_AUTH = "1"     # private machine only: enables demo sign-in in a production build
$env:ALLOW_DEMO_ADMIN = "1"    # optional: lets a signed-in demo user open /admin/usage
npm start                       # http://localhost:3000
```

Never set `ALLOW_DEMO_AUTH` or `ALLOW_DEMO_ADMIN` on a server reachable from the internet.

**Local production build with Supabase:** fill `.env.local` with the variables listed in README → Environment, apply all migrations (README → Supabase setup), then run `npm run build` and `npm start`.

## 4. Hosting

### Recommended: Vercel + Supabase

| Step | Needed? |
|---|---|
| Import the GitHub repo into Vercel | Needed |
| Set `APP_SECRET`, `NEXT_PUBLIC_SITE_URL` (your https origin), `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY` for Production | Needed |
| Apply all 6 migrations with `supabase db push` | Needed |
| Supabase Auth → URL configuration: add `<origin>/auth/callback` | Needed |
| `HEALTH_TOKEN` | Recommended |
| `ADMIN_EMAILS` (your email) to open `/admin/usage` | Recommended |
| Provider keys plus explicit budgets | Optional. Each one can spend money or quota. |
| Custom domain | Optional |

Why the service-role key matters on Vercel: serverless functions run as many short-lived instances. Without the key, rate limits and provider budgets are kept per instance and reset on cold starts. That makes them much weaker.

### Alternative: hosting on your Windows PC

This works for a small private audience, but uptime then depends on your PC, your power and your internet connection.

| Step | Needed? | How |
|---|---|---|
| Production build and start | Needed | `npm ci`, `npm run build`, then `npm start` (port 3000). |
| Public HTTPS without opening router ports | Needed for outside access | Cloudflare Tunnel (`cloudflared`) pointing at `http://localhost:3000`. Set `NEXT_PUBLIC_SITE_URL` to the tunnel's https hostname **before** building. Set `TRUSTED_IP_HEADER=cf-connecting-ip` so rate limits see real client IPs. |
| Restart on crash or reboot | Needed | Either NSSM (`nssm install NIPHunter` with path `npm.cmd`, arguments `start`, startup directory set to the repo, restart on exit enabled), or Task Scheduler ("At startup", "Run whether user is logged on or not", "If the task fails, restart every 1 minute"). |
| Power settings | Needed | Settings → System → Power: sleep "Never" when plugged in. Turn off hibernate on lid close if it is a laptop. Set Windows Update active hours so it does not reboot during use. |
| Supabase + service-role key | Recommended | Survives PC restarts; otherwise usage is kept in `.data/provider-usage.jsonl` on disk. |
| Second machine / failover | Optional | Not covered here. |

## 5. Monitoring

| What | How | Signal |
|---|---|---|
| **Uptime** | An external monitor (UptimeRobot, Better Stack, Vercel checks) polling the **public** `GET https://<origin>/api/health` every 1–5 minutes. HEAD works too. | 200 = `ok` or `degraded`. 503 = `unavailable`: configuration is broken, for example `APP_SECRET` missing or too short, or `NEXT_PUBLIC_SITE_URL` missing with Supabase on. Alert on non-200. The public body contains only `status` on purpose. |
| **Detailed health** | `curl.exe -s -H "Authorization: Bearer $env:HEALTH_TOKEN" https://<origin>/api/health`, run from your own machine. Never put the token in a third-party monitor URL. | Fixed-string checks (app secret, site URL, auth mode, shared store, number of providers configured, usage ledger readable) and daily/monthly budget used in percent per provider. Cached 30 s. `usage_ledger: unavailable` means the ledger read failed or took longer than 2 s. |
| **Provider usage** | `/admin/usage`, signed in with an email listed in `ADMIN_EMAILS` | Requests per provider today and this month, meters (amber at 80 %, red at 100 %), "Budget reached" badges, recent requests with credentials removed. |
| **Budgets** | Detailed health `budgets`, or `/admin/usage` | Values near 100 mean searches from that provider are about to stop until the next UTC day or month. |
| **Logs** | Vercel → Project → Logs, or the console of your NSSM / Task Scheduler process | Tags: `[rate-limit]` (shared store unavailable, falling back to per-instance limits), `[auth]` (sign-in link problems, e.g. site URL missing), `[supabase]` (database errors), `[action]`, `[booking-check]`, `provider usage:` (ledger warnings and write failures), and after #131 merges `[provider:<id>]` (provider errors, never secrets). |

## 6. Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| Searches show "budget reached", or a provider stops returning fares | That provider's daily or monthly budget is used up (`<PROVIDER>_DAILY_BUDGET` / `_MONTHLY_BUDGET`; SerpApi defaults to 20/day and 230/month, and the last 4 are kept for booking checks) | Wait for the next UTC day or month, or raise the budget env var and redeploy or restart, **after** checking what that costs with the provider. |
| One provider is skipped after errors (after #131 merges) | Its key was rejected (auth failure), so it is paused for `PROVIDER_AUTH_PAUSE_MINUTES` | Check or rotate the key (section 7). The pause expires on its own. Look for `[provider:<id>]` in the logs. |
| Everyone appears signed out, and saved items are missing | Supabase is down or unreachable. After #131 merges (Rel-Team A1) the app fails secure: it shows a signed-out state and never grants a session on an error. Before that, pages may error instead. | Check status.supabase.com and your project's dashboard. Nothing to do in the app; it recovers when Supabase does. |
| Searches refused with a rate-limit or "try again later" message | Rate limited: 20 searches/min per visitor, and after #131 merges also `SEARCH_VISITOR_DAILY_LIMIT` per visitor and `SEARCH_SITE_HOURLY_LIMIT` site-wide | Wait for the window to pass. If real users hit the limit, raise the variable deliberately. Behind a proxy or tunnel, set `TRUSTED_IP_HEADER` so all users don't share one IP. |
| `[rate-limit] shared store unavailable` in the logs | Supabase is slow or down, or the service-role key is wrong | Limits continue per instance. Site-wide spend ceilings refuse instead (fail closed). Fix Supabase or the key. |
| `/api/health` returns 503 | A configuration check failed | Use the detailed view with the token to see which one: usually `APP_SECRET` (missing or under 32 characters) or `NEXT_PUBLIC_SITE_URL` (missing in production with Supabase). Fix the env var, rebuild if it is `NEXT_PUBLIC_*`, and redeploy. |
| `/api/health` returns 200 with `degraded` | Running in a reduced mode: demo sign-in in production; sign-in unavailable (production with no Supabase and no `ALLOW_DEMO_AUTH` opt-in); `NEXT_PUBLIC_SITE_URL` not https; no service-role key; or no provider configured | Intended for a private demo. For a public site, set the missing pieces. |
| Magic-link emails point to the wrong site | `NEXT_PUBLIC_SITE_URL` was wrong **at build time** | Fix it, rebuild or redeploy, and check the Supabase Auth redirect URLs. |
| `/admin/usage` shows 404 | Your email is not in `ADMIN_EMAILS`, or you are not signed in | Add it (comma-separated) and restart or redeploy. |

## 7. Recovery

- **Restart:** Vercel: Deployments → ⋯ → Redeploy. PC: restart the NSSM service (`nssm restart NIPHunter`) or the scheduled task. Rate-limit and budget counters survive restarts only with the service-role key; otherwise they reset.
- **Rotating `APP_SECRET`:**
  - Every demo session cookie becomes invalid. Real Supabase sessions are unaffected.
  - Search results already on screen can't be saved until users search again, because their signatures no longer verify.
  - Booking handoff tokens (`checkout-selection` and `serp-return`) stop verifying, so anyone mid-booking has to restart the airline check from a fresh search.
  - Shared rate-limit keys are HMACs of the secret, so current rate-limit windows effectively reset.
  - Set the new value on every instance at once, then redeploy.
- **Rotating a provider key:** create the new key in the provider's dashboard, update the host env var, redeploy or restart, then revoke the old key. Budgets and usage history are kept: they are counted per provider id, not per key.
- **Rotating `HEALTH_TOKEN`:** generate a new one, update the env var, redeploy, and update anything that calls the detailed view.
- **"Resetting" budgets:** budgets reset by themselves at 00:00 UTC (daily) and on the 1st of the month (monthly). The shared counter in `provider_budget` re-seeds itself from `provider_usage`, so deleting counter rows does not help. Do not delete usage rows either: that falsifies the spend record. To allow more requests now, raise the budget env var deliberately.
- **Supabase restore:** use Supabase's own backups (paid plans) or re-run all migrations on a new project (`supabase db push`). Note that user data lives only in Supabase.

## 8. What can never be automated

- **Booking and payment.** NIP Hunter never books or pays. Every fare hands off to the airline or seller, where a person confirms.
- **Creating provider or hosting accounts, accepting their terms, and approving spend or plan upgrades.** These are owner decisions.
- **Magic-link clicks.** Sign-in needs a person to click the link in their own inbox.
- **Raising a budget.** It is a spend decision, never an agent's.

## 9. Known limitations (candid)

- **Price alerts are manual / on demand** ("Check now"). There is no background checker or notification channel.
- **RLS pgTAP tests** pass in #136's workflow (`.github/workflows/rls.yml`, run 47712209004, 40/40). Until #136 merges they run only on that PR; afterwards weekly and on PRs touching `supabase/**`. They cover the scenarios written in `supabase/tests/`, not every possible query.
- **The public health status is configuration-only.** It does not detect a Supabase outage or a provider outage. Use the detailed view and the logs for those.
- **The search result cache is per instance**, so the same search on two instances can make two provider requests (both counted against the budget).
- **Duffel and Travelpayouts** still need credentialed production verification (README → providers).
