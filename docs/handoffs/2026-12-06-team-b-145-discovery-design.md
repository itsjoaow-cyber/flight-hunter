# Discovery engine design, Stage 1 (2026-12-06, Team B, issue #145)

- **Problem:** Phase 2 needs international exceptional-deal discovery: Travelpayouts cached data, price history and capped SerpApi verification, opt-in and off by default.
- **Change:** design document only: `docs/discovery-engine.md`. No code, migration, env or workflow change.
- **Decisions/assumptions:**
  - The doc lives in `docs/`, because `docs/design/` holds the Concept C references.
  - Background verification is one SerpApi search per candidate. It never prefetches a seller handoff, because handoffs have a 2-minute TTL and are checkout-classified.
  - The engine gets a new `background` ledger purpose that holds back the checkout reserve plus 50% headroom. Discovery counters reuse `provider_budget_reserve`.
  - Only nonstop fares can be called exceptional (connection protection is unknown on Travelpayouts).
  - The engine never reads users' `price_observations`.
  - GitHub Actions is the recommended scheduler, guarded by a repository variable that is unset.
- **Commands run (actual results):**
  - Two docs fetched (results in the doc): https://travelpayouts.github.io/slate/ and https://serpapi.com/pricing, plus the SerpApi Google Flights API page.
  - support.travelpayouts.com returned 403.
  - No npm, provider or Supabase commands were run.
- **Not run / known gaps:**
  - Travelpayouts v3 terms and response fields (`expires_at`/`found_at`) are unverified.
  - Railway cron interval and billing are unverified.
- **Review/merge requirements:** docs-only. Do not merge until independent review of the design.
- **Next steps:** after review and owner answers to §12, implement PRs B2 to B7 in the order in §11.
