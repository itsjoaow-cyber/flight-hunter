# NIP Hunter backup and recovery (Supabase Free)

Written 2026-12-06 for issue #145. This is for the owner on Windows 11, and PowerShell commands are marked as such. Steps marked **OWNER ACTION** need you. Nothing here has been run against a real project yet, because no project exists.

## 1. Why this exists

- **Supabase Free has no downloadable daily backups.** Pro and higher keep daily backups. For Free, Supabase recommends regular `supabase db dump` exports kept off-site (https://supabase.com/docs/guides/platform/backups).
- **A Free project is paused after a week of low database activity.** It can be resumed from the dashboard for up to 1 year (https://supabase.com/docs/guides/platform/free-project-pausing). A pause is not data loss. But deleting the project, a bad migration or a mistaken `delete` is, and those are what these backups are for.
- **The repository is public.** GitHub Actions artifacts of a public repository can be downloaded by other GitHub users. For that reason the workflow encrypts before uploading and never prints dump output.

## 2. What is backed up

`.github/workflows/backup.yml` runs weekly (Sunday 06:23 UTC) and on demand (Actions → Encrypted backup → Run workflow). It produces one file, `nip-hunter-db-<UTC timestamp>.tar.gz.age`, containing:

| File | Contents | Supabase CLI command |
|---|---|---|
| `roles.sql` | Custom database roles | `supabase db dump --role-only` |
| `schema.sql` | Your schemas (`public`: tables, RLS policies, functions). Supabase-managed schemas such as `auth` and `storage` are excluded. | `supabase db dump` |
| `data.sql` | All rows, as `COPY`. Includes `auth.users`, so it holds **user emails**. | `supabase db dump --data-only --use-copy -x storage.buckets_vectors -x storage.vector_indexes` (those two Supabase-managed tables can't be restored: "permission denied" would roll back the whole restore) |

- **Not backed up:**
  - Auth settings (redirect URLs, SMTP, rate limits). Section 6 lists them so they can be re-entered.
  - Storage files. The app uses none.
  - Railway variables and API keys. They live in Railway and your password manager.
- **Encryption:** the archive is encrypted with [age](https://github.com/FiloSottile/age) to your public key. Only your private key can decrypt it. The artifact is kept 14 days, so at most 2 weekly backups exist at a time. For longer retention, download a copy monthly (section 5).
- **Inert until configured:**
  - With no `SUPABASE_DB_URL` secret, the job succeeds with a "Backup skipped" notice and does nothing.
  - With the secret set but no valid `BACKUP_AGE_RECIPIENT` variable, the job **fails before dumping** (fail closed).

## 3. RPO and RTO (honest estimates)

| | Estimate | Why |
|---|---|---|
| **RPO** (data you can lose) | Up to **7 days**. Less if you run the workflow by hand before risky changes. | Weekly schedule. GitHub can also delay scheduled runs, and it **disables scheduled workflows in a public repo after 60 days with no repository activity** (https://docs.github.com/en/actions/managing-workflow-runs-and-deployments/managing-workflow-runs/disabling-and-enabling-a-workflow). |
| **RTO** (time to be back up) | **1–2 hours** once the tools from section 4 are installed. First time: half a day. | Creating a project takes a few minutes, the restore minutes, and re-entering Auth settings and Railway variables plus a redeploy most of the rest. Data size is small (Free caps the DB at 500 MB). |

What is lost in a restore is mostly provider usage history and saved searches and alerts from the last week. Budgets re-seed themselves from `provider_usage`.

## 4. One-time setup

### 4.1 Tools (OWNER ACTION, requires owner approval to install)

Windows has no built-in tool that makes age keys. These are the official packages. Install them only if you approve:

```powershell
winget install --id FiloSottile.age          # age + age-keygen (encrypt/decrypt); https://github.com/FiloSottile/age
winget install --id PostgreSQL.PostgreSQL.17  # psql, used only for a restore (installs the full PostgreSQL package)
```

Open a **new** PowerShell window afterwards, then check with `age --version` and `psql --version`. If `psql` is not found, it is in `C:\Program Files\PostgreSQL\17\bin`. **Unverified:** the PostgreSQL winget id. Run `winget search PostgreSQL` and pick the latest version from "PostgreSQL" (publisher PostgreSQL Global Development Group).

### 4.2 Create the key pair (OWNER ACTION)

```powershell
New-Item -ItemType Directory -Force "$env:USERPROFILE\nip-backup-key" | Out-Null
age-keygen -o "$env:USERPROFILE\nip-backup-key\nip-hunter-backup.agekey"
```

The command prints `Public key: age1...`. That line is the **recipient**. It is safe to share.

The `.agekey` file is the **private key**:

- Keep it **outside the repo**. Put a copy in your password manager (as a secure note) or on an offline USB drive.
- If you lose it, every backup is unreadable.
- If it leaks, anyone holding a downloaded artifact can read user emails. In that case, make a new key and replace the variable.

Use the default key type that `age-keygen` makes (`age1` plus 58 characters). The workflow checks that exact format, and the runner's age (from Ubuntu) may not understand newer post-quantum keys.

### 4.3 Get the database URL (OWNER ACTION)

1. In the Supabase dashboard, open your project and click **Connect**.
2. Choose **Session pooler** (port 5432). The direct connection is IPv6-only unless you pay for the IPv4 add-on, and GitHub's runners use IPv4 (https://supabase.com/docs/guides/database/connecting-to-postgres).
3. Copy the URI and replace `[YOUR-PASSWORD]` with the database password. If you don't have it: Project Settings → Database → Reset database password.

### 4.4 Add them to GitHub (OWNER ACTION)

Go to github.com/itsjoaow-cyber/flight-hunter → **Settings → Secrets and variables → Actions**.

- **Secrets** tab → New repository secret → Name `SUPABASE_DB_URL`, Value: the URI from 4.3.
- **Variables** tab → New repository variable → Name `BACKUP_AGE_RECIPIENT`, Value: the `age1...` public key.

Then open Actions → **Encrypted backup** → **Run workflow**. Expected result: green, with log lines `Dumped roles`, `Dumped schema`, `Dumped data` and `Encrypted archive: … bytes`, plus an artifact named `nip-hunter-db-backup`. If a dump fails, the log withholds the CLI output on purpose. Run section 7 locally to see the error.

## 5. Decrypt a backup (OWNER ACTION)

1. Download the artifact: Actions → the run → Artifacts → `nip-hunter-db-backup`. You get a `.zip` that contains the `.age` file.
2. Decrypt and unpack. Do this in a folder **outside the repo**, because the result is plaintext with user emails:

```powershell
$work = "$env:USERPROFILE\nip-restore"; New-Item -ItemType Directory -Force $work | Out-Null; Set-Location $work
Expand-Archive "$env:USERPROFILE\Downloads\nip-hunter-db-backup.zip" -DestinationPath . -Force
$file = (Get-ChildItem *.tar.gz.age | Sort-Object Name | Select-Object -Last 1).FullName
age -d -i "$env:USERPROFILE\nip-backup-key\nip-hunter-backup.agekey" -o backup.tar.gz $file
tar -xzf backup.tar.gz     # tar ships with Windows 11 -> roles.sql, schema.sql, data.sql
```

3. When you are finished, delete the plaintext: `Remove-Item roles.sql, schema.sql, data.sql, backup.tar.gz`.

## 6. Restore into a fresh Supabase project (OWNER ACTION)

This follows Supabase's documented CLI restore (https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore).

1. Create a new Free project (the Free limit is 2 active projects). Save its database password.
2. Get its **Session pooler** URI (section 4.3).
3. Restore, in the folder from section 5:

```powershell
$env:PGURI = "<new project's session pooler URI>"
psql --single-transaction --variable ON_ERROR_STOP=1 --file roles.sql --file schema.sql --command "SET session_replication_role = replica" --file data.sql --dbname $env:PGURI
Remove-Item Env:PGURI
```

   Expected result: it ends with `COMMIT` and no `ERROR`. On any error nothing is applied, because the restore runs as a single transaction. Read the error and fix it before retrying.

4. Re-enter the settings that are not in the dump:
   - Authentication → URL Configuration: Site URL and `<origin>/auth/callback`.
   - Authentication → Emails → SMTP Settings: the Resend values.
   - Authentication → Rate Limits.

   The exact values are in `docs/DEPLOY-RAILWAY.md`.
5. Copy the new project's URL, publishable key and service-role key into Railway's variables: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` and `SUPABASE_SERVICE_ROLE_KEY`. Then **redeploy**, because `NEXT_PUBLIC_*` values are fixed at build time.
6. Update the GitHub secret `SUPABASE_DB_URL` to the new project.
7. Check the result:
   - `/api/health` returns 200.
   - The detailed view shows `usage_ledger: readable`.
   - You can sign in with a magic link.
   - `/admin/usage` shows last week's history.

**Fallback if the restore fails:** apply the migrations to the new project (README → Supabase setup), then load only `data.sql`. Use the same `psql` line without `--file roles.sql --file schema.sql`.

## 7. Manual backup alternative

- **Before a risky change:** run the workflow by hand (Actions → Encrypted backup → Run workflow).
- **From your PC:** this needs the Supabase CLI and Docker Desktop, both installs that need your approval. Work in a folder **outside the repo**, then:

  ```powershell
  $env:PGURI = "<production Session pooler URI, section 4.3>"
  npx supabase db dump --db-url "$env:PGURI" -f roles.sql --role-only
  npx supabase db dump --db-url "$env:PGURI" -f schema.sql
  npx supabase db dump --db-url "$env:PGURI" -f data.sql --data-only --use-copy -x "storage.buckets_vectors" -x "storage.vector_indexes"
  Remove-Item Env:PGURI
  tar -czf backup.tar.gz roles.sql schema.sql data.sql
  age -r "<your age1... public key>" -o backup.tar.gz.age backup.tar.gz
  Remove-Item roles.sql, schema.sql, data.sql, backup.tar.gz
  ```

  `--db-url` works on CLI v3 (the workflow pins 3.5.0). It is deprecated in favour of `--remote` and removed in CLI v4, so on v4 write `--remote "$env:PGURI"` instead (https://github.com/supabase/cli/blob/develop/apps/cli/docs/supabase/db/dump.md).
- **Paused project past its restore window:** Supabase lets you download a backup of a paused project from the dashboard (https://supabase.com/docs/guides/local-development/restoring-downloaded-backup).
- **Not available on Free:** dashboard daily backups and Point-in-Time Recovery.

## 8. Quarterly restore drill (OWNER ACTION, about 1 hour, January / April / July / October)

1. Run the backup workflow by hand and download the artifact.
2. Decrypt it (section 5).
3. Restore into a **temporary second Free project** (section 6, steps 1–3 only).
4. In its SQL editor, compare row counts with production: `select count(*) from provider_usage;` and do the same for 2–3 more tables.
5. Delete the temporary project (Project Settings → General → Delete project), then delete the local plaintext.
6. Note the date, the time it took and any problems in a new handoff file or issue comment. If something broke, fix this document.

## 9. Keepalive (prevents pausing)

`.github/workflows/keepalive.yml` calls the **detailed** `/api/health` once a day with `HEALTH_TOKEN`.

- **Why it keeps Supabase awake:** that view reads the `provider_usage` table through Supabase when the server has `SUPABASE_SERVICE_ROLE_KEY`, which is real database activity (`src/lib/health/respond.ts` → `src/lib/usage/ledger.ts`).
- **What it checks:**
  - It fails if the server lacks the service-role key, because the read would not reach Supabase.
  - It fails if the ledger read fails.
  - It prints only the HTTP status and fixed messages, never the response body.
- **The public `/api/health` that UptimeRobot calls does not query Supabase.** It does not prevent pausing.
- **It needs the secrets `APP_URL` (the https origin) and `HEALTH_TOKEN`.** Without them it skips, with a notice.
- **GitHub turns it off after 60 days without repository activity.** In a public repo, scheduled workflows (keepalive **and** backup) are disabled automatically when nothing has happened in the repository for 60 days (https://docs.github.com/en/actions/managing-workflow-runs-and-deployments/managing-workflow-runs/disabling-and-enabling-a-workflow). GitHub emails you when it happens. To re-enable: Actions → the workflow → **Enable workflow**. If the repo will be quiet for two months, push any small commit before then.

Supabase says a few requests a day is "usually enough", with no guarantee. Supabase emails you about a week before any pause, so read those emails.
