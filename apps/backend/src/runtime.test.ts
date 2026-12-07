import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import {
  BudgetActivitySchema,
  SpendingSummarySchema,
  createBudgetExample,
} from '@budget-builder/contracts';
import request from 'supertest';
import { demoData } from './infrastructure/banking/demo-data.js';
import { createLocalRuntime } from './runtime.js';

test('US-02/06/12: demo starts with a separate five-month budget and an eligible NemKonto', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-08T10:00:00Z') });
  const directory = await mkdtemp(join(tmpdir(), 'budget-demo-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const source = join(directory, 'nemkonto.json');
  await writeFile(
    source,
    JSON.stringify({
      ...demoData,
      account: { ...demoData.account, name: 'NemKonto' },
    }),
  );
  const environment = { BANK_DATA_FILE: source, BILL_MODEL_FILE: 'off' };
  const baseline = request(createLocalRuntime({ ...environment, DEMO_HVERDAGSKONTO: 'off' }));
  const app = request(createLocalRuntime(environment));
  const originalAccounts = (await baseline.get('/api/v1/accounts').expect(200)).body;
  const accounts = (await app.get('/api/v1/accounts').expect(200)).body;
  assert.deepEqual(
    accounts.items.map((account: { name: string }) => account.name),
    ['NemKonto', 'Hverdagskonto'],
  );
  assert.deepEqual(accounts.items[0], originalAccounts.items[0]);
  assert.deepEqual(accounts.quality, originalAccounts.quality);
  const suggestionsPath = `/api/v1/accounts/${demoData.account.id}/bill-suggestions`;
  assert.deepEqual(
    (await app.get(suggestionsPath).expect(200)).body,
    (await baseline.get(suggestionsPath).expect(200)).body,
  );

  const budgets = (await app.get('/api/v1/budgets').expect(200)).body.items;
  assert.equal(budgets.length, 1);
  const [budget] = budgets;
  assert.equal(budget.accountId, accounts.items[1].id);
  assert.equal(budget.createdAt, '2026-07-01T10:00:00Z');
  const path = `/api/v1/budgets/${budget.id}`;
  const summary = SpendingSummarySchema.parse((await app.get(`${path}/spending`).expect(200)).body);
  assert.equal(summary.month, '2026-12');
  const history = ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11'];
  assert.deepEqual(summary.availableMonths, [...history, '2026-12']);
  const remaining = [];
  for (const month of history) {
    const recap = SpendingSummarySchema.parse(
      (await app.get(`${path}/spending?month=${month}`).expect(200)).body,
    );
    remaining.push(recap.overall.remainingOere);
    const activity = BudgetActivitySchema.parse(
      (await app.get(`${path}/activity?month=${month}`).expect(200)).body,
    );
    assert.equal(activity.items.length, 7);
    assert.ok(
      activity.items.every(
        ({ transaction }) =>
          transaction.accountId === budget.accountId && transaction.date?.startsWith(month),
      ),
    );
  }
  assert.deepEqual(remaining, [135000, -20000, 185000, -115000, 60000]);
  await app.get(`${path}/spending?month=2026-06`).expect(400);
  await app
    .post('/api/v1/budgets')
    .send({ ...createBudgetExample, accountId: budget.accountId })
    .expect(409);
  await app.post('/api/v1/budgets').send(createBudgetExample).expect(201);
});
