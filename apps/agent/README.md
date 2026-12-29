# Local budget agent

The TypeScript backend starts an isolated Python worker on demand. Google ADK runs Qwen through LiteLLM against Ollama's OpenAI-compatible **loopback** endpoint. No cloud API key or Python web server is required. The model receives normalized merchant labels only. The backend retains identifiers, dates, amounts and all authority over calculations and writes.

## Setup on macOS

Use the repository's supported Node version, Python 3.13 and Ollama. Run from the repository root after installing the npm dependencies.

```sh
python3.13 -m venv apps/agent/.venv
apps/agent/.venv/bin/python -m pip install -r apps/agent/requirements.txt
npm run build
```

**Terminal 1 — start Ollama**

```sh
npm run dev:agent
```

**Terminal 2 — pull the model and start the synthetic backend**

Keep Ollama running. The backend starts the Python worker on demand.

```sh
ollama pull qwen2.5:1.5b &&
  BANK_DATA_FILE='' BUDGET_STORAGE=memory BUDGET_AGENT=local PORT=3001 npm run dev:backend
```

**Terminal 3 — start the mobile app**

```sh
EXPO_PUBLIC_API_URL=http://127.0.0.1:3001 npm run dev:mobile
```

Press **i** to open the iOS simulator. On a device, use the backend's LAN address as described in the [mobile guide](../mobile/README.md). Never expose Ollama to the LAN.

The built-in demo has twelve complete months (December 2025 through November 2026) of synthetic rent, insurance, groceries, fuel, fares and leisure spending. The worker can help recognize labels such as Atlas Bowling, while ambiguous person-to-person payments remain available for review.

Open **Create budget**, choose an available account and tap **Auto Budget**. Choose a budget preference and tap **Fill budget**. Adjust the amounts as needed, tap **Next** to review, then tap **Create budget** to save and open the overview. Starting on December 1, use **More → Demo timeline → Next day** four times to reach December 5. Return to Budget and open **Notifications** to review the 200 DKK MobilePay purchase. Choose a pot and save to update the count and spending totals.

## Configuration and limits

- The synthetic runtime requests local inference by default. File-backed demos use rules unless you explicitly set `BUDGET_AGENT=local` for approved demo data. Set `BUDGET_AGENT=off` to disable inference. Auto Budget uses rules-based evidence when the local worker is unavailable.
- Each worker receives up to 24 distinct labels, each at most 80 characters. Sessions are isolated per label. Labels may contain names, so keep the input synthetic or approved. Do not enable cloud fallback, tracing or payload logging.
- One local run can execute at a time. Busy, missing, invalid, timed-out (35 s) or cancelled inference yields no model classifications. Unprocessed purchases stay in review. Only categories corroborated by merchant-type words can enter the draft or be displayed as hints.
- This is a local development feature. No hosted Python runtime, model deployment or database migration is included.

## Verification

Run `npm run test:agent` for offline Python validation, `npm run test:agent:live` for the synthetic draft-to-notification journey with Ollama and `npm run evaluate:agent` for the live synthetic comparison with Ollama. Run `npm test`, `npm run test:mobile`, `npm run test:mobile:api`, `npm run typecheck` and `npm run check:contracts` for the integration. The worker has no separate build, lint or typecheck command.
