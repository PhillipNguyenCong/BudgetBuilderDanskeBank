# Budget Builder for Danske Bank

A bachelor-project prototype exploring how customers can create and adjust separate budgets, understand spending changes and anticipate cash-flow shortfalls. Budget intelligence appears through forecasts, warnings and short explanations rather than a chatbot.

## Quick start with local AI

Use macOS with **Node 24.3+**, **Python 3.13**, **Ollama**, and an iOS Simulator with **Expo Go for SDK 58**. Run each command from this repository's root.

**First-time setup**

```sh
npm ci
python3.13 -m venv apps/agent/.venv
apps/agent/.venv/bin/python -m pip install -r apps/agent/requirements.txt
npm run build
```

Open three terminals in the repository root and leave each process running.

### Terminal 1 — Run the AI agent runtime

```sh
npm run dev:agent
```

This starts Ollama on `127.0.0.1:11434`. If Ollama is already listening there, use the running instance.

### Terminal 2 — Download the model and run the backend

```sh
ollama pull qwen2.5:1.5b &&
  BANK_DATA_FILE='' BUDGET_STORAGE=memory BUDGET_AGENT=local PORT=3001 npm run dev:backend
```

After the first successful download, you can run just the backend command. The backend launches the Python worker when the app requests AI assistance.

### Terminal 3 — Run the app

```sh
EXPO_PUBLIC_API_URL=http://127.0.0.1:3001 npm run dev:mobile
```

Press **i** in the Expo terminal. In the app, go to **Budget → Create budget**, select the demo account, and tap **Auto Budget**. Choose Saving, Balanced or Spending and tap **Fill budget**. Edit the filled amounts if needed, tap **Next** to review, then **Create budget** to save. The synthetic backend keeps budgets in memory for the current run.

To check the AI, run `ollama list` to confirm the model is installed and `npm run test:agent:live` to exercise the local worker. See the [agent guide](apps/agent/README.md) for the full demo and [phone setup](apps/mobile/README.md) for LAN configuration.

## Run the file-backed demo in VS Code

This two-terminal setup uses rules-based Auto Budget by default. For local AI with synthetic data, follow the [three-terminal quick start](#quick-start-with-local-ai).

Use Node 24.3 or later. Open `BudgetBuilderDanskeBank` in VS Code and boot the iOS Simulator with Expo Go installed.

**Terminal 1 — backend**

```sh
cd "$HOME/Documents/Danske Bank Project/BudgetBuilderDanskeBank"
npm ci
npm run build
PORT=3002 BUDGET_STORAGE=memory BANK_DATA_FILE="$PWD/apps/backend/.env.demo-data.json" npm run dev:backend
```

**Terminal 2 — app**

```sh
cd "$HOME/Documents/Danske Bank Project/BudgetBuilderDanskeBank"
EXPO_PUBLIC_API_URL=http://127.0.0.1:3002 npm run dev:mobile
```

Keep both terminals running. Press **i** in Terminal 2 to open the simulator. If Expo asks to use another Metro port, press **Enter**.

- **Budget log** shows Hverdagskonto's five past months.
- **New budget → NemKonto → Continue** opens a new budget.

### Run on an iPhone using Personal Hotspot

On your iPhone, turn on **Settings → Personal Hotspot → Allow Others to Join**. On your Mac, select your iPhone from the Wi-Fi menu. Install Expo Go on the iPhone. [Apple hotspot setup](https://support.apple.com/en-ie/guide/mac-help/mchl7403f0ee/27/mac/27).

Stop the previous demo commands with **Ctrl+C**. If this is your first run, run `npm ci` and `npm run build` first.

**Terminal 1 — backend**

```sh
cd "$HOME/Documents/Danske Bank Project/BudgetBuilderDanskeBank"
PORT=3002 BUDGET_STORAGE=memory BANK_DATA_FILE="$PWD/apps/backend/.env.demo-data.json" npm run dev:backend:lan
```

**Terminal 2 — app**

```sh
cd "$HOME/Documents/Danske Bank Project/BudgetBuilderDanskeBank"
MAC_IP=$(ipconfig getifaddr en0) &&
  echo "Backend health: http://$MAC_IP:3002/health" &&
  EXPO_PUBLIC_API_URL="http://$MAC_IP:3002" npm run dev:mobile
```

Scan the QR code with the iPhone Camera and open it in Expo Go. Allow **Local Network** access when prompted. Use the same Expo account in the CLI and Expo Go. [Expo device setup](https://docs.expo.dev/get-started/start-developing/).

If the app cannot reach the backend, open the printed health URL in Safari on the iPhone. If Safari cannot reach it either, try connecting both devices to the same Wi-Fi network.

## Run the mobile app on the default port

Use Node 24 LTS (24.3 or later). Run the commands from the repository root.

### iOS Simulator on Mac

1. Boot an iOS Simulator and install Expo Go for the project's Expo SDK 58.
2. Install dependencies, build the shared packages and backend, then start the backend in your first terminal.

   ```sh
   npm ci
   npm run build
   npm run dev:backend
   ```

3. Keep the backend running. In a second terminal, start Expo with the local API address.

   ```sh
   EXPO_PUBLIC_API_URL=http://127.0.0.1:3001 npm run dev:mobile
   ```

4. Press `i` in the Expo terminal to open the app on the simulator. The app opens on **Budget**. Choose **Create budget** to set up a plan. The default backend address is `http://127.0.0.1:3001`. If you change the backend port, use the same port in `EXPO_PUBLIC_API_URL`.

### Physical phone with Expo Go

1. Install Expo Go and connect your phone and Mac to the same trusted Wi-Fi network. Run `npm ci` and `npm run build` if you have not already done so.
2. In your first terminal, run `npm run dev:backend:lan`. Keep it running.
3. Get the Mac's Wi-Fi IP with `ipconfig getifaddr en0`. In a second terminal, replace `192.168.1.10` with that IP and start Expo.

   ```sh
   EXPO_PUBLIC_API_URL=http://192.168.1.10:3001 npm run dev:mobile
   ```

4. Scan the Expo QR code with the iPhone Camera or the Android Expo Go scanner. Keep both terminals running. [Mobile setup and troubleshooting](apps/mobile/README.md).

### Start the backend with the demo JSON

From the repository root, run `npm ci` and `npm run build` on first setup. Then start the backend with the July–November 2026 demo file:

```sh
BUDGET_STORAGE=memory BANK_DATA_FILE="$PWD/apps/backend/.env.demo-data.json" npm run dev:backend
```

If your approved demo JSON is elsewhere, substitute its absolute path for `$PWD/apps/backend/.env.demo-data.json`. To use the built-in synthetic fixture, run `npm run dev:backend` with `BANK_DATA_FILE` unset in both the shell and `apps/backend/.env`. Restart the backend after changing the JSON or its path. For the app, use the simulator command above or the hotspot commands below. [Backend demo setup](apps/backend/README.md#run-locally).

The activity file supplies bank records. In the default in-memory mode, create a budget in the app on each fresh backend run. **Budget log** starts in the month the budget was created, so importing July–November activity alone does not populate five months of budget history. **Preview sample widgets** is available with Expo alone.

### Personal Hotspot on port 3001

1. On the iPhone, turn on **Settings → Personal Hotspot → Allow Others to Join**. On the Mac, join the iPhone's hotspot from the Wi-Fi menu.
2. Stop any previous backend or Expo process you started for this demo with **Ctrl+C**. In the first terminal, start the demo backend from the repository root.

   ```sh
   BUDGET_STORAGE=memory BANK_DATA_FILE="$PWD/apps/backend/.env.demo-data.json" npm run dev:backend:lan
   ```

3. In the second terminal, start Expo using the Mac's IP address on the hotspot.

   ```sh
   MAC_IP=$(ipconfig getifaddr en0) &&
     EXPO_PUBLIC_API_URL="http://$MAC_IP:3001" npm run dev:mobile
   ```

4. Scan the Metro QR code with the iPhone Camera, open it in Expo Go and allow **Local Network** access if prompted.

Keep both terminals running. If the app cannot connect, open `http://<Mac-IP>:3001/health` in Safari on the iPhone, using the address printed by `ipconfig getifaddr en0` on the Mac. If the command gives no address, check the Mac's Wi-Fi details. If Safari still cannot reach the backend over the hotspot, connect both devices to the same trusted Wi-Fi network. To use port 3002, add `PORT=3002` to the backend command and change the app and health URLs to port 3002.

## Project documentation

- [Agent instructions](AGENTS.md): working rules, architecture boundaries, verification and safe data handling.

- [Architecture](Architecture.md): foundation and feature boundaries, backend responsibilities and data flow.
- [Budget creation flow](docs/budget-creation-flow.md): AI suggestions, optional automatic rollover and the month-end prompt.
- [Domain model](domain-model-notes.md): core concepts, allocation rules and monthly rollover, with [Mermaid source](domain-model.mmd) and [image](domain-model.png).

- [Personas](docs/personas.md): preliminary audience hypotheses and validation questions.
- [Requirements](docs/requirements.md): functional requirements and proposed quality targets.
- [User stories](docs/user-stories.md): MVP stories in customer-journey order, with acceptance criteria and requirement links.
- [Delivery and evaluation plan](docs/delivery-plan.md): implementation order, testing and open decisions.

These documents are the initial planning baseline, not evidence that functionality has been implemented or evaluated. Personas and quantitative quality targets require validation with the supervisor and representative users.

## Agreed scope

- Multiple independent budgets; each uses exactly one user-owned account. An account belongs to at most one budget at a time.
- Named virtual savings, spending and fixed-expense subaccounts divide the monthly take-home salary.
- Monthly and weekly spending allowances, with a supplementary daily guide. Positive month-end leftovers follow a saved preference when automation is enabled; otherwise the monthly summary asks where they should go.
- Reviewable suggestions for income, fixed expenses, variable expenses and savings.
- DKK reporting, explicit data-quality limitations and protection against double counting.
- A transparent rules-based forecast first; any later statistical or AI-assisted approach must be compared with that baseline.
- Demonstration data only; no payment execution or live bank integration in the initial prototype.

## Repository structure

```text
apps/
  agent/               # Local Google ADK merchant classification worker
  web/                 # Responsive React + TypeScript + Vite web application
  backend/             # TypeScript backend hosted on Vercel
  mobile/              # React Native / Expo application (first frontend delivery)
packages/
  budget-core/         # Framework-independent budget calculations
  contracts/           # Shared API types and validation schemas
database/
  migrations/          # PostgreSQL schema migrations
docs/                  # Personas, requirements, stories and delivery plan
```

Neon is the PostgreSQL database provider. Both clients use the backend API; only the backend accesses Neon and runs authoritative calculations. The native mobile shell is the first frontend delivery. Responsive web implementation is deferred.

Current status: the backend foundation implements normalized account/transaction/payment reads, budget create/edit APIs and a centralized live-budget snapshot calculation. Shared contracts and budget-core are initialized. Local development/tests default to memory with a cached synthetic JSON provider; a PostgreSQL budget adapter and generated migration are available by explicit opt-in. No migration was applied, bank dataset uploaded or deployment performed. The native mobile shell provides four tabs, account selection, manual budget creation and a saved-plan overview; web remains a scaffold. See [backend commands](apps/backend/README.md), [OpenAPI](docs/openapi.json) and [foundation acceptance criteria](docs/backend-foundation-story.md).

## Working with the documentation

Keep requirement and story IDs stable. Update acceptance criteria when a decision changes and link implementation work and tests to the relevant IDs. Record assumptions separately from observed results. Completed unit tests alone do not demonstrate forecast accuracy or usability.

This is a fresh repository. The previous bachelor-project repository is not an implementation template or source of current requirements. The agreed directory structure is recorded above. The architectural direction is recorded in Architecture.md. Agent working rules are recorded in AGENTS.md. Variable spending forecasting and persisted closed-month history/rollover execution remain subsequent work. Rules-based transaction attribution and snapshot spending guidance are now implemented.

## Continuous integration

The [GitHub Actions workflow](.github/workflows/ci.yml) runs on pull requests and pushes to `main` using Node 24 and the npm lockfile. It checks formatting, TypeScript, backend/shared builds, OpenAPI drift, Expo dependency compatibility, backend/shared and mobile tests, synthetic mobile API integration, and iOS and Android bundle exports. The Expo check uses the installed SDK's bundled compatibility table so changes to Expo's online recommendations do not change the result for a fixed lockfile. CI uses no database credentials or deployment tokens.

The coverage jobs support NFR-07 by running the test suites and publishing coverage reports as Actions artifacts. Test failures fail CI. Coverage percentages are informational.

| Local command | Coverage reported |
| --- | --- |
| `npm run test:coverage` | Line, branch and function coverage in backend, contracts and budget-core runtime sources. The runner lists any runtime source files omitted from the Node coverage report. |
| `npm run test:mobile:coverage` | Statement, branch, line and function coverage across mobile sources, including untested files. Run `npm run build` first on a fresh checkout. |

## Implemented mobile flows

Use **Edit budget** at the bottom of a saved overview to update that plan. The linked account is fixed. **Save changes** returns to the refreshed overview. See [US-13](docs/user-stories.md#us-13--edit-a-saved-budget).

The backend now exposes the current demo profile at `GET /api/v1/me`, sharing its source with owner-scoped account, transaction and payment reads. Configure the approved local file through ignored backend settings; no user database or login is introduced. See [demo-user delivery](docs/demo-user-story.md).

Mobile Create budget now follows account selection → widget entry → Create budget → saved-plan overview. The latest eligible main salary is prefilled and editable; spending and savings stay blank until manual entry or explicit acceptance of a proposal. The first Add bills tap discovers editable recurring bills from the selected account; clearer patterns fill an untouched bill editor and possible bills need explicit review. Suggestions are cached in the draft, preserve manual edits and never save automatically. Savings changes require explicit input/review, and optional rollover preferences are saved without executing month-end movements. Saved budgets are loaded when returning to Budget. Full AI budget generation remains deferred. See [on-demand bill discovery](docs/mobile-bill-suggestions-story.md).

Account-backed [Auto Budget](docs/one-tap-auto-budget-story.md) uses up to twelve complete months of history. Saving, Balanced and Spending adjust Fun and Savings after essentials. Cancel keeps the draft intact. Review the editable amounts before saving with **Create budget**.

Auto creation asks whether the customer has a car. Yes opens four optional cost rows after bill discovery: insurance, vehicle tax, syn and tyre changes. Service sits under Other car costs. Existing costs are prefilled and unknown new costs can stay blank. Fuel and pay-as-you-go charging belong in Spending. See [car-checklist criteria](docs/mobile-car-checklist-story.md).

The editor shows live “left to allocate” guidance based on entered amounts. Manual edits never silently redistribute income; the confirmed auto-budget action is explicit. See [allocation guidance](docs/mobile-allocation-guidance-story.md).

The offline **Preview sample widgets** entry remains available. For physical phones, use the opt-in LAN setup in [mobile instructions](apps/mobile/README.md). See [manual creation criteria and verification](docs/mobile-budget-creation-story.md). Default memory storage loses saved budgets on backend restart; no shared database migration or deployment is part of this delivery.

The saved Budget screen now leads with spending remaining this month, next-seven-days and daily guidance using the linked account’s source-date snapshot. Transactions appear automatically, with explainable attribution, uncertainty states and optional persisted corrections. Matched bills reduce Fixed expenses; other eligible debits reduce Spending. Known pending and unconfirmed debits reduce the relevant remainder immediately and remain labelled separately from booked spending. Spending/Fixed expenses pots open native Budget-stack details and activity without losing the bank header or tab bar. The supplied source ends on 3 September 2026; budgets start in their actual Copenhagen creation month, and later months without source data remain explicitly provisional; this is a demonstration snapshot with zero configured opening carry-in. Forecasts, accumulated balances, persisted closed-month results and rollover execution remain unavailable. See the [live-budget criteria](docs/mobile-live-budget-story.md), [spending delivery](docs/mobile-spending-story.md) and [earlier saved-plan slice](docs/mobile-saved-overview-story.md).

The mobile frontend uses focused account-selection, creation, editor, overview, preview and shared-budget features. See the [mobile structure](apps/mobile/README.md#structure) and [maintenance verification](docs/mobile-feature-refactor-story.md).

Salary prefill and compact bill defaults are documented in [editor setup refinement](docs/mobile-setup-refinement-story.md). Salary discovery uses explicit booked salary credits, never all account credits or the account balance.

The Budget overview now opens a vertical Budget log of active months, newest first. Pending movements stay in their dated month; undated items have a separate review view. Only the creation month through the current calendar month is selectable. Reconstructed historical summaries explicitly use the current plan and retain month context in details/activity. This is not month closure or frozen historical accounting. See [monthly overview criteria](docs/monthly-budget-views-story.md).

The [Budget log decision](docs/budget-log-story.md) replaces the earlier source-history slider: importing July/August records does not create budget history before the budget existed. A budget created in November starts its log in November, even when the demonstration source ends in September.
