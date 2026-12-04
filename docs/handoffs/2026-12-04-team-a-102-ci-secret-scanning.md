# Redacted secret scanning in CI (2026-12-04, Team A, issue #102)

- **Problem:** Required CI scanned production packages for advisories but did not scan new Git commits for credentials.
- **Change:** The required CI job now scans the pull request or push commit range with checksum-verified Gitleaks before npm runs. The scanner uses its default rules and redacts findings. Checkout no longer persists the GitHub token in the local Git configuration.
- **Verification:** Gitleaks 8.30.1 passed the latest one-commit range on main. In an isolated test repository, a synthetic GitHub-pattern token was added and removed in consecutive commits. The range scan returned exit 1, reported one redacted finding, and did not print the synthetic value. `git diff --check` passed.
- **Review and next steps:** Require independent review and green required CI on the final PR head before squash merge. Confirm GitHub secret scanning and push protection separately in repository settings.
