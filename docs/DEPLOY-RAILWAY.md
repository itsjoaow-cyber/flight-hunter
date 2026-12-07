# Deploying NIP Hunter on Railway + Supabase Free

Written 2026-12-06 for issue #145. This guide is for the owner on Windows 11 with a browser. Commands are for PowerShell.

**Nothing in this guide has been executed.** Every step marked **OWNER ACTION** is yours to do: creating accounts, accepting terms, entering payment details, deploying. Agents prepared the files. They do not run these steps.

**Automated** means it happens by itself once you have finished the owner steps.

Target cost is $6–10 a month, with $20 a month as the planning maximum (section 13). Vendor facts were checked on 2026-12-06 against the linked docs. Anything not confirmed is marked **unverified**. Check those in the browser as you go.

Related files:

| File | What it does |
|---|---|
| `railpack.json` (PR C1) | Build configuration |
| `.github/workflows/keepalive.yml` and `backup.yml` (PR C2) | Daily keepalive and weekly backup |
| [BACKUP-RECOVERY.md](BACKUP-RECOVERY.md) (PR C2) | Backup and restore steps |
| [RUNBOOK.md](RUNBOOK.md) | Day-to-day operations |

If C1 or C2 have not merged yet, wait for them before starting section 5.

## 0. Before you start

- You need a GitHub login with admin rights on `itsjoaow-cyber/flight-hunter`, a password manager, and Node.js 24 (`node -v`).
- **Decide first: do you have a domain name?**
  - Resend (the sign-in email provider) only sends from a domain you verify. Without one, you can skip section 3. Supabase's built-in email then works only for your own team's addresses, with a very low hourly limit. That is enough for a private test with just you.
  - **Two things here cost money: the Railway Hobby plan ($5 a month, section 5) and a domain, if you buy one.** Both are purchases, and both are your decision. Everything else in this guide is on free plans.

## 1. Create the Supabase project (OWNER ACTION)

1. Go to https://supabase.com and click **Start your project**. Sign in with GitHub.
2. Click **New project**.
   - Organization: your personal one, plan **Free**.
   - Name: `nip-hunter`.
   - Database password: click **Generate a password** and save it in your password manager right away.
   - Region: the one closest to you.
3. Click **Create new project**. Expected result: after about 2 minutes, the project dashboard opens.
4. Collect three values from **Project Settings → API Keys / Data API** and save them in your password manager:
   - **Project URL** (`https://<ref>.supabase.co`). This becomes `NEXT_PUBLIC_SUPABASE_URL`.
   - **Publishable key** (`sb_publishable_…`). If only legacy keys show, use the `anon` key. This becomes `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
   - **Secret key** (`sb_secret_…`), or the legacy `service_role` key. This becomes `SUPABASE_SERVICE_ROLE_KEY`. **It is server-only. Never put it in a `NEXT_PUBLIC_` variable, a chat or a screenshot.**

Free plan facts: 500 MB database, 2 active projects, no overage billing. A project pauses after a week of low activity. The daily keepalive in section 10 prevents that. Source: https://github.com/supabase/supabase/blob/master/packages/shared-data/plans.ts.

## 2. Apply the database migrations (OWNER ACTION)

Use the SQL editor. It needs nothing installed. `supabase db push` needs the Supabase CLI, which is an install that needs your approval.

1. In the Supabase dashboard, open **SQL Editor** and click **New query**.
2. For **each file below, in this exact order**:
   1. Open the file on GitHub: `https://github.com/itsjoaow-cyber/flight-hunter/blob/main/supabase/migrations/<file>`.
   2. Click **Raw** and copy all of it.
   3. Paste it into the editor and click **Run**.
   4. Expected result: "Success. No rows returned". If you get an error, stop and don't run the next file.

   The files are:
   1. `20261129000000_init.sql`
   2. `20261201000000_provider_usage.sql`
   3. `20261201000001_price_tracking.sql`
   4. `20261203000002_price_coverage.sql`
   5. `20261204000000_rate_limits.sql`
   6. `20261204000001_provider_budget.sql`
   7. Any newer files in that folder, in name order.
3. Open **Table Editor**. Expected result: tables including `provider_usage`, `rate_limits` and `provider_budget` are listed.

## 3. Resend for sign-in emails (OWNER ACTION, optional, needs a domain)

1. Go to https://resend.com and sign up. The Free plan allows 3,000 emails a month, 100 a day and 3 domains (https://resend.com/pricing).
2. Open **Domains**, click **Add Domain**, and enter your domain or a subdomain such as `mail.yourdomain.com`.
3. Add the DNS records Resend shows at your domain registrar. Wait until the domain shows **Verified**.
4. Open **API Keys**, click **Create API key**, and choose **Sending access**. Copy the key into your password manager. It is shown only once.
5. In Supabase, open **Authentication → Emails → SMTP Settings**, turn on **Enable custom SMTP**, and enter:

   | Field | Value |
   |---|---|
   | Sender email | `no-reply@<your verified domain>` |
   | Sender name | `NIP Hunter` |
   | Host | `smtp.resend.com` |
   | Port | `465` |
   | Username | `resend` |
   | Password | the Resend API key |

   Source: https://resend.com/docs/send-with-supabase-smtp. Use port 465 (implicit TLS), the port Resend's Supabase guide lists.
6. Click **Save**. Supabase then sets the email rate limit to 30 messages an hour (https://supabase.com/docs/guides/auth/auth-smtp). Keep that for a private beta. You can change it under **Authentication → Rate Limits**.

## 4. Generate the app secrets (OWNER ACTION, on your PC)

In PowerShell, run each line once. Each prints a different 64-character value:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"   # -> APP_SECRET
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"   # -> HEALTH_TOKEN
```

Optional: to keep the value off the screen, add ` | Set-Clipboard` to the end of a line. The value then goes straight to the clipboard, and you can paste it into your password manager. Do one at a time.

Save both in your password manager under these names. They must be different values. Never reuse them anywhere else.

## 5. Railway account and project (OWNER ACTION)

1. Go to https://railway.com and log in with GitHub. Read the terms and accept them only if you agree.
2. Choose the **Hobby** plan: $5 a month, which includes $5 of usage (https://docs.railway.com/pricing/plans). The Free plan sleeps idle apps, so it does not suit a public site. Entering a card is your action.
3. **Set the spending limit before deploying anything:**
   1. Open the workspace **Usage** page (https://railway.com/workspace/usage) and click **Set Usage Limits**.
   2. Under **Compute Usage**, set **Custom email alert** to `8` and **Hard limit** to `10`. The minimum hard limit is $10.
   3. Save.

   At the hard limit **Railway takes all workloads offline**, and it emails you at 75 %, 90 % and 100 % (https://docs.railway.com/pricing/cost-control). The $5 Hobby subscription counts toward usage, so your bill is the greater of $5 and actual usage. With a $10 hard limit, hosting is capped at about $10 a month (https://docs.railway.com/pricing/plans).
4. Click **New Project**, choose **Deploy from GitHub repo**, and pick `itsjoaow-cyber/flight-hunter`. If Railway asks, install its GitHub app **only for this repository**.
5. **Stop the first build before it finishes.** It will fail its healthcheck anyway, because the variables are not set yet. Go straight to section 6, then redeploy.

## 6. Railway service settings (OWNER ACTION)

Open the service and go to **Settings**.

| Setting | Value | Why |
|---|---|---|
| Source → Branch | `main` | Deploys merged code only |
| Source → **Wait for CI** | On | Railway waits for the GitHub Actions runs on the commit, and skips the deploy if any fails (https://docs.railway.com/deployments/github-autodeploys) |
| Build → Builder | Railpack (default) | Reads `railpack.json`: Node 24, start `npm run start` |
| Build → Custom Build Command | leave empty (Railpack runs `npm run build`) | |
| Deploy → Custom Start Command | leave empty (`railpack.json` sets it) | `next start` reads Railway's `PORT` |
| Deploy → Healthcheck Path | `/api/health` | Returns 503 on a bad configuration, so a broken deploy never goes live |
| Deploy → Healthcheck Timeout | `120` | Seconds. The default is 300. |
| Deploy → Restart Policy | **On Failure**, max retries `10` | |
| Deploy → Replicas | `1` | The search cache is per instance |
| Networking → Public Networking | **Generate Domain** | Gives you `https://<name>.up.railway.app`. This is your **origin**. |

These are dashboard settings, not a `railway.json`. Railway's config file is deprecated, and new services cannot use it (https://docs.railway.com/config-as-code).

## 7. Railway variables (OWNER ACTION)

Open the service, go to **Variables**, and use **New Variable** or **Raw Editor**. Railway passes these to the build and to the running app. Values that start with `NEXT_PUBLIC_` must be set **before** the build that should use them. After you change one, redeploy.

| Variable | Required? | Value |
|---|---|---|
| `APP_SECRET` | **Required** | From section 4 |
| `HEALTH_TOKEN` | **Required** (keepalive) | From section 4 |
| `NEXT_PUBLIC_SITE_URL` | **Required** | Your origin, e.g. `https://<name>.up.railway.app`, with no trailing slash |
| `NEXT_PUBLIC_SUPABASE_URL` | **Required** | Section 1 |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | **Required** | Section 1 |
| `SUPABASE_SERVICE_ROLE_KEY` | **Required** | Section 1. Shared budgets and rate limits, and the keepalive, need it. |
| `ADMIN_EMAILS` | Recommended | Your email, for `/admin/usage` |
| `RAILPACK_NODE_VERSION` | **Required** | `24`. The same Node major as CI. This variable has top priority in Railpack. Without it, `engines >=20.9.0` could resolve to a newer major. |
| `RAILPACK_NODE_NPM_INSTALL` | Recommended | `npm ci`. Exact locked dependencies (Railpack defaults to `npm install`). |
| `TRUSTED_IP_HEADER` | Recommended | `x-real-ip`. Railway's edge sends the client IP in `X-Real-IP` (https://docs.railway.com/networking/public-networking/specs-and-limits). Whether the edge overwrites a value a client sends is **unverified**. |
| `SERPAPI_API_KEY`, `DUFFEL_ACCESS_TOKEN`, `TRAVELPAYOUTS_TOKEN`, `TRAVELPAYOUTS_MARKER` | **Leave unset for the first deploy** | Adding any of them is a separate owner decision (section 11) |
| `ALLOW_DEMO_AUTH`, `ALLOW_DEMO_ADMIN` | **Never set on Railway** | Private local use only |

Then open **Deployments** and click **Deploy** (or ⌘K / Ctrl+K → "Deploy Latest Commit"). Expected result:

- The build log shows Node `24.x` and `npm ci`.
- The healthcheck passes and the deployment shows **Active**.
- If the log shows a Node version other than 24, check that `RAILPACK_NODE_VERSION` is exactly `24`, then redeploy. That variable takes priority over everything else (https://github.com/railwayapp/railpack/blob/main/docs/src/content/docs/languages/node.md).

## 8. Supabase auth URLs (OWNER ACTION)

In Supabase, open **Authentication → URL Configuration**:

1. **Site URL**: your origin.
2. **Redirect URLs**: click **Add URL** and enter `<origin>/auth/callback`. For example: `https://<name>.up.railway.app/auth/callback`.
3. Save.

## 9. Uptime monitor (OWNER ACTION)

1. Go to https://uptimerobot.com and sign up for the Free plan: 50 monitors, 5-minute checks, commercial use allowed (https://uptimerobot.com/pricing/).
2. Click **New monitor** and set:
   - Type: **HTTP(s)**
   - URL: `<origin>/api/health`
   - Interval: **5 minutes**
   - Alert: your email
3. Save. Expected result: the monitor shows **Up** within 5 minutes.

Use the **public** URL with no token. Never put `HEALTH_TOKEN` into a third-party monitor. This monitor does not keep Supabase awake (section 10 does).

## 10. GitHub Actions secrets for keepalive and backup (OWNER ACTION)

Go to github.com/itsjoaow-cyber/flight-hunter → **Settings → Secrets and variables → Actions**.

| Kind | Name | Value | Used by |
|---|---|---|---|
| Secret | `APP_URL` | Your origin (`https://…`) | keepalive |
| Secret | `HEALTH_TOKEN` | Same value as on Railway | keepalive |
| Secret | `SUPABASE_DB_URL` | Session pooler URI ([BACKUP-RECOVERY.md](BACKUP-RECOVERY.md) §4.3) | backup |
| Variable | `BACKUP_AGE_RECIPIENT` | Your `age1…` public key ([BACKUP-RECOVERY.md](BACKUP-RECOVERY.md) §4.2) | backup |

Then run each workflow once by hand: **Actions → Keepalive → Run workflow**, then **Actions → Encrypted backup → Run workflow**. Expected results:

- Keepalive: `HTTP status: 200` and `Supabase usage ledger: readable`.
- Backup: a `nip-hunter-db-backup` artifact.

After that they run by themselves (**automated**): keepalive daily, backup weekly. Neither prints secrets or response bodies, and neither ever starts a flight search.

In a public repo, GitHub **automatically disables scheduled workflows after 60 days with no repository activity** (https://docs.github.com/en/actions/managing-workflow-runs-and-deployments/managing-workflow-runs/disabling-and-enabling-a-workflow). GitHub emails you when it does. Without the keepalive, Supabase can pause a week later. To re-enable: Actions → the workflow → **Enable workflow**. If the repo will be quiet for two months, push any small commit before then.

## 11. First smoke test (OWNER ACTION)

Do this with demo mode off, which is automatic once the Supabase variables are set, and with **no provider keys**.

1. Open `<origin>`. Expected result: the home page loads, and any fares are labelled as sample data.
2. Open `<origin>/api/health`. Expected result: `{"status":"degraded"}`, which is normal with no provider configured, or `ok`. A 503 means a required variable is wrong. See [RUNBOOK.md](RUNBOOK.md) §6.
3. Sign in with your email. Expected result: a magic-link email arrives, and clicking it signs you in at your origin. If the link points elsewhere, `NEXT_PUBLIC_SITE_URL` was wrong at build time. Fix it and redeploy.
4. Open `<origin>/admin/usage`. Expected result: the page loads for the `ADMIN_EMAILS` address.
5. **Only if you decide to enable a provider later:** add its key together with small budgets first, then redeploy. For example:
   - `SERPAPI_DAILY_BUDGET=5`, `SERPAPI_MONTHLY_BUDGET=50`. The SerpApi free plan stops on its own at 250 a month.
   - `SEARCH_SITE_HOURLY_LIMIT=4`.

   Run one search and check `/admin/usage`. **Enabling providers, unattended searches or paid plans is not part of this preparation.**

## 12. Rollback drill (OWNER ACTION, once after the first good deploy)

1. **Railway rollback (fast):**
   1. Open **Deployments**, click ⋯ on the previous successful deployment, choose **Rollback**, and confirm. This restores both the image and the variables (https://docs.railway.com/deployments/deployment-actions).
   2. Check that `<origin>/api/health` returns 200.
   3. Then roll forward again the same way.
2. **Git revert (durable):**
   1. A Railway rollback is undone by the next push to `main`. To keep a fix, an agent or you runs `git revert <bad merge commit>` on a new branch and opens a PR.
   2. After green CI and review, merge it. Railway then deploys it (**automated**).
3. **Stop all deploys in an emergency:** go to Settings → Source and click **Disable** for automatic deployments.
4. **Database changes are not rolled back** by either path. Use [BACKUP-RECOVERY.md](BACKUP-RECOVERY.md).

## 13. Monthly cost

| Item | Expected | Notes |
|---|---|---|
| Railway Hobby | $5 minimum (the subscription counts toward usage: you pay the greater of $5 and actual usage) | One small always-on Next.js service. The hard limit caps it at about **$10**. |
| Railway usage above the included $5 | $0–5 (**unverified estimate**) | Depends on RAM and CPU. Check **Usage** after the first week. |
| Supabase Free | $0 | No overage: limits are enforced instead |
| Resend Free | $0 | 3,000 emails a month, 100 a day |
| UptimeRobot Free | $0 | |
| GitHub Actions | $0 | Free for public repositories (**unverified** for this account) |
| Custom domain (optional) | about $1 a month if bought yearly (**unverified**, registrar pricing) | Railway's docs list no fee for custom domains. Hobby allows 2 per service. |
| Provider APIs | $0 | Free plans only. Paid activation is not authorized. |
| **Total** | **about $5–10 a month** | The Railway hard limit caps hosting at $10. The $20 planning maximum leaves room for a domain plus one paid upgrade, if you ever choose one. |

## 14. Custom domain (OWNER ACTION, optional)

1. In the Railway service, go to **Settings → Public Networking → + Custom Domain** and enter the domain.
2. Add **both** records Railway shows, the `CNAME` and the `TXT`, at your registrar. Without the TXT record the domain returns 404 (https://docs.railway.com/networking/domains/working-with-domains).
3. Once it shows a green check, set `NEXT_PUBLIC_SITE_URL` to the new origin and **redeploy**.
4. Update the Supabase Site URL and redirect URL (section 8), the UptimeRobot URL, and the GitHub secret `APP_URL`.
