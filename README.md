# Service health

The operations lead can see how often requests fail, which service accounts for the most errors, and whose P95 latency rose most against its own baseline. Filtering by service keeps warnings for all services visible.

Run `npm run demo` to install dependencies and start the dashboard at [localhost:3000](http://localhost:3000). Run `npm test` for the Vitest suite.

## Data quality

The dashboard accepts 239 of 241 source rows. Expand **Data quality** to inspect affected records and their original values.

| Problem | Handling |
| --- | --- |
| Out-of-order row | Sort by date before reporting. |
| Duplicate `payments-api` row on 12 Oct | Keep one copy. |
| `Payments-API` clashes with `payments-api` on 19 Oct in the same region | Keep the more frequent spelling and quarantine the conflicting row. |
| Missing `web-gateway` on 19 Oct | Flag the gap. Don't guess which service the quarantined row belongs to. |
| Null P95 for `media-resize` on 5 Oct and `auth-api` on 15 Oct | Exclude only the missing latency measurements. |
| `search` cost of −$130.28 on 9 Oct | Exclude only the cost until the adjustment can be verified. |
| Unusual error counts and latency | Keep them because they may reveal an incident. |

## Warning rule

Compare each service with its own previous seven calendar days. Each comparison needs at least five valid days. Either condition triggers a warning.

- **Errors** — The daily error rate rises at least **0.50 percentage points** above the baseline (total errors divided by total requests).
- **Latency** — Daily P95 rises at least **25% and 100 ms** above the median daily P95.

Replaying each date using only data available through that date produced **no warnings on 6–21 Oct 2026** and flagged **only `search` every day on 22–30 Oct**. Some comparisons were unavailable on 6, 15 and 19 Oct. Latency alone triggered the warning on 28 Oct.

## Scope

I left out the chart, date filter and search box. I'd compare each service with a known healthy baseline because a week-long incident can start to look normal as the rolling baseline catches up.
