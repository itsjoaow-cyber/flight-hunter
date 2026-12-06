# Concept C — mandatory master reference

Project: NIP Hunter. Owner-approved source: https://www.figma.com/design/GuTB1LYn1l0VrOsF0qxTqE . Frame IDs and dimensions checked against live Figma metadata on 2026-12-06. Original screenshot archive PR #110, pinned commit `15b03ecb0ac48bc0d34723262c1ef29cc6a50319`; five PNG signatures and blob identities verified. Images are visual targets, not assets to embed in the app. No repeated Figma requests are necessary. Fetch the pinned commit if the archive is not on main yet.

| Frame | Node | Dimensions | Original PNG | Git blob SHA |
|---|---|---|---|---|
| Desktop home | 2:2 | 1440×1024 | [desktop.png](https://github.com/itsjoaow-cyber/flight-hunter/blob/15b03ecb0ac48bc0d34723262c1ef29cc6a50319/docs/design/concept-c/references/desktop.png) | `e8cd35beaa3731f30091c3ac8a3bef04856320dc` |
| Components | 2:147 | 1440×360 | [components.png](https://github.com/itsjoaow-cyber/flight-hunter/blob/15b03ecb0ac48bc0d34723262c1ef29cc6a50319/docs/design/concept-c/references/components.png) | `21de92323d12f3c1f8364325b8ae7037c7de7dfb` |
| Mobile home | 5:182 | 390×844 | [mobile-home.png](https://github.com/itsjoaow-cyber/flight-hunter/blob/15b03ecb0ac48bc0d34723262c1ef29cc6a50319/docs/design/concept-c/references/mobile-home.png) | `0dba7040c5a6f4ff68c46da1a64b57f4808dc4a0` |
| Mobile results | 5:300 | 390×844 | [mobile-results.png](https://github.com/itsjoaow-cyber/flight-hunter/blob/15b03ecb0ac48bc0d34723262c1ef29cc6a50319/docs/design/concept-c/references/mobile-results.png) | `ea378b345d606d91b9e1c4a24a83feb7fba3d1c1` |
| Foundations | 5:457 | 900×1024 | [foundations.png](https://github.com/itsjoaow-cyber/flight-hunter/blob/15b03ecb0ac48bc0d34723262c1ef29cc6a50319/docs/design/concept-c/references/foundations.png) | `b86dd886a7ae522ca3e6489e899a27a9334cee4a` |

## Critical composition correction
Desktop frame 2:2 is **Home**, not merely /search results. Its search panel (2:176) is 440×816 at x40 y168 on the 1440×1024 canvas, not the legacy 320px sidebar. Match actual reference, including aurora/grid/stars, pill navigation, command search, full panel structure, white CTA, deal feed and right rail. Do not use the existing site as visual authority. Mobile home and results are separate 390×844 frames; match both, including floating nav and persistent airline CTA. No approved dedicated tablet frame exists; adapt the reference composition responsively and label that adaptation. Do not invent additional screens or copy mock fares into real data.

## Foundations
See [existing token contract](concept-c.md), but original frames outrank conflicting estimates. Canvas #020b19; surface #07182b; raised #10243a; glow #005f8f; muted #a7b7ca; accent-strong #4fd3ff; accent #00bfff; ink #f5f8fc. Product Satoshi, brand Exo 2 Black Italic. Licensed Satoshi file still missing; mark typography parity blocked until obtained. Exact static assets and unverified properties remain open gaps; don't claim complete archive of source assets. Preserve honest fare labels and functionality.

## Acceptance
Team B delivers complete desktop home and shared composition; Team C complete mobile home/results and responsive behavior. Team A opens original and rendered screenshots side by side, records differences in geometry, typography, assets, backgrounds, controls and spacing; compare at 1440 and 390 first, then regression widths 320/375/430/768/1024/1280/1920. CI and independent review required for design changes; passing tests alone is not design approval. If missing references, stop, report, and do not fall back. Final owner visual approval required. No unrelated backend work or legacy polishing.
