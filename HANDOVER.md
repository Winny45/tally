# Tally: handover

Written 27 December 2026. This repository is public, so this file holds no secrets, balances or account details.

## What it is
A personal money tracker for phone, desktop and web: one installable web app (PWA) synced through Supabase, with live UK bank feeds through TrueLayer.

- Live site: https://winny45.github.io/tally/ (install it from the browser: Add to Home Screen).
- Code: this folder, GitHub `Winny45/tally`. Pushing to `main` rebuilds and publishes the site (`.github/workflows/deploy.yml`).
- Sign-in: one personal login. New sign-ups are switched off in Supabase on purpose, because the site is public.

## Where things live
| Piece | Where |
|---|---|
| Data, login, receipt photos | Supabase project `agxptbabgtnbgmqdabxq` (free tier, eu-west-1). Tables and security rules: `supabase/schema.sql` |
| Bank link and sync | Supabase edge function `bank` (`supabase/functions/bank/index.ts`) |
| Jarvis summary | Supabase edge function `jarvis-summary`. Read-only: left to spend, payday, bills due in the next 31 days, budgets. Opened by a key made in Settings; table `jarvis_keys` keeps only the key's SHA-256 hash |
| Background refresh | `.github/workflows/keep-alive.yml`: every 6 hours it syncs all linked banks and keeps the free project from pausing |
| Site build values | GitHub repo variables `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (publishable key only) |
| Local settings | `.env.local` (git-ignored). `.env.demo.local` runs a cloud-free demo copy |

Secrets (names only; values are never written down):
- Supabase function secrets: `TRUELAYER_CLIENT_ID`, `TRUELAYER_CLIENT_SECRET`, `TRUELAYER_ENV` (`live`), `TRUELAYER_REDIRECT_URI` (comma-separated: the live site and `http://localhost:5183/`), `CRON_SECRET`.
- GitHub repo secret: `CRON_SECRET` (must match the Supabase one).

The owner enters secrets themselves. Never put a service-role, `sb_secret_` or TrueLayer secret in `.env.local`, the code, or chat.

## Banks
| Bank | How it gets in |
|---|---|
| NatWest (current account and Mastercard), Monzo | Linked through TrueLayer live, updated every 6 hours and when the app opens |
| Chase | Can't be linked: not on TrueLayer, and Enable Banking has no UK coverage (Yapily and Plaid want a business; GoCardless is closed to sign-ups). Shown as an **estimated** account: transfers to and from Chase in the linked banks are mirrored automatically, TfL top-ups can be imported from TfL's CSV, and "Set actual balance" adds a correction |
| Vanguard | Manual account; balance updated by hand |

TrueLayer runs in "testing mode" (an unverified app linking its owner's own accounts). Access needs re-approving about every 90 days; the Accounts page shows "Re-link" when it expires.

## The app (four tabs)
- **Home**: left to spend until payday (current accounts minus bills due before payday minus credit card owed, with a daily allowance), budgets with pace warnings, bills due this week, latest payments. ☰ menu: Receipts, Settings, Refresh.
- **Activity**: week, month or year with arrows; tappable chart; spending by category; account filter chips; search. Tapping a category or shop opens a drill-down (12-month trend, on-pace figure, budget, top shops, every payment, recategorise all).
- **Plan**: Budgets (with suggestions from average spend and saving ideas), Bills, Goals, Forecast.
- **Accounts**: net worth, balance-over-time chart, accounts by type, and a page per account (its chart, imports, edit).

Categories are worked out from merchant rules (`src/lib/categories.ts`). Changing one transaction's category offers to change all from that shop, and new ones follow.

## Code map
- `src/lib/store.tsx`: app state, saving, loading; on load it sorts new transactions and rebuilds estimated accounts.
- `src/lib/backend.ts`: Supabase (cloud) or browser storage (local) behind one interface; bank function calls.
- `src/lib/tracking.ts`: payday, left to spend, budget status, drill-down series, balance history.
- `src/lib/analytics.ts`: totals, recurring-payment detection, saving ideas, forecast.
- `src/lib/estimated.ts`: the Chase estimate (mirrors, corrections, TfL import).
- `src/lib/categories.ts`: categories, merchant name cleaning, sorting rules (`RULES_VERSION` in `store.tsx` re-sorts once per device when bumped).
- `src/lib/summary.ts`: the figures Jarvis may read, from the same calculations as the screens. `npm run build:summary` bundles it into `supabase/functions/jarvis-summary/summary.js` (generated; don't edit). Its `settle` step must do what `reload` in `store.tsx` does on loading, without saving.
- `src/pages/`: Home, Activity, Drill, Plan (+ Bills, Savings, Forecast sections), Accounts, Receipts, Settings; `Transactions.tsx` holds the shared transaction row, list and editor.
- `src/components/Recovery.tsx`: start-up screen and error catcher (no blank screens).

## Running and deploying
- Local with real data: launch setting `tally` in `../.claude/launch.json` (port 5183), then sign in.
- Local demo, no cloud: launch setting `tally-demo` (port 5184), then "Load demo data".
- Checks: `npx tsc -b`, `npm run lint`, `npm run build`, `npm test` (the Jarvis summary, the bank function and shared bills, on made-up data; it also fails if `summary.js` is out of date).
- Publish the site: commit and push to `main`; GitHub Actions builds it.
- Bank function: `npx supabase functions deploy bank --no-verify-jwt --remote=agxptbabgtnbgmqdabxq --yes` (the Supabase CLI is logged in on this PC).
- Jarvis summary: its table is already set up (on a new database, run the "Jarvis link" section at the end of `supabase/schema.sql` in the SQL Editor). After any change to the calculations it uses: `npm run build:summary`, then `npx supabase functions deploy jarvis-summary --no-verify-jwt --remote=agxptbabgtnbgmqdabxq --yes`.
- Commits carry no Co-Authored-By line.

## If something breaks
- **App stuck on "Opening Tally…" or "taking longer than usual"**: check `npx supabase projects list`. `INACTIVE` means Supabase paused it; the owner signs in to the dashboard and presses **Resume project** (not Upgrade to Pro). The keep-alive job should prevent this.
- **Keep-alive stopped**: GitHub turns off scheduled jobs in public repos after 60 days with no commits. Re-enable on the workflow's page, or push any change.
- **Bank sync errors**: Accounts → Bank links. "Needs re-linking" means the 90-day consent expired; press Re-link.
- **Phone shows old data**: fully close and reopen the app; it reloads from the cloud on reopen.

## Open items and limits
- Not yet confirmed with real data: the four-tab redesign, the estimated Chase screens, and the TfL CSV import (built from TfL's documented layout; no real file tested).
- The Jarvis summary is deployed and turns away bad keys, but its figures haven't been compared with Home using a real key yet.
- Payday is detected from regular income over £100; transfers from people don't count. If none is found, left to spend runs to the month end until the owner sets a payday.
- NatWest lists some card payments twice, early and settled. The bank function keeps the settled one (`supabase/functions/bank/copies.ts`).
- Linking a bank again clears its old link once the new one has taken over the accounts. Tested on made-up data only; it relies on TrueLayer giving the accounts the same ids.
- Money in under Housing or Bills & utilities counts as someone's share: it lowers that cost and isn't income.
- Spending on the Chase card itself is invisible; only transfers and imported TfL top-ups are seen.
- Possible next steps the owner raised: a Chase PDF statement importer (Chase UK only exports PDFs), and reading Chase purchase notifications on Android.
