# AI budget assistance

US-04 and FR-02 use the newest complete calendar month as the initial estimate. With two to twelve complete months, Auto Budget uses the median monthly booked spending for Groceries, optional Transportation and Fun independently. Only recognized fares with a known amount can establish a transport allowance. Months with only missing fares are excluded from its median. Each calendar month has equal weight. The disclosure lists actual covered dates newest first, confirmed fixed payments, category totals and transactions requiring review. Partial months show observed activity only. When history is missing, too uncertain or unavailable, Auto Budget provides a labelled percentage-based estimate from income and available bills. Partial spending remains visible. Incomplete bills stay in the draft for review. Above 85% of income, bills take priority and remaining income goes to Groceries. Bills above income produce a shortfall warning and must be resolved before saving.

The owned-account bill-suggestions response includes observedMonths and undatedReview alongside the nullable spendingHistory estimate. Monthly planning reserves use the accepted payment amount and frequency. The payment itself is excluded from everyday spending. An isolated inspection or insurance debit remains a possible bill until reviewed. The draft reserves bills first, prioritises Groceries, then Transportation, then Fun if income is insufficient, and allocates the remaining income to Savings.

The initial merchant lookup is versioned in source. The classifier experiment must compare against
this baseline on a merchant-disjoint evaluation set before model predictions enter the app.

The source snapshot provides these suggestions through the existing bill-suggestions endpoint.
An isolated annual-looking debit can appear in the bill review
without asserting a frequency. The prototype routes unrecognised activity to the existing
provisional spending guide with a review flag when both standard spending pots exist.

## Initial evaluation and saved-budget assistance

The current 24-example synthetic evaluation holds out whole merchants. Lookup classified
10 purchases correctly and sent 14 for review. The hybrid classified 16 correctly and sent
8 for review. Neither misallocated money on this fixture. The experiment stays outside the
application pending evaluation on a larger approved dataset.

The overview explains booked spending above a pot's allowance and compares spending through the
same day in the previous month when both periods have coverage and reviewed classifications. For a single-row pot with spare
income, it offers an editable increase from unallocated income and checks the saved revision.
An explicit Save changes action is required. The live cash outlook uses scheduled payments
and a fresh booked balance, and shows the full amount of the next known payment. Variable-spending
forecasting and inferring future dates for unscheduled bills remain
follow-up work.

## Run the training experiment locally

From the repository root, run `npm run evaluate:merchants` to reproduce the synthetic result.
To evaluate an approved anonymised dataset, keep its JSON file outside the repository and run
`npm run evaluate:merchants -- /path/to/approved-examples.json`.

Use a JSON array with one row per labelled booked everyday debit:

```json
[
  { "merchant": "Example Market", "text": "EXAMPLE MARKET DAGLIGVARER", "category": "GROCERIES", "oere": 18450 },
  { "merchant": "Example Cinema", "text": "EXAMPLE CINEMA", "category": "FUN", "oere": 9000 }
]
```

Use the same merchant identifier for all branches and spelling variants of a retailer. Keep
the original spelling variants in `text`. Include at least two merchant groups per category
so each held-out fold can learn from both categories. Use definitive labels and exclude bills,
transfers, refunds and purchases you cannot confidently label. The example above shows the
format. A runnable labelled dataset needs more merchant groups.

Each fold fits a smoothed Naive Bayes model using merchant and description tokens and a payment
amount band. Predictions below the score-margin threshold go to review. The report compares lookup, model
and a hybrid that uses the model only when the lookup abstains. It shows precision and recall
by category, review rate, total øre in review, and total misallocated øre. It prints aggregate
metrics, a dataset fingerprint and a model version. It leaves model fitting inside the
experiment until the candidate is evaluated against an approved, representative dataset.

To see the learning curve, run `npm run evaluate:merchants -- --learning-curve`. Add an
approved JSON dataset path after the flag to evaluate your own examples. The curve trains
on subsets of two to eight merchant groups and evaluates the excluded merchants. When there
are more than 1,500 possible subsets at a given size, it samples them with a fixed seed. Each
held-out merchant counts equally in the correct, incorrect and review rates.

## Export and load a local candidate

`npm run evaluate:merchants -- merchant-examples.json --export-model /tmp/merchant-model.json`
writes a versioned classifier and the held-out evaluation result to a new file. Export files
contain learned feature strings. Keep exports from approved data outside source control.

The local backend can load a passing export with `MERCHANT_MODEL_FILE`. The loader requires
improved coverage, no additional misallocated money, and no loss in per-category precision
as evaluated by the exporter. Only an explicit local configuration enables a release.
The lookup, saved bill matches and customer corrections take precedence. With the 72-row
realistic synthetic fixture the hybrid reaches the same coverage as lookup, so this fixture
does not qualify for activation. Use an approved independent evaluation before a wider release.

Auto Budget asks for manual review when unclassified debit value exceeds classified spending
or there are more uncertain records than classified purchases in the history. Possible bills
remain part of uncertain spending until the source supports their recurring classification.

Use `--without-amount` with the same dataset to compare the model without purchase amount
bands. The export stores which features were enabled, so the backend uses the same feature
extraction as the training run.

## Known merchants and independent evaluation

The default report reserves whole merchants for evaluation. When several descriptions exist for
the same merchant, `knownMerchantVariants` separately holds out each normalised description,
including every purchase that uses it. The model still sees the other descriptions for that
merchant. On `merchant-examples.json`, the known-merchant hybrid classified all 72 purchases
correctly. The unseen-merchant hybrid classified the same 42 purchases as lookup alone.

For a deliberately limited local demo, export a candidate that only predicts for merchant
identifiers present in training:

```sh
npm run evaluate:merchants -- merchant-examples.json --known-merchants-only --export-model /tmp/known-merchant-model.json
MERCHANT_MODEL_FILE=/tmp/known-merchant-model.json npm run dev:backend
```

This scope uses the known-variant results to decide whether the export passes. The loaded
model abstains when the counterparty is absent or unfamiliar. The lookup still runs first.

For an independently labelled test, run
`npm run evaluate:merchants -- /path/to/training.json --holdout /path/to/holdout.json`.
Both categories must appear in the holdout, and merchant identifiers must be disjoint.
Use the same holdout for comparisons, and keep it separate from model tuning. Adding
`--export-model /path/to/model.json` records the holdout fingerprint in the artifact.

Optional four-digit bank merchant category codes can be supplied as `"mcc": "NNNN"` (replace
`NNNN` with the supplied code). The classifier learns from labelled examples that have a
code. A missing or unseen code contributes no feature. The supplied snapshot has 72 valid
codes out of 83 source transactions, but contains no confirmed Groceries/Fun labels.

Use `--character-features` to compare a candidate that also learns three-character
fragments of transaction text. On the 72-row synthetic set without merchant codes, this
reduced review from 30 to 29 with no misallocation. The setting is stored in the export
and requires a separate evaluation with approved data before a wider release.

For a partly annotated file, leave uncertain purchases with `"category": null`.
The evaluator reports their count and skips them in training, holdout and learning curves.
Check label coverage without fitting a model:

```sh
npm run evaluate:merchants -- /path/to/annotation.json --inspect-dataset
```

## Fixed-expense recognition

The demo backend loads its versioned synthetic bill-sequence model at startup. Set
`BILL_MODEL_FILE=off` to run the detector without the trained classifier or supply a model
file path. Run `npm run evaluate:bills` for the provider-held-out comparison and pass a new
output path to export a passing model. The evaluation uses synthetic providers with repeated
description templates. It measures extraction of recurring bills and monthly reserves on
these scenarios and does not establish accuracy on unseen banking descriptions.

Possible bills need review. A new suggestion with unknown frequency requires an explicit
selection in the editor. Its subtype, frequency and merchant matching keys persist on the
individual fixed-expense row. Older rows can omit the subtype.

## Local agent comparison

Run [the optional local agent](../apps/agent/README.md) and execute `npm run evaluate:agent` from the root after the shared build. The same 24 synthetic purchases as the lookup experiment are used. This development set informed tuning, so it cannot establish out-of-sample precision.

| Approach | Correct | Incorrect | Review |
| --- | ---: | ---: | ---: |
| Existing lookup | 10 | 0 | 14 |
| Initial unconstrained category decisions after lookup | 16 | 8 | 0 |
| Lookup and isolated ADK classification with merchant-type corroboration | 11 | 0 | 13 |

In the final development run, the combined approach took about 3.3 seconds including worker startup. This is one local observation, not a latency guarantee. The benchmark measures category suggestions, not forecast accuracy, user acceptance or savings outcomes. Only a user-confirmed correction changes saved classifications.
