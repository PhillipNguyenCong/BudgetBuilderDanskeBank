# Car-expense checklist — US-04 / US-05 / US-10

## Acceptance criteria

- Create Auto Budget asks whether the customer has a car before discovery. No answer is preselected. No follows the direct bill discovery and allocation flow.
- Yes opens four optional rows for car insurance, vehicle tax, vehicle inspection and tyre changes. Other car costs contains an optional service row and guidance on loan or lease payments, parking permits, roadside assistance and a repair buffer.
- New blank rows are omitted. A nonblank amount must be valid, and a new vehicle tax amount requires an explicitly selected frequency. Insurance, inspection, tyre changes and service default to Monthly, Every 2 years, Every 6 months and Yearly respectively. The frequency remains editable and changes only the monthly equivalent. The allocator rounds reserves up to the nearest øre.
- Recognized existing and detected bills remain editable and retain their labels, source evidence and original amounts and frequencies. Missing amounts on included bills must be completed and possible recurrence stays marked. Stable car-expense metadata prevents duplicate checklist entries when rows are renamed.
- Clearly identified fuel and pay-as-you-go charging are filtered out when the mobile app adds bill suggestions. Explicit subscriptions remain eligible. Existing fuel rows stay in the draft for review. The checklist creates no fuel reserve and Spending covers these variable costs.
- Entered costs go into Fixed expenses before the existing allocation calculation. Cancel, validation or capacity failures and stale results preserve the original draft. Only the final Create budget action saves. Costs remain user-entered or source-derived, and car ownership is not persisted.
- A two-year syn payment keeps its payment amount and frequency through save and reopen. Existing frequencies and legacy monthly reserves remain readable.

## Evaluation

The checklist is a deterministic planning aid. It introduces no vehicle lookup, price estimate or payment schedule. Automated checks cover omissions, fee frequency, exact rounding, existing bill provenance, fuel filtering, cancellation, repeated allocation and save/reopen. The iPhone 18 Pro Max simulator verified the four fields, optional costs disclosure, required tax frequency, tyre reserve and the transition to a populated budget draft. Usability and physical-device accessibility require separate evaluation.
