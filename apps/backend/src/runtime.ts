import { localClassifier } from './infrastructure/local-agent.js';
import { createDemoTimeline } from './infrastructure/banking/demo-timeline.js';
import { readFileSync } from 'node:fs';
import { billPredictor } from '@budget-builder/budget-core';
import { loadMerchantRelease } from './infrastructure/banking/merchant-model.js';
import { createApp } from './app.js';
import { MemoryBudgetRepository } from './features/budgets/memory-repository.js';
import { PostgresBudgetRepository } from './features/budgets/postgres-repository.js';
import { JsonBankDataProvider } from './infrastructure/banking/json-bank-data-provider.js';
import { demoIdentity, DEMO_USER_ID } from './infrastructure/identity/demo-identity.js';
import { PostgresCorrectionRepository } from './features/spending/postgres-repository.js';
import { createHverdagskontoDemo } from './infrastructure/banking/hverdagskonto-demo.js';
export function createLocalRuntime(environment: NodeJS.ProcessEnv = process.env) {
  const identity = demoIdentity(environment);
  const mode = environment.BUDGET_STORAGE ?? 'memory';
  if (mode !== 'memory' && mode !== 'postgres')
    throw new Error('BUDGET_STORAGE must be memory or postgres.');
  if (mode === 'postgres' && !environment.DATABASE_URL)
    throw new Error('DATABASE_URL is required for PostgreSQL mode.');
  const showcase =
    mode === 'memory' &&
    Boolean(environment.BANK_DATA_FILE) &&
    environment.DEMO_HVERDAGSKONTO !== 'off';
  const timeline =
    mode === 'memory' &&
    !environment.BANK_DATA_FILE &&
    !environment.DATA_AS_OF &&
    environment.DEMO_TIMELINE !== 'off'
      ? createDemoTimeline()
      : undefined;
  const bank = new JsonBankDataProvider({
    ownerId: DEMO_USER_ID,
    ...(timeline ? { load: timeline.load, volatile: true } : {}),
    ...(environment.BANK_DATA_FILE ? { path: environment.BANK_DATA_FILE } : {}),
    ...(environment.DATA_AS_OF ? { asOf: new Date(environment.DATA_AS_OF) } : {}),
  });
  const demo = showcase ? createHverdagskontoDemo(bank, DEMO_USER_ID) : undefined;
  return createApp({
    identity,
    ...(environment.BUDGET_AGENT === 'local' ||
    (!environment.BANK_DATA_FILE && !environment.BUDGET_AGENT)
      ? { classifier: localClassifier }
      : {}),
    ...(timeline ? { timeline, clock: timeline.clock } : {}),
    predictBill:
      environment.BILL_MODEL_FILE === 'off'
        ? undefined
        : billPredictor(
            JSON.parse(
              readFileSync(
                environment.BILL_MODEL_FILE || new URL('../demo-bill-model.json', import.meta.url),
                'utf8',
              ),
            ),
          ),
    ...(environment.MERCHANT_MODEL_FILE
      ? { merchantRelease: loadMerchantRelease(environment.MERCHANT_MODEL_FILE) }
      : {}),
    bank: demo?.bank ?? bank,
    budgets:
      mode === 'memory' ? new MemoryBudgetRepository(demo?.budget) : new PostgresBudgetRepository(),
    ...(mode === 'postgres' ? { corrections: new PostgresCorrectionRepository() } : {}),
  });
}
