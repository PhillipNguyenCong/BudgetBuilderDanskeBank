# Backend foundation

A TypeScript/Express modular monolith with feature services, replaceable persistence and a replaceable bank-data provider. The current delivery implements data normalization, budget setup/editing, rules-based source-snapshot spending and transaction corrections and read-only budget and category suggestions. See [local agent setup](../agent/README.md). Month closure remains separate work.

## Agent endpoints

POST /api/v1/accounts/:id/budget-suggestions takes an empty JSON object. POST /api/v1/budgets/:id/category-suggestions takes transactionId, month and expectedSnapshotVersion. Both validate ownership before emitting AG-UI events over SSE. A category request also requires an unresolved purchase. No prompts, tools or customer IDs are accepted. See [OpenAPI](../../docs/openapi.json).

## Run locally

Use Node.js 22.9+ or 24 and npm. From the repository root:

```sh
npm ci
npm run build
npm run dev:backend
```

The server listens on http://127.0.0.1:3001. Without configuration it uses an independently authored synthetic fixture, one server-controlled demo user and an in-memory budget repository. Budgets disappear when the process restarts. Neither the bank provider nor storage contacts an external service in this mode.

To use your approved synthetic file, set `BANK_DATA_FILE` to its absolute local path in ignored `apps/backend/.env`. The file is loaded and normalized once, on first access. Restart to reload it. `DATA_AS_OF` can explicitly override the dataset metadata cutoff. Neither path nor raw payload is returned to clients or logged. The supplied file was approved as synthetic/cloud-permitted, but has not been uploaded or committed.

To extend the approved September 2026 demo export for November testing, point `BANK_DATA_FILE` at the original and run `node --env-file=apps/backend/.env scripts/extend-demo-activity.mjs apps/backend/.env.demo-data.json` from the repository root. The command writes a new ignored file with 36 additional synthetic records and preserves the source account and records. Point `BANK_DATA_FILE` at the generated file and restart to load it. Restarting a memory-backed server clears its saved budgets.

With memory storage and `BANK_DATA_FILE` configured, the standard startup adds Hverdagskonto alongside NemKonto. The account picker lists Hverdagskonto under **Accounts with a budget**. Open **Budget → Budget log** for its five completed months (July–November 2026). Open **Create budget → NemKonto** for auto-create. Restart the backend to restore the single preloaded budget and free NemKonto for another rehearsal. Set `DEMO_HVERDAGSKONTO=off` to run a single-account demo with your configured export.

`DELETE /api/v1/budgets/:id` returns HTTP 204 once the budget is absent for the current owner. Deletion frees the account for a new budget and removes budget-specific corrections. Banking records remain available. Deleting the preloaded budget lasts until the demo backend restarts.

```dotenv
BUDGET_STORAGE=memory
# BANK_DATA_FILE=/absolute/path/to/approved-demo-data.json
# DATA_AS_OF=2026-09-03T12:00:00Z
```

Do not expose this demo runtime publicly. `NODE_ENV=production` or `VERCEL` disables demo identity. A future authenticated composition must call `createApp` with a trusted identity provider. Request headers and bodies do not choose the owner.

## Contracts and HTTP API

See [OpenAPI](../../docs/openapi.json), [create request](../../docs/examples/create-budget.json) and [response](../../docs/examples/budget-response.json). Shared runtime schemas and inferred types live in `@budget-builder/contracts`.

| Method | Path                                                       | Behavior                                                                          |
| ------ | ---------------------------------------------------------- | --------------------------------------------------------------------------------- |
| GET    | /api/v1/me                                                 | Current server-owned profile: id, nullable displayName, isDemo                    |
| GET    | /health                                                    | Liveness, independent of provider/database readiness                              |
| GET    | /api/v1/accounts                                           | Owned accounts, masked identifiers, data quality                                  |
| GET    | /api/v1/accounts/:id/transactions                          | Normalized records and quality metadata                                           |
| GET    | /api/v1/accounts/:id/payments                              | Normalized planned payments, distinct from transactions                           |
| GET    | /api/v1/accounts/:id/bill-suggestions                      | Owned-account recurring/possible bills with evidence, source date and uncertainty |
| GET    | /api/v1/budgets                                            | Owned saved budgets                                                               |
| GET    | /api/v1/budgets/:id                                        | Plan, derived totals, revision and timestamps                                     |
| POST   | /api/v1/budgets                                            | Create one budget per owned account; returns 201 and Location                     |
| PUT    | /api/v1/budgets/:id                                        | Replace the reviewed plan using expectedRevision                                  |
| GET    | /api/v1/budgets/:id/spending                               | Source-date snapshot, exact remaining spending and weekly/daily guides            |
| GET    | /api/v1/budgets/:id/activity                               | Paginated monthly activity. Optional `range=account` includes all linked-account dates, newest first, with undated entries last   |
| GET    | /api/v1/budgets/:id/transactions/:transactionId            | Latest classification for a read-before-retry check                               |
| PUT    | /api/v1/budgets/:id/transactions/:transactionId/correction | Accepted classification with expected budget/correction revisions                 |

Transaction/payment reads accept `limit` (1–100, default 50), `offset` (0–100000, default 0), `from` and `to` (inclusive ISO dates). Order is date ascending, then stable internal ID, with undated records last. Date filters exclude undated records and report that limitation. Unknown statuses and cancelled payments remain visible; these read APIs do not pretend to produce forecast-eligible cash flows.

Money is integer øre. Missing imported money is null; zero stays zero. Widget totals and unallocated income are server-derived. Monthly income rows fund typed pots. Color is one of OCEAN, SKY, MINT, LAVENDER, SAND, ROSE. Rows are ordered arrays with stable IDs. Inputs have protective limits (100 pots, 1000 rows per widget, 1 MiB request bodies), not Figma's demonstration limits.

PUT cannot change accountId. It saves exactly the submitted rows and does not silently redistribute savings or regenerate suggestions. Cancel means do not submit PUT. Rollover settings are stored and validated, but are not executed. Defaults in the create example have automation disabled. Sources/explanations attached to rows are user-submitted planning provenance, not trusted proof of a bank movement. Optional originalSuggestion and adjustedByUser fields preserve original suggested labels/amounts alongside accepted edits; old plans remain valid.

A stale update or occupied account returns 409; invalid structure returns 400; excess allocation or aggregate overflow returns 422. Error responses contain a safe code/message, with request IDs and field paths where applicable. Unexpected internal details and financial payloads are not logged or returned.

## Boundaries

- `app.ts`: injectable HTTP composition, no listener or database connection on import.
- `runtime.ts`: local memory/PostgreSQL selection and demo identity guard.
- `features/*/routes.ts`: HTTP validation and response mapping.
- `features/budgets/service.ts`: ownership, validation and save workflows.
- `features/budgets/repository.ts`: storage interface; memory and PostgreSQL implementations.
- `infrastructure/banking`: provider interface and cached JSON adapter. The interface supports multiple accounts; this fixture exposes one.
- `packages/budget-core`: exact allocation totals and normalization, independent of Express and persistence. Normalization uses Node's SHA-256 for source fingerprints and runs on the backend.

## PostgreSQL (explicit opt-in)

Set `BUDGET_STORAGE=postgres` and the development `DATABASE_URL` to use durable budgets after reviewing and applying migrations. PostgreSQL stores current budget aggregates in JSONB with separate owner/account/revision fields. One unique account index protects concurrent creation; one revision-conditioned UPDATE saves the entire plan atomically. No multi-query partial-plan save is used.

```sh
npm run migrations:generate
# Only against the deliberately selected database:
ALLOW_DATABASE_MIGRATIONS=true npm run migrations:apply
```

Migrations are generated, not applied by normal startup/tests. The bank-data source is independent from budget storage: PostgreSQL mode does not upload bank data. This initial aggregate is the editable current plan; it is not a historical ledger. Monthly snapshots, effective-date policies and rollover execution require later schema/service work.

## Verification

```sh
npm test
npm run typecheck
npm run build
npm run check:contracts
npm run format:check
```

All default tests use memory and synthetic fixtures. HTTP tests bind ephemeral loopback ports; they need no internet. PostgreSQL tests inspect parameterized SQL and error mapping with a fake query runner. Live PostgreSQL integration is not verified by these tests. `npm run check:db` is a separate explicit read-only network check, not part of the test suite.

`npm run docs:api` regenerates OpenAPI and examples. `npm run check:contracts` checks for stale artifacts. No frontend, Figma, cloud deployment or live bank integration is part of this delivery.

## Dependency review

Compatible updates removed the runtime body-parser/qs advisories. npm audit still reports four moderate entries in the development-only Drizzle Kit → esbuild-kit → esbuild chain. The reported fix downgrades Drizzle Kit incompatibly; it was not applied. This project uses migration generation, not the affected esbuild development server. Revisit the tooling dependency when its upstream release resolves the advisory.

## Demo user and local source

`GET /api/v1/me` returns the profile for the trusted server identity. In the local runtime this is `demo-user`. The JSON adapter derives the display name only from `account.ownerName`; missing, blank or non-string values become null. It marks this synthetic profile `isDemo: true`. The name is descriptive data, not authentication. No login or user database is implemented.

The user service depends on the bank-provider interface. Profile and normalized account data share one cached load, including concurrent requests. Returned objects are copies. The configured file belongs to the server-configured demo owner: transaction `ownAccount` values do not create identities or extra accounts. Other identities cannot read its profile or banking data.

Set `BANK_DATA_FILE` in the ignored local `.env` to use your approved dataset. Without a configured path, the independently authored fixture is used. A configured unreadable, invalid JSON or structurally invalid file returns HTTP 503 `BANK_DATA_UNAVAILABLE`; no fallback fixture, path, raw payload or parser details are exposed. The failed load is cached too: correct the file/configuration and restart the backend. `/health` is liveness only and can still return 200.

See the [profile example](../../docs/examples/user-profile-response.json) and [delivery verification](../../docs/demo-user-story.md). No dataset is uploaded or committed. Transaction counts include normalized records of various directions/statuses and are not unique purchase counts. Coverage metadata describes the source period, not twelve months of usable spending.

For a physical phone on a trusted local network, `npm run dev:backend:lan` explicitly opts into HOST=0.0.0.0. Normal startup remains 127.0.0.1. An alternate port can be selected with `PORT=3002 npm run dev:backend:lan`; match that port in the mobile public API URL. This local demo has no authentication and must not be publicly exposed.

## Source-snapshot spending and corrections

The service derives active periods from the budget creation timestamp and the injected current server clock in Europe/Copenhagen. The supplied source ends on 3 September 2026; older source history does not activate a budget before its creation month. The current plan is applied to that demonstration month with zero configured opening carry-in. Remaining spending, not the bank balance, funds the rounded About weekly/daily guides. Missing essential data produces provisional numeric guidance based on known attributed movements, with explicit limitations; unknown amounts remain null in activity. Successful spending-number contracts reject null guidance fields.

Every account transaction is accessible automatically. Unique whole-phrase matches against saved spending names/rows and bill labels attribute debits; unmatched eligible debits affect overall spending without a pot. The summary returns `uncategorizedCount`. Use `review=uncategorized` on activity for the paginated, newest-first inbox across months, from the Copenhagen creation date through the earlier of today and the source cutoff. Matched bills reduce Fixed expenses and never the overall Spending guide. Booked amounts, pending commitments and known debits with unknown status are returned separately. Pending and unconfirmed commitments reduce the remainder immediately but are not called actual spending. Known pending/unconfirmed debit commitments count only within the selected calendar month through its cutoff. Earlier-month reservations stay in those months; undated records remain reviewable without a fabricated month. Future-dated commitments remain excluded. Pending records can use an explicit AUTHORISED_ON date basis after booking/value-date fallbacks, never a fabricated booking date. Missing amount/direction/date/target, ambiguous matches and conflicting source versions remain explicit. Virtual allocations, planned payments, transfers and ordinary credits are excluded. Confirmed refunds can restore a Spending or Fixed expenses pot. No due-date scheduling or actual reserve/savings balance is implied.

Activity accepts limit, offset, optional potId/month and expectedSnapshotVersion. Month filtering excludes undated records; review=undated opens their separate paginated review view. Summary/activity versions cover the plan, source inputs and correction revisions; a mismatch returns 409 SPENDING_CHANGED. Correction writes accept expectedRevision (zero for a new override), expectedBudgetRevision and a decision. A null decision restores automatic attribution while preserving the correction revision. Explicit expense targets require debit direction and a Spending/Fixed expenses pot; refunds require credit direction and may restore either type. Corrections never alter imported records or budget plans.

Memory and PostgreSQL adapters enforce correction concurrency. PostgreSQL locks the owned budget row at the expected revision within the correction write, preventing a concurrent plan change from invalidating the accepted target. The new transaction_corrections migration is generated only. PostgreSQL mode requires explicit migration application before this read/write feature can use that table. Custom createApp persistence compositions should provide the matching correction repository; the default memory correction writer fails closed without a memory budget revision guard.

See [delivery and verification](../../docs/mobile-spending-story.md). Tests use independent synthetic fixtures, not the configured bank source or shared database. Live PostgreSQL locking behavior is not established by fake-query tests.

## On-demand bill discovery

The bill-suggestions read uses the complete owned snapshot independently of transaction pagination and creates no budget. Budget-core returns recurring patterns and possible bills with actual coverage, original record IDs and review explanations. Only eligible booked debits establish confirmed recurrence. Known pending Rent/Husleje or similar evidence can produce a Possible suggestion requiring review; transfers, conflicting records and cancelled payments do not. Known Rent/Husleje and Netflix aliases support stable matching independently of editable bill labels. Named payees distinguish otherwise identical generic descriptions. Other eligible debits use the disclosed Fun-purpose fallback, or the first Spending pot in legacy plans.

Optional fixed-expense match and nullable original-suggestion evidence are saved in the existing validated JSONB plan; no new bill-discovery migration or external AI call is required. Client-supplied source/matching metadata remains planning data, never ownership or proof of a bank movement. Discovery does not repair source data or implement bill payment scheduling. See [criteria and verification](../../docs/mobile-bill-suggestions-story.md).

## Latest main salary suggestion

`GET /api/v1/accounts/:id/salary-suggestion` checks the trusted owner before inspecting the full account snapshot. Its shared runtime schema returns account ID, snapshot date, explanation and an optional exact-øre amount with payment date and transaction reference. It is read-only and never creates a budget. Candidates are reconciled, booked, explicit salary credits in the preceding twelve months. Sources rank by distinct payment months, then total; tied sources, conflicting versions and ambiguous latest payments leave manual entry available. The latest payment is used, not an average. Ordinary credits, refunds, transfers, pending, missing and future records are excluded. See [setup refinement](../../docs/mobile-setup-refinement-story.md).

## Monthly budget views

Spending and individual transaction-classification reads accept optional `month=YYYY-MM`; default is the current active calendar month. Summary responses include sourceSnapshotDate, availableMonths and undatedReviewCount. A selected historical month calculates through its final day; the source snapshot date stays explicit. Activity accepts the same month to share its snapshot version. Review=undated keeps that calculation context while listing only undated records. Months before creation or after the current calendar month are rejected.

Matching pending-to-booked/released source versions can span months only when stable source identity, amount, direction, description and counterparty agree. The reservation is annotated Booked in/Released in the later month and contributes no amount; the booked movement contributes once in its actual month. Conflicts and superseded customer decisions still require review. This reconstructs views using the current plan/corrections/source versions; it does not freeze or persist closed month results. See [monthly view criteria](../../docs/monthly-budget-views-story.md).

The later [Budget log rule](../../docs/budget-log-story.md) bounds availableMonths by the immutable creation month and current calendar month, not source coverage. Summary metadata includes startMonth and currentMonth. Months without imported coverage remain in the active log with provisional known-data guidance and an explicit missing-source warning. Default activity now stays within the selected/current budget month; the separate undated review remains available. No bank data or existing creation timestamp is rewritten.

### Synthetic December timeline

The default local memory runtime uses a synthetic account that starts on 1 December 2026 with up-to-date coverage and no December purchases. The demo timeline offers advances through December, a simulated data delay and a reset of the date and delay. The reset retains budgets. The local demo endpoints are available only in the synthetic memory runtime. Set `DEMO_TIMELINE=off` to use the static sample or remove a local `BANK_DATA_FILE` setting to use the synthetic timeline.

Individual transit tickets and rides can target a spending pot with purpose `TRANSPORTATION`. The history and suggestion contracts include optional `transportationOere`. Existing plans stay unchanged until a customer saves an edit. Passes with clear recurring evidence use the existing bill workflow. Customer corrections take precedence. No migration is needed for the JSON plan.

The account-backed Auto Budget endpoint accepts optional monthly estimates
(`estimates.groceriesOere`, `transportationOere`, `extraIncomeOere`).
See the [adaptive allocation protocol](../../docs/one-tap-auto-budget-story.md).
Auto Budget uses a conservative main salary estimate and recent recurring
SU. The manual salary endpoint still suggests the latest salary payment.
