# Flight inventory sources beyond Google Flights

Researched 2026-12-01 by an independent Claude research agent (web only, no signups). Facts from third-party coverage are marked **(3p)**. Travelpayouts' help center and Secret Flying's terms blocked automated reading; verify those before signing anything.

| Source | Adds beyond Google | Verdict |
|---|---|---|
| Duffel | NDC fares (AA, BA, LH Group...), bookable offers | **Needs owner signup** (in progress) |
| Travelpayouts / Aviasales Data API | Cached Aviasales prices incl. OTAs/LCCs; Kiwi.com affiliate feed | **Integrate now** (free token) |
| Ignav | Live fares + booking links, LCCs in 80+ markets | **Owner signup after sourcing confirmed** |
| KAYAK Flights Price Insights | Cheapest recently seen / predicted prices per route or day | Owner application |
| Skyscanner Partners | Live supplier prices | Not viable now (commercial agreement) |
| Amadeus Self-Service | — | Not viable (shut down 2026-07-17) |
| Amadeus Enterprise / Sabre / Travelport | GDS, net/private fares | Not viable (contract, PCC, months) |
| Kiwi Tequila | Virtual interlining | Not viable (invitation only since 2024-05-30) |
| Expedia XAP / Rapid flights | Expedia air | Not viable (B2B contract) |
| Trip.com affiliate | Deep links only | Low value |
| Airline NDC direct | Private fares, bundles | Not viable (IATA/TIDS + ticketing authority) |
| NDC/LCC aggregators (Verteil, Travelfusion, AirGateway, Mystifly, TPConnects) | Net NDC fares, LCCs | Not viable yet (entity, deposit, contract) |
| FlightAPI.io | Unclear sourcing | Avoid |
| Deal RSS / newsletters | Curated error fares | Case by case, headline + link only |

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
- **Ignav:**
  - $2 per 1,000 successful requests; the first 1,000 are free, once.
  - Its data source is undisclosed. Get written confirmation (gus@ignav.com) that it is licensed and not scraped before integrating. https://ignav.com/docs/faq
- **KAYAK Price Insights:** Routes and Calendar endpoints, deeplinks only. Key via the affiliate network; price not published. https://developers.kayak.com/flights-price-insights-api
- **Skyscanner:** "commercial agreement only"; Live Prices allows 100 creates and 500 polls per minute. https://skyscannerpartnersupport.zendesk.com/hc/en-us/articles/4687312848797
- **Amadeus Self-Service:** shut down 2026-07-17. https://amadeus.com/en/industry-messaging/statement-regarding-amadeus-for-developers-portal
- **Kiwi Tequila:** invitation only. https://media.kiwi.com/articles-and-interviews/better-for-business-kiwi-com-takes-a-new-approach-to-partnerships/
- **Mystifly:** claims ticketing without IATA after KYC. The most realistic aggregator later on. https://mystifly.com
- **FlightAPI.io:** $49–199 a month; licensing not stated; grouped with scraping tools **(3p)**. Avoid.
- **Secret Flying:** ToS (2026-04-29) treats its content as its IP. Ask before syndicating. https://www.secretflying.com/terms-of-service/

## Recommended next sources (owner actions)
1. **Travelpayouts token:** free, about 15 min. Sign up, join Aviasales (optionally Kiwi.com), copy the token from Profile → API token, set `TRAVELPAYOUTS_TOKEN`.
2. **Finish Duffel activation:** verify the account, choose a payment method, create a live token. About 1,500 free searches a month, then $0.005 per search.
3. **Ignav, if its sourcing is confirmed in writing:** 1,000 free requests, then $2 per 1,000. Apply to KAYAK Price Insights at the same time (free, needs approval).
