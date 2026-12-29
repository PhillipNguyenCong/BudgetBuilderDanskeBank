# Delivery and evaluation plan

Status: proposed plan, not a record of completed work.

## Frontend priority — 9 November 2026

Native mobile is the first frontend delivery. The [mobile shell](mobile-shell-story.md) has been followed by [API-backed account selection](mobile-account-selection-story.md): Create budget is active and Continue opens manual setup. Editable allocation widgets, manual creation and a saved-plan overview are now implemented; see [manual creation](mobile-budget-creation-story.md). The [saved overview](mobile-saved-overview-story.md) now includes monthly totals, grouped tiles, budget selection and read-only pot details; the subsequent [source-snapshot spending slice](mobile-spending-story.md) implements automatic attribution, remaining spending, weekly/daily guidance and corrections. Monthly continuity and historical balances remain pending. Native saved-plan editing reuses the draft editor and the revision-controlled update API. Initial AI generation remains future work. The responsive web client is deferred. Bundling does not constitute a physical device or usability test.

## Delivery order

The [confirmed auto-budget slice](mobile-auto-budget-story.md) adds default Groceries and Fun pots and explicit rules-based 50/30/20 allocation, with an automatic 85/5/10 fallback for bills above 50%. It fills only a draft and preserves the separate review/save flow. Full AI generation remains separate work.

The [car-checklist slice](mobile-car-checklist-story.md) asks about car ownership during auto creation and reviews common missing costs before allocation. It uses detected/user-entered amounts and explicit monthly reserves, providing a deterministic baseline for later AI omission suggestions without inventing fees or due dates.

The subsequent [on-demand bill-discovery slice](mobile-bill-suggestions-story.md) adds deterministic recurring/possible bill suggestions on the first Add bills tap in creation. It preserves edits, source uncertainty and saved merchant connections. The [live-budget helper](mobile-live-budget-story.md) then centralizes source reconciliation and classification: matched bills reduce Fixed expenses, other eligible debits reduce Spending, and known pending/unconfirmed commitments no longer blank an otherwise calculable guide. This partially advances US-04/05/06/10; full AI generation and dated payment scheduling remain pending.

The [AI budget assistance slice](ai-budget-assistance.md) adds merchant-based spending guidance,
a history-based Auto Budget draft and reviewable saved-plan adjustments. The documented
classifier experiment is evaluated separately from live behaviour.

| Stage                                     | Stories                                                                    | Intended outcome                                                                                                                                                |
| ----------------------------------------- | -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Budget setup and data foundation       | US-01, US-02, US-03, US-04, US-13, US-11, planning portion of US-05, US-10 | Select one account, configure typed virtual pots and salary allocations, offer optional automatic rollover and expose input problems.                           |
| 2. Actual spending and monthly continuity | US-06, US-12                                                               | Show remaining monthly/weekly spending and supplementary daily guidance; preserve history and apply rollover exactly once with transfer and duplicate handling. |
| 3. Forecasting and warnings               | US-07, US-08, forecast portion of US-05                                    | Explain a baseline forecast and identify daily shortfalls, including irregular bills.                                                                           |
| Later optional extension                  | US-09                                                                      | Contextual spending explanations within the overview/pots; separate insight journeys are excluded from the active flow.                                         |
| Post-creation prototype extension         | US-14                                                                      | Review an explicitly sample item-goal allocation proposal; real recommendation logic and persistence require separate decisions.                                |

US-05 and US-10 span stages. Do not mark a story complete until all of its acceptance criteria pass. A Budget Health Score is deferred until its meaning, calculation and usefulness are validated.

## Test and evaluation plan

- Unit tests: exact monetary calculations, salary over-allocation, carried-in amounts, weekly allowances in short/final weeks, zero/negative leftovers, both rollover destinations, recurring-payment dates, normalisation, category overrides, duplicates, transfers, cancelled payments and daily forecast balances.
- Integration tests: exactly-one-account selection through budget persistence; setup opt-in/off states, month-end prompts, deferred decisions and eligible savings targets; concurrent/retried month closure without duplicate or partial movement; preserved history after preference changes; normalised records through assignment, reconciliation and forecasting; incomplete-input and failure states.
- Usability evaluation: representative participants divide salary into virtual pots, interpret monthly/weekly allowances, choose a rollover destination, explain the next month’s carried-in amount, interpret a forecast, explain a shortfall warning and identify a data-quality limitation. Capture task outcomes and misunderstandings using the proposed NFR targets.
- Forecast evaluation: compare predictions with later observed outcomes at historical cutoffs. Prevent future information from entering model inputs. Compare any later model with the transparent baseline using the same periods and inputs.
- Security and privacy review: inspect fixture provenance, logs, credentials, persistence and data exposure. Production banking security is outside the prototype scope and must not be implied by passing these checks.

Successful unit tests demonstrate specified behaviour, not predictive accuracy or usability. If historical coverage is insufficient, report that limitation and use synthetic scenarios for correctness checks rather than claiming measured forecast accuracy.

## Design documentation to add

- Architecture diagram: user interface, application services, calculation modules and storage boundaries.
- Data-flow diagram: demo source data through normalisation, categorisation, reconciliation and forecasts to user-visible explanations.
- Forecasting specification: balance basis, assumptions, variable-spending estimate, historical cutoff, minimum coverage and uncertainty handling.
- Security/privacy and data-quality notes with explicit decisions and limitations.
- Month-close specification: calendar/timezone cutoff, execution trigger, retries, late transactions, corrections and history preservation.

The [domain model](../domain-model-notes.md), [Mermaid source](../domain-model.mmd) and [rendered image](../domain-model.png) are published and aligned with this planning baseline. The diagram deliberately omits supporting bill/category details and technical metadata. It is not an implemented schema. The local budget-core experiment remains separate and must be reviewed before migration.

## Open decisions

1. Validate personas and confirm usability tasks and measurable quality targets with the supervisor.
2. Define a significant spending change and the comparison window for US-09.
3. Confirm the balance basis, payment-direction interpretation, historical coverage and duplicate matching for US-07/US-10.
4. Define how refunds, transfers outside a budget and savings allocations affect each displayed total.
5. Define effective dates for allocation edits, fixed-expense reserve updates and historical corrections before implementing persistence.
6. Specify month-close timezone/cutoff, trigger/retries and handling of late transactions for US-12. Invalid inputs must not produce a fabricated rollover.

## Traceability and completion

Use stable IDs in issues, tests and pull requests, for example `US-07 AC-2` and `NFR-06`. For each completed story, record the implementation link, tests run, unresolved limitations and any usability evidence. Changes to acceptance criteria should be documented as decisions, not silently rewritten to match the implementation.

Read-only [monthly budget views](monthly-budget-views-story.md) are now implemented for US-06/US-10 and a partial US-12 slice. Persisted closed-month results, effective-dated plans and rollover execution remain separate future deliveries.

The [Budget log refinement](budget-log-story.md) now limits monthly views to actual active months and replaces Previous/Next with a vertical native log. The imported source period remains independent from the activation period.

## Local agent delivery — US-04 / US-06

The native proposal and notification review flows now use the [local ADK worker](../apps/agent/README.md) and typed AG-UI events. See the [synthetic comparison](ai-budget-assistance.md#local-agent-comparison). Independent evaluation on representative approved data and device usability remain open.

The [Auto Budget draft and transaction review slice](one-tap-auto-budget-story.md) joins local classification with editable draft generation and keeps the in-app notification count visible.

### Adaptive Auto Budget

US-03/04 and US-10 use the [adaptive allocation protocol](one-tap-auto-budget-story.md)
for account-backed generation. Test variable pay with recurring SU, a budget
with no room for savings, and extra income in each preference. Evaluate
whether participants understand the flexible allowance, the provisional
estimate and the effect of saving extra pay in a recurring monthly plan.
