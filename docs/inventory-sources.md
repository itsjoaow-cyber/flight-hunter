# Flight inventory sources beyond Google Flights

Researched 2026-12-01 by an independent Claude research agent (web only, no signups). Facts from third-party coverage are marked **(3p)**. Travelpayouts' help center and Secret Flying's terms blocked automated reading; verify those before signing anything.

| Source | Adds beyond Google | Verdict |
|---|---|---|
| Duffel | NDC fares (AA, BA, LH Group...), bookable offers | **Needs owner signup** (in progress) |
| Travelpayouts / Aviasales Data API | Cached Aviasales prices incl. OTAs/LCCs; Kiwi.com affiliate feed | **Integrate now** (free token) |
| Ignav | Fare observations + airline/OTA booking links, LCCs in 80+ markets | **Blocked pending written sourcing/licensing confirmation** |
| LetsFG | Public flight search with airline-only and connection-protection fields | **Blocked pending owner-approved account/payment connection and live verification** |
| KAYAK Flights Price Insights | Cheapest recently seen / predicted prices per route or day | Owner application |
| Skyscanner Partners | Live partner prices, itinerary refresh, airline/agent metadata and booking deeplinks | **Not eligible now; revisit after audience growth** |
| Amadeus Self-Service | — | Not viable (shut down 2026-07-17) |
| Amadeus Enterprise / Sabre / Travelport | GDS, net/private fares | Not viable (contract, PCC, months) |
| Kiwi Tequila | Virtual interlining | Not viable (invitation only since 2024-05-30) |
| Expedia XAP / Rapid flights | Expedia air | Not viable (B2B contract) |
| Trip.com affiliate | Deep links only | Low value |
| Airline NDC direct | Private fares, bundles | Not viable (IATA/TIDS + ticketing authority) |
| NDC/LCC aggregators (Verteil, Travelfusion, AirGateway, Mystifly, TPConnects) | Net NDC fares, LCCs | Not viable yet (entity, deposit, contract) |
| FlightAPI.io | Unclear sourcing | Avoid |
| Deal RSS / newsletters | Curated error fares | Case by case, headline + link only |
| The Flight Deal RSS (theflightdeal.com) | Curated fare posts | **Disabled 2026-12-06**: all rights reserved, no feed licence; re-enable only with written permission (issue #145, docs/decisions.md) |

## Key details
- **Duffel:**
  - Account approval plus a payment-collection choice (Duffel Payments is Stripe-based). No IATA needed.
  - $3 per order, $2 per paid ancillary, 1% on Managed Content, 2% FX.
  - Searches are free up to 1,500 per order, then $0.005 each. Zero orders counts as one, so a search-only app gets about 1,500 free searches a month.
  - The adapter already exists. https://duffel.com/pricing · https://duffel.com/services-agreement
- **Travelpayouts:**
  - Prices are cached from real Aviasales searches, 2–7 days old: label as `cached`, cache 24 h.
  - Free: sign up, join the Aviasales program, copy the API token. `/v3/prices_for_dates` limit is listed as 600.
  - The real-time API needs 50k monthly active users.
  - The adapter exists and needs `TRAVELPAYOUTS_TOKEN`. https://support.travelpayouts.com/hc/en-us/articles/203956163
- **Ignav (official docs rechecked 2026-12-03):**
  - REST fare and booking-link requests require a server-side `X-Api-Key`; signup and email verification are self-serve. https://ignav.com/docs/authentication
  - The first 1,000 successful requests are a one-time free allowance, then $2 per 1,000 successful requests with no monthly minimum. Failed requests are not billed. https://ignav.com/pricing
  - Search results may be reused for up to 30 minutes, and `observed_at` can be missing. Each `ignav_id` is account-scoped and is only a handoff token for a later booking-link request. https://ignav.com/docs/faq
  - Booking-link responses can include airlines and OTAs and state which legs an option covers. They are provider handoffs, not proof that the seller still offers the exact itinerary or total. https://ignav.com/docs/quickstart
  - The official site still does not identify the upstream fare source or state that every returned link was obtained under redistribution terms. Get written confirmation from gus@ignav.com that the data is licensed and not scraped before enabling it.
  - If later enabled, map search amounts as recently observed evidence, keep airline and OTA links distinct, and require the normal fresh seller-confirmation contract before any checkout is called verified.
- **LetsFG (official docs checked 2026-12-03):**
  - The canonical public REST API is `https://letsfg.co/developers/api/v1`. Search is not anonymous: it requires an API key from developer registration and a connected Revolut payment method before `/flights/search` is unlocked. Connecting the method is described as no-charge, but it is still an owner-controlled financial-account action. https://letsfg.co/developers/docs/api-guide/ · https://letsfg.co/developers/docs/api-onboarding/
  - The current public terms are look-to-book: 200 searches are free after each booking, then search blocks are 500 for $5.00. The account endpoint exposes readiness and searches remaining. https://letsfg.co/developers/docs/
  - The public search contract includes party size, cabin, currency, airline-only filtering, and connection-protection/self-transfer fields. These fields are useful contract inputs but do not independently prove a current seller checkout. https://letsfg.co/developers/docs/api-search/
  - PR #48 only exercised a keyless synthetic sandbox. That proves fixture parsing, not live inventory, exact party totals, booking eligibility, airline-direct seller coverage, or checkout confirmation.
  - Do not register, connect a payment method, fund an account, book, or make live requests without João's explicit approval. Keep any future adapter disabled by default and fixture-only until access is approved and verified.
- **KAYAK Price Insights:** Routes and Calendar endpoints, deeplinks only. Key via the affiliate network; price not published. https://developers.kayak.com/flights-price-insights-api
- **Skyscanner (official docs checked 2026-12-02):**
  - Flights Live Prices starts with a `/create` response that can contain a cached partial result, then `/poll` fills results from supply partners. The adapter must wait for completed polling before claiming search coverage. https://developers.skyscanner.net/docs/flights-live-prices/overview
  - Each itinerary can include a booking `deepLink`. Agent metadata can distinguish `AGENT_TYPE_AIRLINE` from other agents, so NIP Hunter can exclude OTAs when the traveler requests airline-direct sellers. https://developers.skyscanner.net/docs/getting-started/enums
  - Itinerary Refresh requests the newest partner price for one selected itinerary and is Skyscanner's recommended accuracy step for B2B affiliates. https://developers.skyscanner.net/docs/flights-live-prices/refresh-prices · https://developers.skyscanner.net/docs/flights-live-prices/b2b-pricing-accuracy
  - Refresh does **not** prove seller checkout. Skyscanner says deeplink prices can still differ from landing-page prices. An airline agent plus refreshed itinerary may be shown as a live airline-direct lead, but remains unverified until evidence from the seller matches the ordered segments, party, cabin, currency, fare, baggage, rules and total. https://developers.skyscanner.net/docs/faqs
  - Access is partner-controlled and expects the integration to drive end-user bookings. The public application criteria exclude low-traffic sites and specify at least 100,000 monthly active users, plus an established commercial business or a robust plan with a pre-developed product. Skyscanner says applications are reviewed case by case and normally answered within two weeks. Pricing is not publicly posted. Keep the adapter disabled unless an approved API key is configured. https://www.partners.skyscanner.net/contact/travel-api · https://www.partners.skyscanner.net/product/travel-api · https://developers.skyscanner.net/docs/getting-started/authentication
- **Amadeus Self-Service:** shut down 2026-07-17. https://amadeus.com/en/industry-messaging/statement-regarding-amadeus-for-developers-portal
- **Kiwi Tequila:** invitation only. https://media.kiwi.com/articles-and-interviews/better-for-business-kiwi-com-takes-a-new-approach-to-partnerships/
- **Mystifly:** claims ticketing without IATA after KYC. The most realistic aggregator later on. https://mystifly.com
- **FlightAPI.io:** $49–199 a month; licensing not stated; grouped with scraping tools **(3p)**. Avoid.
- **Secret Flying:** ToS (2026-04-29) treats its content as its IP. Ask before syndicating. https://www.secretflying.com/terms-of-service/

## Recommended next sources (owner actions)
1. **Travelpayouts token:** free, about 15 min. Sign up, join Aviasales (optionally Kiwi.com), copy the token from Profile → API token, set `TRAVELPAYOUTS_TOKEN`.
2. **Finish Duffel activation:** verify the account, choose a payment method, create a live token. About 1,500 free searches a month, then $0.005 per search.
3. **Skyscanner after growth:** revisit when NIP Hunter is a developed commercial product approaching 100,000 monthly active users. Their stated review time is up to two weeks, but acceptance is case by case and pricing is unpublished.
4. **Ignav, only if its sourcing is confirmed in writing:** 1,000 one-time free successful requests, then $2 per 1,000. Treat search prices as observed until the seller is freshly confirmed.
5. **LetsFG, only after owner approval:** its public search requires an API key and connected Revolut method. Rebuild it as a separate adapter and verify real party totals and airline-only handoffs before enabling it.


## Draft provider PR disposition (2026-12-03)

- **PR #48 must not merge as written.** It combines two providers with different trust and activation boundaries, predates the merged price-evidence and connection-protection contracts, and its LetsFG evidence is synthetic only. Preserve the branch for reference, then replace it with one focused provider PR at a time.
- **PR #49 remains blocked on #48.** Its pinned SerpApi lookup is not seller confirmation and must not turn an Ignav or LetsFG observation into verified checkout. Any replacement must preserve the exact itinerary, party, cabin, currency, market, expiry, baggage, rules and seller-evidence boundaries already on `main`.
- No provider account, financial connection, paid request, live smoke test, booking or production activation was performed during this research.


## Skyscanner adapter acceptance boundary

Skyscanner is a strong coverage candidate, but the adapter must preserve the evidence boundary above.

- Search with the exact market, locale, currency, origin, destination, outbound and return dates, adult/child ages and cabin.
- Poll to completion and expose the actual ordered legs and segments, including airports, flight numbers and local departure and arrival timestamps.
- Retain only pricing items whose resolved agent type is `AGENT_TYPE_AIRLINE` for airline-direct mode. Report which airline agents were returned; do not imply every airline was searched.
- Before handoff, run Itinerary Refresh for the selected itinerary. Reject missing, expired, substituted or ambiguous results and require explicit acceptance of a changed total.
- Treat the returned `deepLink` as a refreshed provider handoff. It is not seller-confirmed checkout by itself and must use the app's unverified handoff language.
- Enable the adapter only when an approved server-side key exists. Fixtures can test parsing and matching, but must never appear as live inventory.
