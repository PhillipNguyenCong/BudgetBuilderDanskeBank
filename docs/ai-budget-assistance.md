# AI budget assistance

US-04 and FR-02 acceptance criteria for the first delivery: recognised grocery retailers reduce
Groceries, and Auto Budget uses the median eligible spending in each pot when at least two full
months are available. It shows the source period, excluded known debit amounts, and any reductions
made for affordability. The customer reviews the draft before saving.

The initial merchant lookup is versioned in source. The classifier experiment must compare against
this baseline on a merchant-disjoint evaluation set before model predictions enter the app.

The source snapshot provides these suggestions through the existing bill-suggestions endpoint.
When history is limited, the existing percentage split is available through Auto Budget and the
manual editor is still available. An isolated annual-looking debit can appear in the bill review
without asserting a frequency. The prototype routes unrecognised activity to the existing
provisional spending guide with a review flag when both standard spending pots exist.

## Initial evaluation and saved-budget assistance

The seven-example synthetic, merchant-disjoint experiment uses leave-one-merchant-out training.
Lookup put 43% of the examples in review and misallocated 0 DKK. The trained token classifier put
14% in review and misallocated 99 DKK to Fun. Groceries precision was 100% for both, with recall
50% for lookup and 75% for the experiment. Fun precision fell from 100% to 67%. These fixtures
exercise the evaluation procedure. Real merchant generalisation needs a larger approved set.
The experiment stays outside the application pending that evaluation.

The overview explains booked spending above a pot's allowance and compares spending through the
same day in the previous month when both periods have coverage and reviewed classifications. For a single-row pot with spare
income, it offers an editable increase from unallocated income and checks the saved revision.
An explicit Save changes action is required. The live cash outlook uses scheduled payments
and a fresh booked balance, and shows the full amount of the next known payment. Variable-spending
forecasting and inferring future dates for unscheduled bills remain
follow-up work.
