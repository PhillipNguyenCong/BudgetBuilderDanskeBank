import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { AgentEventSchema, BudgetPlanSchema, createBudgetExample } from '@budget-builder/contracts';
import { createApp } from '../../app.js';
import { createLocalRuntime } from '../../runtime.js';
import { MemoryBudgetRepository } from '../budgets/memory-repository.js';
import { JsonBankDataProvider } from '../../infrastructure/banking/json-bank-data-provider.js';
import { demoData } from '../../infrastructure/banking/demo-data.js';
import { classifyLabels } from '../../infrastructure/local-agent.js';

function setup({ missingIncome = false, modelFails = false } = {}) {
  let owner = 'demo-user';
  const calls: string[][] = [];
  const bank = new JsonBankDataProvider({
    load: async () => ({
      ...demoData,
      meta: {
        generatedAt: '2026-09-03T12:00:00Z',
        period: { from: '2026-08-01', to: '2026-09-03' },
      },
      transactions: {
        isSuccess: true,
        items: [
          ...(missingIncome ? [] : [demoData.transactions.items[0]]),
          ...['2026-08-22', '2026-09-01'].map((bookedOn, i) => ({
            id: 'purchase-' + i,
            bookedOn,
            status: 'BOOKED',
            direction: 'DEBIT',
            amount: { value: i ? -99 : -125, currency: 'DKK' },
            originalTransactionText: i ? 'Theatre 12345' : 'Cinema 12345',
          })),
        ],
      },
    }),
  });
  const app = createApp({
    identity: () => ({ userId: owner }),
    bank,
    budgets: new MemoryBudgetRepository(),
    clock: () => new Date('2026-09-01T10:00:00Z'),
    classifier: async (labels) => {
      calls.push(labels);
      if (modelFails) throw new Error('Local worker unavailable');
      return labels.map(() => 'FUN');
    },
  });
  return {
    app,
    calls,
    switchOwner: () => {
      owner = 'other';
    },
  };
}

function snapshot(text: string) {
  const events = text
    .trim()
    .split('\n\n')
    .map((line) => AgentEventSchema.parse(JSON.parse(line.slice(6))));
  assert.equal(events[0]?.type, 'RUN_STARTED');
  assert.equal(events.at(-1)?.type, 'RUN_FINISHED');
  const event = events.at(-2);
  assert.ok(event?.type === 'STATE_SNAPSHOT');
  return event.snapshot;
}

test('US-04: scoped, read-only proposal with minimized agent inputs and exact totals', async () => {
  const { app, calls, switchOwner } = setup();
  const path = '/api/v1/accounts/demo-account/budget-suggestions';
  await request(app).post(path).send({ prompt: 'change salary' }).expect(400);
  const proposal = snapshot(
    (
      await request(app)
        .post(path)
        .send({})
        .expect(200)
        .expect('Content-Type', /event-stream/)
    ).text,
  );
  assert.ok(proposal.kind === 'budget');
  assert.deepEqual(calls, [['cinema', 'theatre']]);
  assert.equal(proposal.source, 'LOCAL_AGENT');
  assert.deepEqual(proposal.allocation, {
    incomeOere: 2400000,
    fixedExpensesOere: 0,
    groceriesOere: 0,
    funOere: 1320000,
    savingsOere: 1080000,
  });
  assert.deepEqual((await request(app).get('/api/v1/budgets')).body.items, []);
  switchOwner();
  await request(app).post(path).send({}).expect(404);
  assert.equal(calls.length, 1);
});

test('US-06: category advice respects snapshot, customer decisions and ownership', async () => {
  const { app, calls, switchOwner } = setup();
  const input = structuredClone(createBudgetExample);
  for (const pot of input.plan.pots) if (pot.type === 'SPENDING') pot.purpose = 'FUN';
  const budget = (await request(app).post('/api/v1/budgets').send(input).expect(201)).body;
  const base = '/api/v1/budgets/' + budget.id;
  const inbox = async () =>
    (
      await request(app)
        .get(base + '/activity?review=uncategorized')
        .expect(200)
    ).body;
  const initial = await inbox();
  const transactionId = initial.items[0].transaction.id;
  const run = { transactionId, expectedSnapshotVersion: initial.snapshotVersion, month: '2026-09' };
  const path = base + '/category-suggestions';
  const advice = snapshot((await request(app).post(path).send(run).expect(200)).text);
  assert.ok(advice.kind === 'category');
  assert.equal(advice.potId, 'spending');
  assert.equal((await inbox()).items.length, 1);
  await request(app)
    .put(base + '/transactions/' + transactionId + '/correction')
    .send({
      expectedRevision: 0,
      expectedBudgetRevision: 1,
      decision: { kind: 'TRANSFER', potId: null },
    })
    .expect(200);
  await request(app).post(path).send(run).expect(409);
  await request(app)
    .post(path)
    .send({ ...run, expectedSnapshotVersion: (await inbox()).snapshotVersion })
    .expect(404);
  switchOwner();
  await request(app).post(path).send(run).expect(404);
  assert.deepEqual(calls, [['theatre']]);
});

test('US-10: malformed or unavailable agent cannot invent allocations or a category', async () => {
  for (const output of [[], ['SAVINGS'], ['FUN', 'REVIEW'], { amount: 10 }, null]) {
    const response = await classifyLabels(
      ['test'],
      new AbortController().signal,
      async () => output,
    );
    assert.equal(response.source, 'UNAVAILABLE');
    assert.equal(response.result.size, 0);
  }
});

test('US-10: unsupported, ambiguous and contradictory classifications stay in review', async () => {
  const labels = [
    'mobilepay',
    'cinema',
    'bakery',
    'cinema supermarket',
    'cafe',
    'supermarket',
    'unknown',
  ];
  const { result } = await classifyLabels(labels, new AbortController().signal, async () => [
    'FUN',
    'GROCERIES',
    'FUN',
    'FUN',
    'FUN',
    'GROCERIES',
    'FUN',
  ]);
  assert.deepEqual(
    [...result],
    [
      ['cafe', 'FUN'],
      ['supermarket', 'GROCERIES'],
    ],
  );
});

test('US-03/04: Auto Budget generates a scoped draft without saving', async () => {
  const { app, calls, switchOwner } = setup();
  const api = request(app);
  const path = '/api/v1/budgets/auto-draft';
  const input = { accountId: 'demo-account' };
  await api
    .post(path)
    .send({ ...input, ownerId: 'demo-user' })
    .expect(400);
  const draft = BudgetPlanSchema.parse((await api.post(path).send(input).expect(200)).body);
  assert.ok(calls.length);
  assert.equal(
    draft.pots.find((pot) => pot.type === 'SPENDING' && pot.purpose === 'FUN')?.rows[0]?.amountOere,
    1320000,
  );
  assert.equal(draft.autoBudgetBasis, 'PROVISIONAL');
  await api
    .post(path)
    .send({ ...input, preference: 'Other' })
    .expect(400);
  const spending = BudgetPlanSchema.parse(
    (
      await api
        .post(path)
        .send({ ...input, preference: 'Spending' })
        .expect(200)
    ).body,
  );
  assert.equal(spending.pots.find((p) => p.id === 'spending')?.rows[0]?.amountOere, 1920000);
  assert.deepEqual((await api.get('/api/v1/budgets')).body.items, []);
  const budget = await api
    .post('/api/v1/budgets')
    .send({ ...input, plan: draft })
    .expect(201);
  assert.equal(budget.body.totals.unallocatedOere, 0);
  switchOwner();
  await api.post(path).send(input).expect(404);
});

test('US-04: unavailable model falls back and missing income leaves no saved budget', async () => {
  const input = { accountId: 'demo-account' };
  const path = '/api/v1/budgets/auto-draft';
  const fallback = await request(setup({ modelFails: true }).app)
    .post(path)
    .send(input)
    .expect(200);
  assert.equal(fallback.body.autoBudgetBasis, 'PROVISIONAL');
  const missing = request(setup({ missingIncome: true }).app);
  const result = await missing.post(path).send(input).expect(422);
  assert.equal(result.body.error.code, 'NO_RELIABLE_INCOME');
  assert.deepEqual((await missing.get('/api/v1/budgets')).body.items, []);
});

test('US-06: synthetic MobilePay debit changes the notification count from zero to one and back', async () => {
  const api = request(createLocalRuntime({ BUDGET_AGENT: 'off', BILL_MODEL_FILE: 'off' }));
  const accountId = 'demo-account';
  const plan = (await api.post('/api/v1/budgets/auto-draft').send({ accountId }).expect(200)).body;
  const saved = (await api.post('/api/v1/budgets').send({ accountId, plan }).expect(201)).body;
  const path = '/api/v1/budgets/' + saved.id;
  const summary = async () => (await api.get(path + '/spending').expect(200)).body;
  const queue = async () =>
    (await api.get(path + '/activity?review=uncategorized').expect(200)).body;
  const next = () => api.post('/api/v1/demo/timeline').send({ action: 'next' }).expect(200);
  const assign = (id: string, potId: string, expectedRevision: number) =>
    api
      .put(path + '/transactions/' + id + '/correction')
      .send({
        expectedRevision,
        expectedBudgetRevision: saved.revision,
        decision: { kind: 'EXPENSE', potId },
      })
      .expect(200);

  assert.equal((await summary()).uncategorizedCount, 0);
  await next();
  await next();
  await next();
  const cinema = (await queue()).items[0];
  assert.equal(cinema.transaction.text, 'Cinema');
  await assign(cinema.transaction.id, 'spending', cinema.correctionRevision);
  assert.equal((await summary()).uncategorizedCount, 0);

  await next();
  const pending = await summary();
  assert.equal(pending.uncategorizedCount, 1);
  const mobilePay = (await queue()).items[0];
  assert.equal(mobilePay.transaction.text, 'MobilePay · Mikkel');
  assert.equal(mobilePay.transaction.amountOere, 20000);
  await assign(mobilePay.transaction.id, 'groceries', mobilePay.correctionRevision);
  const resolved = await summary();
  assert.equal(resolved.uncategorizedCount, 0);
  assert.equal(resolved.overall.recordedSpendingOere, pending.overall.recordedSpendingOere);
  const groceries = (result: typeof resolved) =>
    result.pots.find((pot: { potId: string }) => pot.potId === 'groceries').numbers
      .recordedSpendingOere;
  assert.equal(groceries(resolved) - groceries(pending), 20000);
});

test('US-03/04: December demo uses a full year of completed months for the editable draft', async () => {
  const api = request(createLocalRuntime({ BUDGET_AGENT: 'off', BILL_MODEL_FILE: 'off' }));
  const proposal = snapshot(
    (await api.post('/api/v1/accounts/demo-account/budget-suggestions').send({}).expect(200)).text,
  );
  assert.ok(proposal.kind === 'budget');
  const history = proposal.evidence.spendingHistory;
  assert.equal(history?.completeMonths, 12);
  assert.equal(history?.from, '2025-12-01');
  assert.equal(history?.to, '2026-11-30');
  const draft = BudgetPlanSchema.parse(
    (await api.post('/api/v1/budgets/auto-draft').send({ accountId: 'demo-account' }).expect(200))
      .body,
  );
  assert.equal(draft.autoBudgetBasis, 'HISTORY');
  assert.equal(draft.pots.find((p) => p.id === 'groceries')?.rows[0]?.amountOere, 326000);
  assert.equal(draft.pots.find((p) => p.id === 'transportation')?.rows[0]?.amountOere, 89000);
});

test('US-04: SU and variable pay use a conservative baseline and require missing essentials', async () => {
  const bank = new JsonBankDataProvider({
    load: async () => ({
      ...demoData,
      transactions: {
        isSuccess: true,
        items: ['07', '08'].flatMap((month) =>
          [
            ['SU', 6300],
            ['Salary', month === '07' ? 3000 : 4000],
            ['Husleje', -6000],
          ].map(([label, amount]) => ({
            id: month + label,
            originalTransactionText: label,
            bookedOn: '2026-' + month + '-20',
            direction: Number(amount) > 0 ? 'CREDIT' : 'DEBIT',
            status: 'BOOKED',
            amount: { value: amount, currency: 'DKK' },
          })),
        ),
      },
      payments: { isSuccess: true, items: [] },
    }),
  });
  const api = request(
    createApp({
      identity: () => ({ userId: 'demo-user' }),
      bank,
      budgets: new MemoryBudgetRepository(),
      clock: () => new Date('2026-09-01T10:00:00Z'),
    }),
  );
  const draft = (estimates: object) =>
    api.post('/api/v1/budgets/auto-draft').send({ accountId: 'demo-account', estimates });
  assert.equal((await draft({}).expect(422)).body.error.code, 'MISSING_ESSENTIALS');
  const needs = { groceriesOere: 220000, transportationOere: 30000 };
  const base = BudgetPlanSchema.parse((await draft(needs).expect(200)).body);
  assert.deepEqual(
    base.income.rows.map((row) => row.amountOere),
    [300000, 630000],
  );
  assert.equal(base.pots.find((p) => p.id === 'savings')?.rows[0]?.amountOere, 8000);
  const extra = BudgetPlanSchema.parse(
    (await draft({ ...needs, extraIncomeOere: 100000 }).expect(200)).body,
  );
  assert.equal(extra.pots.find((p) => p.id === 'savings')?.rows[0]?.amountOere, 58000);
  await draft({ extraIncomeOere: -1 }).expect(400);
  assert.equal(
    (await draft({ ...needs, groceriesOere: 400000 }).expect(422)).body.error.code,
    'ESSENTIALS_EXCEED_INCOME',
  );
});
