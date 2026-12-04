# Durable engineering decisions

This is a concise decision index, not a session log. The linked merged code, CI, audit, and provider evidence remain authoritative. Add a row only for a decision that should constrain future work; supersede rows explicitly instead of silently rewriting history.

| Date (ET) | Decision | Reason and evidence | Status |
| --- | --- | --- | --- |
| 2026-12-03 | Treat price evidence as both freshness (`current`, `observed`, `unverified`) and coverage (`all_in`, `fare_only`, `unknown`); never compare incompatible scopes. | PRs [#59](https://github.com/itsjoaow-cyber/flight-hunter/pull/59), [#66](https://github.com/itsjoaow-cyber/flight-hunter/pull/66), and [#70](https://github.com/itsjoaow-cyber/flight-hunter/pull/70). | Active |
| 2026-12-03 | Carry explicit connection protection (`protected`, `self_transfer`, `unknown`) and withhold trusted highlights when evidence is unknown or self-transfer. | PRs [#60](https://github.com/itsjoaow-cyber/flight-hunter/pull/60) and [#62](https://github.com/itsjoaow-cyber/flight-hunter/pull/62). | Active |
| 2026-12-03 | A provider or metasearch deeplink is not seller-confirmed checkout. Verification requires the exact itinerary, party, cabin, currency, terms, and a fresh supported seller recheck. | [HANDOFF](../HANDOFF.md) and [provider evidence](inventory-sources.md). | Active |
| 2026-12-03 | Use official/authorized provider APIs only. SerpApi's Google Flights engine is the documented owner-approved exception and must remain quota-capped; no unauthorized scraping or access bypass. | [AGENTS](../AGENTS.md), [provider evidence](inventory-sources.md), and [audit](AUDIT-2026-12.md). | Active |
| 2026-12-03 | Provider activation, billing, paid smoke tests, financial-account connections, and public production release require owner approval. Fixtures may test disabled contracts but may not appear as live inventory. | [Provider evidence](inventory-sources.md) and [roadmap](roadmap.md). | Active |
| 2026-12-03 | Routine reversible design improvements may proceed with rendered responsive, accessibility, and regression evidence. Major rebrands and irreversible changes require owner approval; brand/domain remain provisional. | Owner mission and [HANDOFF](../HANDOFF.md). | Active |
| 2026-12-03 | Coordinate Team A and Team B through scoped GitHub claims and separate branches; code and CI outrank summaries. | Issue [#71](https://github.com/itsjoaow-cyber/flight-hunter/issues/71) and PR [#72](https://github.com/itsjoaow-cyber/flight-hunter/pull/72). | Active |
