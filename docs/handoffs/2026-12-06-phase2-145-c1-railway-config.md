# Railway build config and Node pin (2026-12-06, Phase 2 Team C, issue #145, PR C1)

- **Problem:** #145 asks for Railway deployment prep. The repo had no Railway build configuration and no declared Node engine.
- **Change:**
  - New `railpack.json`. It pins Node 24 for the Railpack build (the same major as CI) and sets the start command to `npm run start`.
  - `package.json` gets `"engines": { "node": ">=20.9.0" }`, the same requirement as `node_modules/next/package.json` (Next 16.4.6). Nothing else in `package.json` changed.
- **Nothing is deployed and no account is created.** These files do nothing until the owner connects the repo to a Railway service.

## Decision: `railpack.json`, not `railway.json`

The brief asked for `railway.json` / `railway.toml`. Railway's docs now say:

> **Config as Code is deprecated.** Existing `railway.json` / `railway.toml` files continue to work for services that already use them until **2027-01-01** (hard cutoff). New services cannot opt into Config as Code.

Sources: https://docs.railway.com/config-as-code and https://docs.railway.com/config-as-code/reference (read 2026-12-06 via Context7). So a `railway.json` would be ignored by a new service, and its support ends in 25 days anyway. The replacement is Railway "Infrastructure as Code" (`.railway/railway.ts`, https://docs.railway.com/infrastructure-as-code). It needs the `railway` npm package and the Railway CLI to plan and apply, and an import of an uninstalled package would also break `tsc`. Installing packages is not authorized, so I did not add it.

What is committed instead:

- **`railpack.json`** (https://github.com/railwayapp/railpack/blob/main/docs/src/content/docs/config/file.mdx). This is the config file of Railpack, Railway's default builder, and it is not deprecated. Railpack reads it from the repo root. `packages.node` pins Node, and `deploy.startCommand` sets the start command. Build stays Railpack's Node default, `npm run build`.
- **Everything else goes in the Railway dashboard,** set once by the owner (exact clicks are in `docs/DEPLOY-RAILWAY.md`, PR C3):
  - Healthcheck path `/api/health`, timeout 120 s. Railway's default is 300 s (https://docs.railway.com/deployments/healthchecks).
  - Restart policy On Failure, max retries 10.
  - Replicas 1.
  - **Required** service variable `RAILPACK_NODE_VERSION=24`. See "Node 24" below.
  - Service variable `RAILPACK_NODE_NPM_INSTALL=npm ci`. Railpack defaults to `npm install`, and this variable opts into `npm ci` (https://github.com/railwayapp/railpack/blob/main/docs/src/content/docs/config/recommendations.md).

## Why these settings

- **`npm run start` honors `$PORT`.** Railway's troubleshooting page says Next needs `next start --port ${PORT-3000}`. Our installed CLI already reads `PORT`: `node_modules/next/dist/bin/next` defines the `start` command's `-p, --port` option with `.default(3000).env('PORT')`, and the hostname defaults to `0.0.0.0`. No script change is needed.
- **Healthcheck `/api/health`.** The public view checks configuration only and makes no DB or provider call. It returns 503 when `APP_SECRET` is missing or short, or when `NEXT_PUBLIC_SITE_URL` is missing with Supabase on, so a misconfigured deploy fails its healthcheck and never goes live. `src/proxy.ts` excludes `api/health` from the proxy matcher, so Supabase being down cannot fail a deploy. Railway probes from host `healthcheck.railway.app`. The app has no host allowlist, so nothing needs changing.
- **One replica.** The search result cache is per instance (RUNBOOK §9). Budgets and rate limits are shared through Supabase only when `SUPABASE_SERVICE_ROLE_KEY` is set.
- **Node 24 via `railpack.json`.** Railpack's own precedence list (https://github.com/railwayapp/railpack/blob/main/docs/src/content/docs/languages/node.md) is: `RAILPACK_NODE_VERSION` env, then `devEngines.runtime`, then `engines.node`, then `.nvmrc`, then the default `lts`. The docs do not say where `railpack.json` `packages.node` falls in that order (**unverified**). An open range `>=20.9.0` alone could resolve to a newer non-LTS major. So `RAILPACK_NODE_VERSION=24` is a **required** Railway service variable (changed after independent review of #149). It is documented as highest priority, so Node 24 no longer depends on the undocumented `packages.node` precedence. `packages.node` stays in `railpack.json` as a second pin for local `railpack` builds. The first build log should show Node 24.x.

## GitHub autodeploy and Wait for CI

- Connect the repo with branch `main`. Railway deploys every push to `main` (https://docs.railway.com/deployments/github-autodeploys).
- **Wait for CI.** The toggle appears only if a workflow runs `on: push: branches: [main]`. `ci.yml` does. When it is on, a deployment waits in `WAITING` until every GitHub Actions run on the commit finishes:
  - a failed workflow skips the deploy;
  - a skipped or neutral workflow never blocks;
  - a cancelled run blocks only if no other workflow on that commit succeeded;
  - after 2 hours the deploy is skipped.

  `keepalive.yml` and `backup.yml` (PR C2) run only on schedule or manual dispatch, never on push, so they never gate a deploy. `rls.yml` runs only on PRs and on a schedule.
- To stop deploys, open Settings → Source and click **Disable** for automatic deployments. To deploy the latest commit by hand, open the Command Palette and choose "Deploy Latest Commit".

## Rollback

1. **Fast path (Railway):**
   - Open Deployments, click ⋯ on the last good deployment, choose Rollback, then confirm.
   - This restores both the image and the variables (https://docs.railway.com/deployments/deployment-actions).
   - Deployments older than the plan's image retention cannot be rolled back.
2. **Durable path (git):**
   - Run `git revert <bad-merge-sha>` on a branch and open a PR. After green CI and review, merge it, and autodeploy ships the revert.
   - Do this after a Railway rollback too. Otherwise the next push to `main` redeploys the bad code.
3. **Supabase migrations are not rolled back by either path.** Migrations here are additive. A destructive migration needs its own restore plan (`docs/BACKUP-RECOVERY.md`, PR C2).

## Spending safeguards

| Layer | Control | Source |
|---|---|---|
| Railway | Workspace → Usage → **Set Usage Limits**, Compute Usage: **Custom email alert $8**, **Hard limit $10**. The minimum hard limit is $10. At the hard limit **all workloads are taken offline**, with emails at 75 %, 90 % and 100 %. | https://docs.railway.com/pricing/cost-control |
| Railway plan | Hobby is $5/month, and the subscription counts toward usage: the bill is the greater of $5 and actual usage. With the $10 hard limit, hosting is capped at about $10. Free plan services sleep when idle. | https://docs.railway.com/pricing/plans |
| App | Per-provider budgets (`<PROVIDER>_DAILY_BUDGET` / `_MONTHLY_BUDGET`, with defaults even when unset), `SEARCH_VISITOR_DAILY_LIMIT`, `SEARCH_SITE_HOURLY_LIMIT` | `.env.example` |
| SerpApi | The free plan stops at 250 searches/month. With no paid plan it cannot overbill. | `.env.example`, `docs/inventory-sources.md` |
| Supabase Free | No overage billing. Limits are enforced instead (500 MB DB, 5 GB egress, pause after a week of low activity). | https://github.com/supabase/supabase/blob/master/packages/shared-data/plans.ts |

- **Commands run (actual results):** see the PR body (lint, `npx vitest run`, JSON parse of `railpack.json` and `package.json`).
- **Not run / known gaps:**
  - No Railway build was run (no account, and none authorized).
  - `npm ci` with the new `engines` field was not run locally, because `node_modules` is shared. CI's `npm ci` on this PR is the check. `npm ci` does not compare `engines` with the lockfile.
- **Review/merge requirements:** green CI on the exact head and independent review. Independent of C2 and C3.
- **Next steps:** owner follows `docs/DEPLOY-RAILWAY.md` (PR C3). After the first build, confirm the build log shows Node 24.x and `npm ci`.
