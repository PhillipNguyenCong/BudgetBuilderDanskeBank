import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BudgetPlanSchema } from '@budget-builder/contracts';
import {
  calculatePlan,
  monthlySpendingPace,
  plannedDailyDkk,
  plannedWeeklyDkk,
  proposeSavingsUpdate,
} from './index.js';
const row = (id: string, amountOere: number) => ({ id, label: id, amountOere });
export const plan = {
  name: 'My budget',
  income: { id: 'income', name: 'Salary', color: 'OCEAN', rows: [row('salary', 2400000)] },
  pots: [
    {
      id: 'spend',
      name: 'Spending',
      color: 'SKY',
      type: 'SPENDING',
      rows: [row('groceries', 800000)],
      rollover: { enabled: false, destination: null, targetPotId: null },
    },
    {
      id: 'savings',
      name: 'Savings',
      color: 'MINT',
      type: 'SAVINGS',
      rows: [row('rainy', 400000)],
    },
  ],
};
test('totals use integer oere without adjusting savings', () => {
  const result = calculatePlan(BudgetPlanSchema.parse(plan));
  assert.equal(result.incomeOere, 2400000);
  assert.equal(result.unallocatedOere, 1200000);
  assert.equal(result.pots[1]?.allocationOere, 400000);
});
test('duplicate row IDs and non-spending rollover settings are rejected', () => {
  assert.equal(
    BudgetPlanSchema.safeParse({
      ...plan,
      income: { ...plan.income, rows: [row('salary', 1), row('salary', 2)] },
    }).success,
    false,
  );
  assert.equal(
    BudgetPlanSchema.safeParse({
      ...plan,
      pots: [
        { ...plan.pots[1], rollover: { enabled: false, destination: null, targetPotId: null } },
      ],
    }).success,
    false,
  );
});

test('aggregate overflow is rejected rather than rounded', () => {
  const input = BudgetPlanSchema.parse({
    ...plan,
    income: { ...plan.income, rows: [row('one', Number.MAX_SAFE_INTEGER), row('two', 1)] },
  });
  assert.throws(() => calculatePlan(input), /AMOUNT_OVERFLOW/);
});

test('US-04: a savings review changes only the chosen row and does not mutate the plan', () => {
  const input = BudgetPlanSchema.parse(plan);
  const proposal = proposeSavingsUpdate(input, 'savings', 'rainy');
  assert.equal(proposal.beforeOere, 400000);
  assert.equal(proposal.afterOere, 1600000);
  assert.equal(input.pots[1]!.rows[0]!.amountOere, 400000);
  input.income.rows[0]!.amountOere = 1000000;
  assert.equal(proposeSavingsUpdate(input, 'savings', 'rainy').afterOere, 200000);
  input.income.rows[0]!.amountOere = 700000;
  assert.throws(() => proposeSavingsUpdate(input, 'savings', 'rainy'), /INSUFFICIENT_CAPACITY/);
  assert.throws(() => proposeSavingsUpdate(input, 'spend', 'groceries'), /INVALID_SAVINGS_ROW/);
});

test('grocery planning spreads the monthly allocation over actual calendar days and rounds once', () => {
  assert.equal(plannedWeeklyDkk(637200, '2026-11'), 1487);
  assert.equal(plannedWeeklyDkk(637200, '2026-12'), 1439);
  assert.equal(plannedWeeklyDkk(637200, '2028-02'), 1538);
  assert.equal(plannedWeeklyDkk(200, '2026-02'), 1);
  assert.equal(plannedWeeklyDkk(0, '2026-11'), 0);
});

test('daily and weekly plans use calendar periods and round directly from oere', () => {
  assert.equal(plannedDailyDkk(553699, '2026-11'), 185);
  assert.equal(plannedWeeklyDkk(937500, '2026-11'), 2188);
  assert.equal(plannedDailyDkk(553699, '2028-02'), 191);
  assert.equal(plannedDailyDkk(553699, '2027-02'), 198);
  assert.equal(plannedDailyDkk(0, '2026-11'), 0);
});

test('monthly pace compares the same remainder against the elapsed calendar days', () => {
  const numbers = { allocationOere: 260000, carriedInOere: 40000, remainingOere: 60000 };
  assert.equal(monthlySpendingPace(numbers, '2026-11-10'), 'ahead-of-pace');
  assert.equal(monthlySpendingPace(numbers, '2026-11-24'), 'on-pace');
  assert.equal(monthlySpendingPace(numbers, '2026-11-28'), 'on-pace');
  assert.equal(
    monthlySpendingPace({ ...numbers, remainingOere: 59999 }, '2026-11-24'),
    'ahead-of-pace',
  );
  assert.equal(
    monthlySpendingPace({ ...numbers, remainingOere: 0 }, '2026-11-29'),
    'ahead-of-pace',
  );
  assert.equal(monthlySpendingPace({ ...numbers, remainingOere: 0 }, '2026-11-30'), 'on-pace');
  assert.equal(monthlySpendingPace({ ...numbers, remainingOere: -1 }, '2026-11-30'), 'over-budget');
  assert.equal(
    monthlySpendingPace({ allocationOere: 0, carriedInOere: 0, remainingOere: 0 }, '2026-11-30'),
    'unavailable',
  );
});
