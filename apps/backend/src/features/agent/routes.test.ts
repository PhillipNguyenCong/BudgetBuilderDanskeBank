import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { AgentEventSchema, createBudgetExample } from '@budget-builder/contracts';
import { createApp } from '../../app.js';
import { MemoryBudgetRepository } from '../budgets/memory-repository.js';
import { JsonBankDataProvider } from '../../infrastructure/banking/json-bank-data-provider.js';
import { demoData } from '../../infrastructure/banking/demo-data.js';
import { classifyLabels } from '../../infrastructure/local-agent.js';

function setup() {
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
          demoData.transactions.items[0],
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
    funOere: 12500,
    savingsOere: 2387500,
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
