# Auto Budget draft and transaction review

US-03 and US-04 let the customer populate an editable plan by tapping Auto Budget
after selecting an account. Generation uses eligible spending history and can
return a labelled provisional plan. Missing income or unaffordable confirmed
bills leave the current draft available for manual entry. Next opens review.
Only the explicit Create budget action saves.

US-06 keeps the notification count visible on saved budgets, including zero.
The customer can open the popup, categorize, mark a transfer or skip. A saved
correction updates the count and spending without counting the transaction twice.

For US-03 and US-04, use the latest 12 complete calendar months available
through the earlier of the calculation date and the account coverage end.
Use fewer when needed. Never fill missing months with zero or include a
partial month in the category medians. The built-in December demo must
exercise a full year from December 2025 through November 2026.

## Adaptive allocation (US-03, US-04, US-10)

Auto Budget defaults to Balanced. Cancel leaves the draft unchanged. Use
monthly confirmed bills plus groceries and transport as essentials. Below
50% of income, start with 30% Fun and 20% Savings. Saving gives all unused
needs allowance to Savings, Spending gives it to Fun, Balanced splits it
equally (odd øre to Savings). Apply the same preference to confirmed extra
pay above the conservative baseline. Never count future shifts automatically.

Above 50%, interpolate savings as a share of income between these points.
Fun receives the remainder. These are prototype choices, not validated
financial recommendations.

| Essentials | Saving | Balanced | Spending |
| --- | ---: | ---: | ---: |
| 50% | 20% | 20% | 20% |
| 65% | 10% | 10% | 10% |
| 80% | 7.5% | 3.75% | 0% |
| 95% or more | 0% | 0% | 0% |

From 80%, round savings down to whole 10 DKK for a usable buffer. When
income is 8,000 DKK or less protect up to 2,000 DKK for flexible spending
above 50% needs. Taper that protection by one krone per additional krone
of income until 10,000 DKK. Never reduce essentials to fit. Reject deficits.
Without reliable history, allow provisional 50/30/20 below half in bills.
At or above half, require explicit grocery and transport estimates.

Recognise recent repeated SU grants separately from salary. Plan with the
lowest of up to three recent monthly salary observations. Keep manual salary
suggestions independent. For SU 6,300 plus 3,000–4,000 pay, start at 9,300.
With 8,500 in essentials and stable income of 9,800, suggest 400, 200 or
zero savings respectively. At 8,000 income and 6,000 essentials, keep
2,000 flexible. No separate student mode, automatic writes or transfers.
