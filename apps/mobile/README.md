# Native mobile app

First frontend delivery: React Native, TypeScript and Expo SDK 58 with Expo Router. Four working tabs open on Budget. Create budget opens account selection; Home, Cards and More are explicit demo screens. Account selection reads the local backend profile, masked accounts, coverage and existing budgets. Budget also offers an offline sample-widget editor. Setup saves through the backend and opens the spending overview for the linked account’s source-date snapshot. Add bills discovers account-derived fixed expenses on demand. Auto Budget fills the editable draft using spending history and local classification. Saved plans can be edited from the bottom of the Budget overview. The [local agent](../agent/README.md) can assist with initial draft amounts and category review. Login remains deferred.

The saved budget screen always shows **Notifications** above the month heading, including a count of zero. Tap it to open the transaction review popup or its empty state. Assign a pot, mark a transfer or skip. The app refreshes the count on focus, foreground return, confirmed saves and every 30 seconds while viewing the budget.

With an eligible account selected, tap **Auto Budget**, choose Saving, Balanced or Spending, then tap **Fill budget** to fill an editable draft from spending history. Review it with **Next**, then tap **Create budget** to save. Reliable income with limited history can produce a labelled provisional plan. If income is unavailable or confirmed bills exceed it, enter the plan manually.

## Start on iPhone

The earlier draft-based Auto Budget flow used a car checklist. It checked income, then asked whether you had a car. No leads directly to **Fill in my budget**. The result shows monthly Bills, Groceries, Fun and Savings in DKK with the observed months, reviewed categories and bill calculations under **How we calculated this**. Yes opens four optional rows for insurance, vehicle tax / ejerafgift, inspection / syn and tyre changes. Other car costs contains service. Existing matched bills are prefilled and editable. Leave unknown new costs blank. Enter the amount per payment and choose a frequency for vehicle tax. Insurance defaults to monthly, inspection to every two years, tyres to every six months and service to yearly. The editor shows each monthly equivalent. Fuel and pay-as-you-go charging belong under Spending, and the bill editor flags any existing fuel row for review. Accepted costs enter Fixed expenses before allocation; cancellation changes no draft amounts. See [car-checklist behavior](../../docs/mobile-car-checklist-story.md).

1. Install current Node 24 LTS (minimum 24.3; `nvm install && nvm use` if using nvm). Node 22.13+ is also supported. The host's original Node 24.2 is too old for this React Native release.
2. From the **BudgetBuilderDanskeBank repository root**, run `npm ci`, then `npm run dev:mobile`.
3. Install Expo Go on the iPhone. Put the computer and iPhone on the same local Wi-Fi network.
4. Scan Metro's QR code with the iPhone Camera and open it in Expo Go. Allow local-network access if prompted. Keep Metro running; stop with Ctrl+C.
5. If discovery fails, check Wi-Fi isolation, VPN and firewall settings. Budget checks saved plans on entry, so creation and the saved-plan overview require the local backend. The separate sample preview remains available from the error screen while offline.

Android uses the same Metro command and Expo Go QR scanner. No Xcode, Android Studio, cloud build or store release is required for Expo Go.

The project targets Expo SDK 58 to match the installed iOS Expo Go version. Expo Go on a physical iPhone supports the current SDK only. Follow [Expo's upgrade guide](https://docs.expo.dev/workflow/upgrading-expo-sdk-walkthrough/) and align all Expo/React Native dependencies together when upgrading.

After a dependency upgrade, stop Metro and run `npm run start --workspace @budget-builder/mobile -- --clear` from the repository root, then scan the new QR code. The `a` key launches Android through local Android SDK/ADB tooling; it is not needed when opening Expo Go by scanning the QR code on a physical phone.

## Commands (repository root)

| Command                             | Purpose                                                                                             |
| ----------------------------------- | --------------------------------------------------------------------------------------------------- |
| `npm run dev:mobile`                | Start only Metro on the LAN                                                                         |
| `npm run test:mobile`               | Native component/navigation tests (Jest Expo)                                                       |
| `npm run test:mobile:api`           | Mobile feature API against an isolated synthetic HTTP backend; builds shared/backend packages first |
| `npm run typecheck:mobile`          | Native TypeScript check                                                                             |
| `npm run check:mobile`              | Expo dependency compatibility                                                                       |
| `cd apps/mobile && npx expo-doctor` | Full Expo project checks                                                                            |
| `npm run bundle:mobile:ios`         | Export iOS JavaScript/assets to ignored `dist/ios`                                                  |
| `npm run bundle:mobile:android`     | Export Android JavaScript/assets to ignored `dist/android`                                          |
| `npm run format:check`              | Repository TypeScript formatting, including mobile                                                  |

Root `npm test` still runs only backend/shared Node tests. `npm run typecheck` checks all workspaces. Root `npm run build` builds backend/shared packages; native exports are explicit commands above. Lint is not configured. Bundles are not native installers or device tests.

## Structure

- `src/app`: startup, layouts and thin Expo Router routes.
- `src/foundation/components`: reusable presentation primitives.
- `src/foundation/theme`: colors, typography and spacing.
- `src/features/account-selection`: account eligibility/loading hook, account list and history components.
- `src/features/budget-creation`: setup checks, initial manual plan, save/recovery hook and creation UI.
- `src/features/budget-edit`: loads an existing plan and fixed account, saves against the loaded revision and handles save recovery.
- `src/features/budget-editor`: draft hook and validation adapter; composed widgets, bill inputs, confirmed auto allocation, savings review and rollover controls. Its React Native-free `api.ts` exposes draft operations to the synthetic HTTP integration harness.
- `src/features/budget-overview`: saved-budget/spending/activity hooks, summary and tile presentation, Budget-stack pot/activity screens and a transaction-correction container. API requests have a React Native-free public `api.ts` entry for integration tests.
- `src/features/budget-preview`: offline sample-plan factory and preview screen.
- `src/features/budget-shared`: budget list/create requests, DKK formatting, labels and widget palette; no workflow or React Native imports.
- `src/features/shell`: demo screens, navigation bar and colocated navigation tests.
- `src/tests`: cross-feature creation/navigation tests, outside the Expo Router route directory.
- `assets/fonts`: retained Open Sans assets and OFL license. The current interface uses platform system typography with no font-loading gate or runtime font downloads.

Each feature exposes its supported interface through `index.ts`. Routes and other features use these public exports; internal modules import local files directly. The account-selection and budget-creation features also expose `api.ts` as a small React Native-free public entry for setup orchestration and the Node integration harness. Only test mocks target implementation modules directly. Do not export every component from a feature or import another feature's private files.

Screens compose named components; hooks own request/draft state, cancellation and transitions. Display components receive explicit props and callbacks, with styles and prop types in the same file. Keep financial algorithms in budget-core and foundation components domain-agnostic. Creation, editing and preview share the editor; overview reads saved contracts without importing draft state. See [refactor criteria and verification](../../docs/mobile-feature-refactor-story.md).

The Figma reference is [Your money, organised](https://www.figma.com/design/0ka6z9Ob7PgioGkZfnEN4V?node-id=194-9). Layout adapts to native safe areas and scalable text. Create budget opens account selection; Continue opens manual setup for an eligible account. Saving returns to Budget with the new plan selected.

## Device verification checklist — pending

Physical iPhone and Android testing has not been performed. No simulator is installed on the verification host. Before accepting device UX:

- Cold-launch on Budget and switch through all tabs; verify selected announcements with VoiceOver/TalkBack.
- Test Create budget → account selection → manual entry → save → saved plan; also test cancelling, invalid amounts and failed saves without losing inputs.
- Check portrait/landscape, home indicator/notch, scrolling and the largest accessibility text size.
- Check header wrapping, tab labels, at least 44 × 44 touch areas and all text contrast.
- Reopen with Metro serving the bundle; system typography must render immediately with no font download.

Automated results and remaining limitations are recorded in `docs/mobile-shell-verification.md` at the repository root.

## Connect account selection to the local backend

From the repository root, run `npm run dev:backend:lan` on a trusted private Wi-Fi network. This explicitly binds the demo backend to all local interfaces; the normal `npm run dev:backend` remains loopback-only. This is unauthenticated demo data, never a public deployment or a real bank connection.

Create ignored `apps/mobile/.env` from `.env.example` and set `EXPO_PUBLIC_API_URL=http://<your-Mac-Wi-Fi-IP>:3001`. The phone cannot use the Mac's `localhost`. Use `ipconfig getifaddr en0` on macOS to find the Wi-Fi IP. This public setting is bundled into the app; never put secrets in it. Restart Metro after changes. If port 3001 is already occupied, use `PORT=3002 npm run dev:backend:lan` and the same port in the mobile URL. The local verification setup uses port 3002.

`npm run dev:mobile` builds shared contracts and budget-core before starting Metro. For tests or exports after a fresh checkout, run `npm run build --workspace @budget-builder/contracts` followed by `npm run build --workspace @budget-builder/budget-core`. Existing schemas validate every response. Profile, accounts and budgets must all load before an account becomes selectable; a budget-list failure cannot bypass account exclusivity. Requests time out after 10 seconds and are cancelled when leaving the screen. Account selection is transient and creates no saved budget.

Use Create budget → Select an account → Continue → enter the monthly plan → Create budget. Test unavailable accounts, empty results, failed-save retention and retry. A lost save response offers a saved-budget check before resubmission. Physical iPhone verification is separate from successful exports; see [slice verification](../../docs/mobile-account-selection-story.md).

## Try the widget editor offline

Open Budget → **Preview sample widgets**. Edit amounts directly; widget labels are fixed as Income, Fixed expenses, Budget and Savings. Settings and colour selection are removed. The Rollover widget saves a month-end preference for each Budget pot; it clearly states that automatic processing is unavailable. The fixed-expense amount opens bill rows with add/remove controls. Savings uses a fixed green background. The fixed-expense amount remains tappable after entering bills. Overlays retain draft edits when closed. Compact widgets use a decorative leading icon, a left-aligned fixed label/action column and a right-aligned amount/remainder column with stable, restrained amount fields with accessible monthly DKK labels; The information button beside the creation title holds the setup explanations and source-history details. Amount inputs accept non-negative DKK with up to two decimal places, using a comma or dot without grouping separators. The initial pots remain editable; adding extra pots is not offered in the mobile editor. The summary shows exact totals and over-allocation, and invalid input remains editable. Rollover offers Add to savings, Add to next month’s Budget, or Keep unallocated. These choices configure month-end preferences without changing current allocations or saving automatically. View monthly totals includes the optional manual Update savings review. Cancelling keeps the draft unchanged.

The sample amounts are fictional, not generated from an account. Review draft validates locally; nothing is saved. Back/swipe removal asks before discarding edited drafts. The preview remains separate from the account-backed manual creation flow. It never saves sample values automatically.

Device verification still needs keyboard avoidance, narrow layouts, large text, screen-reader overlay/color announcements, savings modal focus and discard navigation. See [widget-editor criteria](../../docs/mobile-widget-editor-story.md).

## Manual budget creation

The customer reviews an editable latest-salary prefill when available and enters allocation amounts in DKK with up to two decimal places, including explicit zero where appropriate. Optional spending-pot rollover settings validate a destination and savings target; only preferences are saved. Month closure and rollover execution remain unavailable.

Live guidance beneath each widget amount and in the fixed-expense overlay shows income minus all entered allocations. Blank pot amounts remain incomplete and the counter says “Based on amounts entered so far”; invalid nonblank amounts suspend it. Complete income is required. Other allocations are never filled or redistributed automatically, and saving still requires valid complete inputs. See [allocation-guidance criteria](../../docs/mobile-allocation-guidance-story.md).

Saving freezes the draft until the response arrives. Failures retain inputs; account conflicts and uncertain write outcomes offer a read-only check for an existing saved budget. No automatic resubmission or account switching occurs. Back/swipe confirms discarding an edited draft. Success returns to the new saved plan; other budgets remain separately selectable. Re-entering Budget refreshes the backend list.

The saved overview leads with Left to spend this month, About guidance for the next seven days (or remaining days), a smaller daily guide and days left. Spending and Fixed expenses show booked, pending and unconfirmed movements separately. Matched bills reduce Fixed expenses; other eligible debits reduce Spending. Known pending and unknown-status debits reduce the remainder immediately without being called booked spending. The source snapshot date and account are explicit; the supplied source opens on 3 September 2026. The current plan is applied to the demonstration month with zero opening carry-in. Missing amounts, direction, dates, targets or coverage keep numeric guidance provisional and visibly marked for review. Unknown source amounts remain unknown; unresolved movements may change the displayed remainder.

Pot details and all-account activity are native child routes in Budget, preserving the bank header and tabs. Back returns to the selected overview; background refresh retains its mounted scroll surface. Activity is automatic and paginated separately from the server’s full calculation inputs. View classification explains automatic decisions and source notes. Optional accepted corrections assign an expense, mark a transfer, confirm a refund, or restore automatic attribution. Pending saves block closure; stale/uncertain outcomes retain choices and require a latest-classification read before retry. Plan conflicts require refreshing the budget.

Summary/activity share a snapshot version. Changing plans, source inputs or corrections invalidates older activity pages; re-entry restarts activity from page one. Saved plans remain available when spending reads fail. The existing Refresh budgets action and the independent spending/activity retry controls remain available.

Default memory storage lasts until server restart. Durable correction storage requires the generated PostgreSQL migration to be applied through a separate explicit action. Forecasts, accumulated/reserved balances, persisted closed-month history and rollover execution remain deferred. See [spending delivery](../../docs/mobile-spending-story.md) and the [earlier overview slice](../../docs/mobile-saved-overview-story.md). Native device verification remains pending.

Fixed-expense bill rows offer Monthly, Quarterly, Every 6 months, Yearly and Every 2 years inside the overlay. Enter the amount per payment; the row shows its monthly equivalent and the header shows Set aside per month. Choosing frequency never replaces the payment amount. Saved plans display both frequency and monthly allocation. More info explains rounding and the absence of payment scheduling/catch-up funding.

Mobile pages and full-screen budget overlays use the same leading back arrow beside the title, with a 44 × 44 touch target and the screen-reader label “Back”. Existing discard confirmation remains in the routes; the control is disabled while creation is saving.

Inside Fixed expenses, Add bill focuses the new bill name and scrolls it into view. Next (or the keyboard submit action) moves to its amount. OK dismisses the keyboard without closing the overlay; Done becomes available once editing and the keyboard have ended. The back arrow remains available in the header. Physical-device keyboard, scrolling and accessibility verification is still pending.

## Edit a saved budget

Scroll to the bottom of the saved Budget overview and choose **Edit budget**. Edit the existing plan name, allocations, bills and rollover settings, then choose **Save changes**. The account stays fixed and previous suggestions are kept with the saved rows. Back asks before discarding an edited draft. If a save conflicts or cannot be confirmed, check the latest saved plan. Reloading a newer revision asks before discarding local edits.

## On-demand bill suggestions

In account-backed creation, the first Add bills tap opens the editor and requests bill suggestions. You can type or close while it loads. Clear recurring patterns fill only the original empty, untouched editor; possible bills or late results remain separate until Add found bills. Reopening reuses the draft cache. Explicit refresh/retry preserves edits and removals. Leaving creation cancels the request; another account starts a new draft. Nothing persists before Create budget, and offline preview/saved overviews never run discovery.

Source history, evidence and uncertainty remain visible. Unknown amounts stay blank; unknown frequencies default to editable Monthly planning, with original uncertainty retained in source details. Accepted bills retain original evidence and stable merchant keys when renamed, including Rent/Husleje and Netflix aliases. Known pending evidence can offer a Possible bill, but never auto-confirms recurrence. Manual bills remain available if discovery fails. Rules-based suggestions do not establish detection accuracy on representative banking data. See [acceptance criteria and verification](../../docs/mobile-bill-suggestions-story.md).

## Visual design

The saved Budget dashboard uses a centered semicircle. With activity coverage, it shows the overall daily guide and the share of the monthly everyday allowance left. For the current month, green means On pace, amber means Spending faster than planned, and red means Over budget. Pace compares used allowance, including known commitments, with the share for elapsed days at the snapshot. Provisional snapshots use grey and show Pace unavailable. The monthly remainder sits beneath the semicircle. The activity date and provisional status appear by Budget details. Groceries leads with a daily guide. Fun leads with the next seven days or the remaining days in a short final week. Each card keeps its monthly remainder and progress below its guide. On the last day of a covered month, the overall and category cards show the monthly remainder or overspend once, and pot details omit the daily and weekly guide lines. Current months without confirmed coverage show the overall daily plan inside a neutral semicircle, with the monthly planned total below it. For the current month, the daily Groceries and weekly Fun plans use the full calendar month. The cards show monthly allocations and omit activity-based progress indicators. Budget details holds the combined planned amount and coverage dates. Income, Fixed expenses and Savings are grouped under Monthly plan. Budget details retains the source explanation, refresh and access to monthly classifications. The separate account preview shows the five latest transactions with readable dates and account context. Show more appends five at a time. Historical previews show activity for the selected month. This presentation supports US-06, US-10 and FR-04.

The native interface now uses Apple-inspired system typography, light surfaces, rounded tinted tiles, blue capsule actions and an inset icon tab bar, drawing on MobilePay’s simpler tile-based design. See [visual refresh criteria and verification](../../docs/mobile-visual-refresh-story.md). Existing workflows and money semantics are preserved; physical-device visual and accessibility checks remain pending.

## Budget screen simplification — 12 November 2026

For US-02/04/06/10 and NFR-02, budget screens prioritise amounts and actions. Add a pot and its type buttons are removed without changing stored multiple-pot support. Each widget shows only a compact remainder below its amount; missing-input validation remains in fields and the summary; the global allocation remainder is shown beneath each widget amount, and the bill overlay retains guidance while editing. Month-end rules appear in Rollover; supplementary figures are under View monthly totals. Savings review and save validation remain available.

The saved overview shows compact account/snapshot context, spending guidance and shorter pot cards. Detailed breakdowns remain in pot routes. Read more holds source coverage, attribution defaults, calculation explanations, last-save date and prototype limitations. Overspending, review counts, missing-data limitations and failures remain visible. Account history and preview explanations also use Read more; suggestion metadata uses a disclosure inside the bill overlay. Information overlays scroll, support the back arrow and platform-back dismissal and restore accessibility focus to their trigger. Native device focus, large-text and narrow-layout verification remains pending.

See [cleanup acceptance criteria](../../docs/mobile-budget-simplification-story.md).

Spending resilience (US-06/10): successful spending responses always contain numeric remainder and weekly/daily guidance. A provisional label and visible limitations distinguish incomplete inputs from complete calculations. Pending/unconfirmed debits with known amounts reduce only the allowance for their dated month. Earlier-month reservations remain in those monthly views; undated records are separate review items. This is not a forecast or a guarantee that unknown expenses are covered. API failures still use retry/recovery rather than inventing spending data.

## Setup refinement and simulator verification — 12 November 2026

Latest main salary is loaded through the public creation API independently from eligibility. A failed/no-salary lookup leaves manual entry available. The editor only fills an untouched salary amount once, keeps salary provenance in Read more and never overwrites edited or cleared input. Read more holds its payment date and explanation; other income is added by editing the total.

Each widget again shows the global allocation remainder below its amount; no separate top allocation card remains. Fixed-expense rows keep name, payment amount, compact frequency and Remove. Monthly equivalents appear only for non-monthly bills; evidence and discovery/refresh details are collapsed. Unknown suggestion frequencies default Monthly without confirmation, while source metadata stays unknown and detected non-monthly frequencies persist.

At enlarged text sizes, widget fields stack and the bill total joins scrolling content. The fixed bank brand and tab labels cap scaling to retain usable navigation; bill overlay heading, total and sticky actions also use bounded scaling while editable content remains scalable. A modal-local safe-area provider keeps the header below the status bar. Jest uses the library's official safe-area mock to supply native metrics in component tests.

The iPhone 17e / iOS 27.2 flow was exercised using the Xcode plugin plus Device Hub accessibility actions: account selection, salary prefill/editing, per-widget guidance, bill discovery, Netflix Monthly default, preserved amount on Quarterly selection, manual monthly bill, keyboard dismissal and save to a numeric spending overview. Largest accessibility text was inspected in the offline editor; original text size was restored. Physical-device testing and VoiceOver remain separate. See [criteria and verification](../../docs/mobile-setup-refinement-story.md).

Fixed-expense cards and details show “All bills are paid” when a positive allocation has an exact zero remainder with booked activity and no pending/unconfirmed commitments, review items or calculation limitations. Pending/uncertain zero remainders show “Bills pending”/“Review bill status”; empty allocations and overspent allowances are never labelled paid. This describes recorded budget progress, not execution or confirmation of scheduled payments.

Overspent fixed-expense amounts retain their signed remainder in the overview and details. They are not clamped to DKK 0, which would make an overdrawn allowance look settled. The existing over-allowance and provisional warnings remain visible.

## Monthly overview navigation

Budget log opens a newest-first summary of active months. Each month shows the savings allocation in the current plan and the everyday spending remainder or overspend where source coverage supports it. Coverage gaps and provisional amounts are labelled. The log starts with six months and loads older months on request. August pending amounts do not reduce September. The selected month is preserved in pot details, activity, classification reloads and Back navigation; changing budgets resets to the source month. Past months appear in their own section of Budget log. Opening a past month shows a Monthly recap with the everyday spending remainder or overspend, planned savings, and compact spending pot rows. The recap shows the monthly plan and explains the coverage gap when activity is unavailable. Historical view · Current plan applied remains visible. Missing dates have a separate Review undated records action. Monthly views use the current plan and latest source state, not frozen historical plans or completed month-end results. See [monthly view criteria](../../docs/monthly-budget-views-story.md).

## Active-month Budget log — 12 November 2026

Budget log replaces the previous month slider. The native log screen preserves the bank header and Budget tab, lists only active months vertically and opens their overview on tap. Actual immutable creation time in Copenhagen determines the start month; importing older bank records does not create older budget months. November-created budgets therefore list November, while July–September source data remains outside budget history. The monthly summary still identifies the September source snapshot and warns that November data is missing; no missing data is silently made into confirmed zero spending.

Selecting a log entry retains its period in pot details, activity and Back. No global log tab, migration, closed-month persistence or change to the source file is introduced. See [criteria and verification](../../docs/budget-log-story.md).

Budget setup uses a compact single-row navigation/title header. Monetary displays use Danish separators and a trailing `kr.`. Main widget amount inputs show grouped values while idle, raw draft text while focused, and retain exact øre values. A single shared remainder follows the editor widgets.

Fixed-expense editing shows each bill as a compact widget with an editable name and amount, payment frequency, Remove, and an optional Details disclosure. The compact monthly total stays above the list and yields space to keyboard editing. Bill suggestions and source explanations remain available without dominating the bill list.

Creation has two steps. Allocate the complete income on Step 1 and tap Next once the entries are valid and nothing is left to allocate. Step 2 starts with a read-only monthly summary and shows the linked account in the header. Monthly breakdown reveals bills, payment frequencies, monthly equivalents and additional allocation rows. Possible bills are flagged even when the breakdown is closed. Compact rollover choices sit above Create budget. Back preserves draft entries and rules. Only the final action saves. Save failures and uncertain outcomes retain recovery controls on Step 2.

Setup fields with keyboard confirmation share their raw draft value with an editable bubble next to OK above the keyboard. The source field scrolls only when obscured, with 24-point clearance above the keyboard editor and temporary bottom padding for the lowest fields. OK ends editing and retains the existing blur-based allocation updates.

In the default synthetic backend, **More → Demo timeline** offers **Next day**, a delayed-data scenario and **Reset demo date**. Return to Budget after making a change. The demo starts on 1 December 2026 with zero purchases and reveals example purchases on 2, 4 and 7 December.

### Transportation (US-04, US-06, US-13)

Auto Budget includes an editable **Transportation** pot. Use **Add Transportation** if a manual draft or older plan does not have one. Recognized fuel, pay-as-you-go vehicle charging, parking and individual fares count toward Transportation. The pot has a weekly guide and supports rollover. The synthetic December timeline includes a DSB ticket on December 3.

**Missing amounts** in spending history shows unavailable amounts separately. Recognizable merchants can still have a category. Missing amounts do not affect spending totals or appear as category-only notifications.

In Auto Budget, expand **Monthly estimates** to override grocery or transport
amounts or include confirmed extra pay. Extra pay becomes an editable monthly
income row and remains in the saved plan until edited. Review the [adaptive
allocation rules](../../docs/one-tap-auto-budget-story.md) for high bills.
