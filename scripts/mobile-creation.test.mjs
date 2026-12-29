import { insertSuggestedBills } from '../apps/mobile/src/features/budget-editor/editor/suggestedBills.ts';
import { billPredictor } from '@budget-builder/budget-core';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { once } from 'node:events';
import { createApp } from '../apps/backend/dist/app.js';
import { MemoryBudgetRepository } from '../apps/backend/dist/features/budgets/memory-repository.js';
import { JsonBankDataProvider } from '../apps/backend/dist/infrastructure/banking/json-bank-data-provider.js';
import { loadAccountSelection } from '../apps/mobile/src/features/account-selection/api.ts';
import {
  createBudget,
  getBudget,
  listBudgets,
  updateBudget,
} from '../apps/mobile/src/features/budget-shared/data.ts';
import {
  manualPlan,
  loadBudgetSetup,
  loadSalarySuggestion,
} from '../apps/mobile/src/features/budget-creation/api.ts';
import { loadAccountBillSuggestions } from '../apps/mobile/src/features/budget-creation/api/billSuggestions.ts';
import {
  createAutoAllocationDraft,
  prepareAutoBills,
  createCarChecklist,
  applyCarChecklist,
  createDraft,
  validateDraft,
} from '../apps/mobile/src/features/budget-editor/api.ts';
import {
  getSpendingSummary,
  getBudgetActivity,
  correctBudgetTransaction,
} from '../apps/mobile/src/features/budget-overview/api.ts';

import { demoData } from '../apps/backend/dist/infrastructure/banking/demo-data.js';

test('native feature API creates and reopens a manual budget against an isolated synthetic HTTP backend', async () => {
  const source = structuredClone(demoData);
  source.transactions.items.push({
    id: 'synthetic-unclassified-debit',
    bookedOn: '2026-07-12',
    direction: 'DEBIT',
    status: 'BOOKED',
    amount: { value: -90000, currency: 'DKK' },
    originalTransactionText: 'Unclear debit',
  });
  const app = createApp({
    bank: new JsonBankDataProvider({ load: async () => source }),
    budgets: new MemoryBudgetRepository(),
    identity: () => ({ userId: 'demo-user' }),
    clock: () => new Date('2026-09-03T12:00:00Z'),
  });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const previousUrl = process.env.EXPO_PUBLIC_API_URL;
  process.env.EXPO_PUBLIC_API_URL = `http://127.0.0.1:${server.address().port}`;
  try {
    const selection = await loadAccountSelection();
    assert.equal(selection.usedAccountIds.length, 0);
    const account = selection.accounts.items[0];
    const setup = await loadBudgetSetup(account.id);
    assert.equal(setup.quality.coverage.completeMonths, 2);
    const salary = await loadSalarySuggestion(account.id);
    assert.equal(salary.accountId, account.id);
    assert.equal(salary.snapshotDate, '2026-09-03');
    const bills = await loadAccountBillSuggestions(account.id);
    assert.equal(bills.accountId, account.id);
    assert.equal(bills.snapshotDate, '2026-09-03');
    assert.equal(bills.suggestions.find((bill) => bill.label === 'Rent').confidence, 'POSSIBLE');
    assert.ok(bills.suggestions.some((bill) => bill.frequency === null));
    const autoDraft = createDraft(manualPlan());
    autoDraft.name = 'Monthly default draft';
    autoDraft.widgets[0].rows[0].input = '24000';
    const beforeAuto = structuredClone(autoDraft);
    assert.deepEqual(
      bills.observedMonths.map((month) => [month.from, month.to, month.complete]),
      [
        ['2026-09-01', '2026-09-03', false],
        ['2026-08-01', '2026-08-31', true],
        ['2026-07-01', '2026-07-31', true],
      ],
    );
    assert.equal(bills.spendingHistory.completeMonths, 2);
    assert.equal(bills.spendingHistory.requiresReview, true);
    assert.equal(createAutoAllocationDraft(autoDraft, bills, []).usedFallback, true);
    assert.deepEqual(autoDraft, beforeAuto);
    assert.equal((await listBudgets()).length, 0);
    const plan = manualPlan();
    plan.name = 'Synthetic manual plan';
    plan.income.rows[0].amountOere = 2400000;
    const spending = plan.pots.find((pot) => pot.type === 'SPENDING');
    const fixed = plan.pots.find((pot) => pot.type === 'FIXED_EXPENSE');
    const savings = plan.pots.find((pot) => pot.type === 'SAVINGS');
    spending.rows[0].amountOere = 800000;
    fixed.rows.push({
      id: 'synthetic-rent',
      label: 'Rent',
      amountOere: 1200000,
      frequency: 'MONTHLY',
    });
    savings.rows[0].amountOere = 400000;
    spending.rollover = { enabled: true, destination: 'TO_SAVINGS', targetPotId: savings.id };
    const saved = await createBudget(account.id, plan);
    assert.deepEqual(saved.plan, plan);
    assert.equal(saved.totals.unallocatedOere, 0);
    assert.deepEqual((await listBudgets())[0], saved);
    await assert.rejects(() => getSpendingSummary(saved.id, undefined, '2026-08'));
    const summary = await getSpendingSummary(saved.id);
    assert.equal(summary.snapshotDate, '2026-09-03');
    assert.equal(summary.overall.remainingOere, 800000);
    assert.equal(summary.overall.weeklyGuideDkk, 2000);
    const activity = await getBudgetActivity(saved.id);
    const accountActivity = await getBudgetActivity(saved.id, {
      range: 'account',
      limit: 5,
      expectedSnapshotVersion: summary.snapshotVersion,
    });
    assert.equal(accountActivity.page.limit, 5);
    assert.ok(accountActivity.items.some((item) => item.transaction.date < '2026-09-01'));
    const rent = activity.items.find((item) => item.kind === 'EXPENSE');
    assert.equal(rent.potId, fixed.id);
    const correction = await correctBudgetTransaction(
      saved.id,
      rent.transaction.id,
      0,
      saved.revision,
      { kind: 'EXPENSE', potId: spending.id },
    );
    assert.equal(correction.revision, 1);
    const overspent = await getSpendingSummary(saved.id);
    assert.equal(overspent.overall.overspentOere, 100000);
    assert.equal(overspent.overall.weeklyGuideDkk, 0);
    await correctBudgetTransaction(saved.id, rent.transaction.id, 1, saved.revision, null);
    assert.equal((await getSpendingSummary(saved.id)).overall.remainingOere, 800000);
    assert.deepEqual((await listBudgets())[0], saved);
    assert.deepEqual((await loadAccountSelection()).usedAccountIds, [account.id]);
    await assert.rejects(
      createBudget(account.id, plan),
      (error) => error.code === 'ACCOUNT_IN_USE',
    );
    await assert.rejects(loadBudgetSetup(account.id), /already has a budget/);
    assert.equal((await listBudgets()).length, 1);
    const updatedPlan = { ...plan, name: 'Updated synthetic plan' };
    const updated = await updateBudget(saved.id, saved.revision, updatedPlan);
    assert.equal(updated.accountId, account.id);
    assert.equal(updated.revision, saved.revision + 1);
    assert.deepEqual((await getBudget(saved.id)).plan, updatedPlan);
    await assert.rejects(
      updateBudget(saved.id, saved.revision, plan),
      (error) => error.code === 'REVISION_CONFLICT',
    );
    assert.deepEqual(await getBudget(saved.id), updated);
  } finally {
    if (previousUrl === undefined) delete process.env.EXPO_PUBLIC_API_URL;
    else process.env.EXPO_PUBLIC_API_URL = previousUrl;
    await new Promise((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  }
});

test('auto budget saves a two-year syn payment and reopens separate spending guides', async () => {
  const source = {
    meta: { generatedAt: '2026-09-15T12:00:00Z', period: { from: '2026-07-01', to: '2026-09-15' } },
    account: { id: 'auto-account', name: 'Synthetic auto account', currency: 'DKK' },
    transactions: {
      isSuccess: true,
      items: [
        {
          id: 'salary',
          bookedOn: '2026-08-31',
          direction: 'CREDIT',
          amount: { value: 20000, currency: 'DKK' },
          status: 'BOOKED',
          originalTransactionText: 'Salary',
        },
        ...[
          { id: 'older-inspection', text: 'Bilsyn', value: -600 },
          { id: 'older-insurance', text: 'Indboforsikring', value: -1200 },
        ].map(({ id, text, value }) => ({
          id,
          bookedOn: '2026-07-12',
          direction: 'DEBIT',
          amount: { value, currency: 'DKK' },
          status: 'BOOKED',
          originalTransactionText: text,
        })),
        ...['07', '08', '09'].map((month) => ({
          id: `rent-${month}`,
          bookedOn: `2026-${month}-01`,
          direction: 'DEBIT',
          amount: { value: -13000, currency: 'DKK' },
          status: 'BOOKED',
          originalTransactionText: 'Rent',
        })),
        ...['07', '08'].flatMap((month) =>
          [
            { suffix: 'food', text: 'NETTO', amount: -3900 },
            { suffix: 'fun', text: 'MATAS', amount: -1000 },
          ].map(({ suffix, text, amount }) => ({
            id: `${suffix}-${month}`,
            bookedOn: `2026-${month}-03`,
            direction: 'DEBIT',
            amount: { value: amount, currency: 'DKK' },
            status: 'BOOKED',
            originalTransactionText: text,
          })),
        ),
        {
          id: 'food',
          bookedOn: '2026-09-03',
          direction: 'DEBIT',
          amount: { value: -100, currency: 'DKK' },
          status: 'BOOKED',
          originalTransactionText: 'Groceries',
        },
        {
          id: 'cinema',
          bookedOn: '2026-09-15',
          direction: 'DEBIT',
          amount: { value: -200, currency: 'DKK' },
          status: 'BOOKED',
          originalTransactionText: 'Cinema',
        },
      ],
    },
    payments: { isSuccess: true, items: [] },
  };
  const app = createApp({
    predictBill: billPredictor(
      JSON.parse(
        readFileSync(new URL('../apps/backend/demo-bill-model.json', import.meta.url), 'utf8'),
      ),
    ),
    bank: new JsonBankDataProvider({ load: async () => source }),
    budgets: new MemoryBudgetRepository(),
    identity: () => ({ userId: 'demo-user' }),
    clock: () => new Date('2026-09-15T12:00:00Z'),
  });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const previousUrl = process.env.EXPO_PUBLIC_API_URL;
  process.env.EXPO_PUBLIC_API_URL = `http://127.0.0.1:${server.address().port}`;
  try {
    const account = (await loadAccountSelection()).accounts.items[0];
    const salary = await loadSalarySuggestion(account.id);
    assert.equal(salary.suggestion.amountOere, 2000000);
    const bills = await loadAccountBillSuggestions(account.id);
    assert.equal(bills.suggestions.length, 3);
    const insurance = bills.suggestions.find((bill) => bill.label === 'Indboforsikring');
    assert.equal(insurance.frequency, null);
    assert.equal(insurance.confidence, 'POSSIBLE');
    const draft = createDraft(manualPlan());
    draft.name = 'Synthetic auto budget';
    draft.widgets[0].rows[0].input = String(salary.suggestion.amountOere / 100);
    const withInsurance = insertSuggestedBills(draft, draft.widgets[1].id, [insurance], false);
    withInsurance.widgets[1].rows[0].frequency = 'YEARLY';
    const prepared = prepareAutoBills(withInsurance, bills, []);
    const carCosts = createCarChecklist(prepared, bills.suggestions);
    const inspectionCost = carCosts.find((item) => item.kind === 'INSPECTION');
    assert.equal(inspectionCost.row.input, '600');
    assert.equal(inspectionCost.row.originalSuggestion.frequency, null);
    const dismissed = createCarChecklist(
      prepared,
      bills.suggestions,
      inspectionCost.row.match.merchantKeys,
    );
    assert.equal(dismissed.find((item) => item.kind === 'INSPECTION').row.input, '');
    const result = createAutoAllocationDraft(applyCarChecklist(prepared, carCosts), bills, []);
    assert.equal(result.allocation.split, 'HISTORY');
    assert.equal(result.allocation.fixedExpensesOere, 1312500);
    assert.equal((await listBudgets()).length, 0);
    const accepted = validateDraft(result.draft);
    assert.equal(accepted.error, undefined);
    assert.equal(accepted.totals.unallocatedOere, 0);
    const saved = await createBudget(account.id, accepted.plan);
    assert.deepEqual(saved.plan, accepted.plan);
    const reopened = await getBudget(saved.id);
    assert.ok(
      reopened.plan.pots
        .find((p) => p.type === 'FIXED_EXPENSE')
        .rows.some((r) => r.subtype === 'RENT'),
    );
    const inspection = saved.plan.pots
      .find((pot) => pot.type === 'FIXED_EXPENSE')
      .rows.find((row) => row.carExpense?.kind === 'INSPECTION');
    assert.equal(inspection.amountOere, 60000);
    assert.equal(inspection.frequency, 'EVERY_TWO_YEARS');
    assert.equal(inspection.carExpense.basis, 'PAYMENT');
    assert.deepEqual((await listBudgets())[0], saved);
    assert.deepEqual(
      saved.plan.pots.filter((pot) => pot.type === 'SPENDING').map((pot) => pot.purpose),
      ['GROCERIES', 'FUN'],
    );
    const summary = await getSpendingSummary(saved.id);
    const food = saved.plan.pots.find((pot) => pot.purpose === 'GROCERIES');
    const fun = saved.plan.pots.find((pot) => pot.purpose === 'FUN');
    assert.equal(summary.pots.find((pot) => pot.potId === food.id).numbers.remainingOere, 380000);
    assert.equal(summary.pots.find((pot) => pot.potId === fun.id).numbers.remainingOere, 100000);
    assert.equal(summary.uncategorizedCount, 1);
    const inbox = await getBudgetActivity(saved.id, {
      review: 'uncategorized',
      expectedSnapshotVersion: summary.snapshotVersion,
    });
    assert.equal(inbox.items.length, 1);
    const cinema = inbox.items[0];
    assert.equal(cinema.transaction.text, 'Cinema');
    assert.equal(cinema.potId, null);
    await correctBudgetTransaction(
      saved.id,
      cinema.transaction.id,
      cinema.correctionRevision,
      saved.revision,
      { kind: 'EXPENSE', potId: fun.id },
    );
    const classified = await getSpendingSummary(saved.id);
    assert.equal(classified.uncategorizedCount, 0);
    assert.equal(classified.overall.recordedSpendingOere, summary.overall.recordedSpendingOere);
    assert.equal(classified.pots.find((pot) => pot.potId === fun.id).numbers.remainingOere, 80000);
    const current = await getBudget(saved.id);
    const adjusted = structuredClone(current.plan);
    adjusted.pots.find((pot) => pot.purpose === 'GROCERIES').rows[0].amountOere += 10000;
    adjusted.pots.find((pot) => pot.type === 'SAVINGS').rows[0].amountOere -= 10000;
    const updated = await updateBudget(saved.id, current.revision, adjusted);
    assert.equal(updated.revision, current.revision + 1);
    assert.deepEqual((await getBudget(saved.id)).plan, adjusted);
    await assert.rejects(() => updateBudget(saved.id, current.revision, current.plan), {
      status: 409,
    });
    const activity = await getBudgetActivity(saved.id);
    assert.equal(activity.items.find((item) => item.transaction.text === 'Cinema').potId, fun.id);
    assert.equal(
      activity.items.find((item) => item.transaction.text === 'Groceries').potId,
      food.id,
    );
  } finally {
    if (previousUrl === undefined) delete process.env.EXPO_PUBLIC_API_URL;
    else process.env.EXPO_PUBLIC_API_URL = previousUrl;
    await new Promise((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  }
});

test('synthetic December demo updates saved budget spending and resets its date', async () => {
  const { createLocalRuntime } = await import('../apps/backend/dist/runtime.js');
  const app = createLocalRuntime({ BILL_MODEL_FILE: 'off' });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}/api/v1`;
  async function json(path, body) {
    const response = await fetch(
      base + path,
      body && {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      },
    );
    assert.ok(
      response.ok,
      `${path}: ${response.status} ${!response.ok ? await response.text() : ''}`,
    );
    return response.json();
  }
  try {
    const plan = manualPlan();
    plan.name = 'December demo';
    plan.income.rows[0].amountOere = 2000000;
    plan.pots.find((pot) => pot.purpose === 'GROCERIES').rows[0].amountOere = 500000;
    const saved = await json('/budgets', { accountId: 'demo-account', plan });
    const summary = () => json(`/budgets/${saved.id}/spending`);
    const change = (action) => json('/demo/timeline', { action });
    const first = await summary();
    assert.equal(first.snapshotDate, '2026-12-01');
    assert.equal(first.overall.remainingOere, first.overall.allocationOere);
    assert.deepEqual(first.overall.limitations, []);
    await change('next');
    const second = await summary();
    assert.equal(second.snapshotDate, '2026-12-02');
    assert.equal(second.overall.remainingOere, first.overall.remainingOere - 32000);
    await change('toggle-delay');
    const delayed = await summary();
    assert.equal(delayed.quality.coverage.to, '2026-11-30');
    assert.match(delayed.overall.limitations.join(), /No source data/);
    await change('reset');
    assert.deepEqual((await summary()).overall, first.overall);
  } finally {
    await new Promise((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  }
});
