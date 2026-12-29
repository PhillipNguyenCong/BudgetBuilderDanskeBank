import type {
  DraftEstimates,
  BudgetPreference,
  BudgetPlan,
  BudgetTotals,
  BillFrequency,
} from '@budget-builder/contracts';
export { estimatedSavingsRollover } from './savings-rollover.js';
export { inferCarExpenseKind, isVariableCarCost } from './car-expenses.js';
export { monthlySpendingPace, plannedDailyDkk, plannedWeeklyDkk } from './spending-period.js';
export class AllocationError extends Error {
  constructor(public readonly code: 'AMOUNT_OVERFLOW' | 'OVER_ALLOCATED') {
    super(code);
  }
}
const frequencyMonths: Record<BillFrequency, bigint> = {
  MONTHLY: 1n,
  QUARTERLY: 3n,
  HALF_YEARLY: 6n,
  YEARLY: 12n,
  EVERY_TWO_YEARS: 24n,
};
/** Round each bill up to the nearest oere; never modify its payment amount. */
export function monthlyBillAllocation(
  amountOere: number,
  frequency: BillFrequency = 'MONTHLY',
): number {
  if (!Number.isSafeInteger(amountOere) || amountOere < 0)
    throw new AllocationError('AMOUNT_OVERFLOW');
  const divisor = frequencyMonths[frequency];
  if (!divisor) throw new Error('INVALID_BILL_FREQUENCY');
  return Number((BigInt(amountOere) + divisor - 1n) / divisor);
}
function total(values: number[]): number {
  if (values.some((value) => !Number.isSafeInteger(value) || value < 0))
    throw new AllocationError('AMOUNT_OVERFLOW');
  const result = values.reduce((sum, v) => sum + BigInt(v), 0n);
  if (result > BigInt(Number.MAX_SAFE_INTEGER)) throw new AllocationError('AMOUNT_OVERFLOW');
  return Number(result);
}
export function calculatePlan(plan: BudgetPlan): BudgetTotals {
  const incomeOere = total(plan.income.rows.map((r) => r.amountOere));
  const pots = plan.pots.map((p) => ({
    id: p.id,
    allocationOere: total(
      p.type === 'FIXED_EXPENSE'
        ? p.rows.map((r) => monthlyBillAllocation(r.amountOere, r.frequency))
        : p.rows.map((r) => r.amountOere),
    ),
  }));
  const allocatedOere = total(pots.map((p) => p.allocationOere));
  return { incomeOere, allocatedOere, unallocatedOere: incomeOere - allocatedOere, pots };
}
export function validateAllocation(plan: BudgetPlan): BudgetTotals {
  const result = calculatePlan(plan);
  if (result.unallocatedOere < 0) throw new AllocationError('OVER_ALLOCATED');
  return result;
}

export class AutoAllocationError extends Error {
  constructor(public readonly code: 'INVALID_INCOME' | 'BILLS_EXCEED_CAPACITY') {
    super(code);
  }
}

const guides = {
  Saving: { fun: 20n, tight: 0n, split: '50/20/30', highBills: '85/0/15' },
  Balanced: { fun: 30n, tight: 5n, split: '50/30/20', highBills: '85/5/10' },
  Spending: { fun: 40n, tight: 10n, split: '50/40/10', highBills: '85/10/5' },
} as const;

/** Allocate a complete take-home income; source bill payments are never changed. */
export function allocateAutoBudget(
  incomeOere: number,
  bills: readonly { amountOere: number; frequency?: BillFrequency | undefined }[],
  preference: BudgetPreference = 'Balanced',
) {
  if (!Number.isSafeInteger(incomeOere) || incomeOere <= 0)
    throw new AutoAllocationError('INVALID_INCOME');
  const fixedExpensesOere = total(
    bills.map((bill) => monthlyBillAllocation(bill.amountOere, bill.frequency)),
  );
  const income = BigInt(incomeOere);
  const fallback = BigInt(fixedExpensesOere) * 100n > income * 50n;
  const needsOere = Number((income * (fallback ? 85n : 50n)) / 100n);
  if (fixedExpensesOere > needsOere) throw new AutoAllocationError('BILLS_EXCEED_CAPACITY');
  const guide = guides[preference];
  const funOere = Number((income * (fallback ? guide.tight : guide.fun)) / 100n);
  return {
    split: fallback ? guide.highBills : guide.split,
    incomeOere,
    fixedExpensesOere,
    groceriesOere: needsOere - fixedExpensesOere,
    funOere,
    savingsOere: incomeOere - needsOere - funOere,
  };
}

function discretionaryShare(amount: bigint, preference: BudgetPreference) {
  return preference === 'Saving' ? 0n : preference === 'Balanced' ? amount / 2n : amount;
}

/** Interpolate the savings share between policy thresholds, in integer øre. */
function adaptiveSavings(income: bigint, needs: bigint, preference: BudgetPreference) {
  const used = needs * 100n;
  if (used <= income * 50n) {
    const surplus = income / 2n - needs;
    return income - needs - (income * 30n) / 100n - discretionaryShare(surplus, preference);
  }
  if (used >= income * 95n) return 0n;
  const tightRate = preference === 'Saving' ? 750n : preference === 'Balanced' ? 375n : 0n;
  const [start, from, to] =
    used < income * 65n
      ? ([50n, 2000n, 1000n] as const)
      : used < income * 80n
        ? ([65n, 1000n, tightRate] as const)
        : ([80n, tightRate, 0n] as const);
  const distance = used - income * start;
  const target = (income * 15n * from - distance * (from - to)) / 150000n;
  const rounded = start === 80n ? (target / 1000n) * 1000n : target;
  // Protect a flexible allowance for small incomes, fading out by 10,000 DKK.
  const floor = income <= 800000n ? 200000n : income < 1000000n ? 1000000n - income : 0n;
  const capacity = income - needs - floor;
  return capacity < 0n ? 0n : capacity < rounded ? capacity : rounded;
}

export function allocateFromSpendingHistory(
  incomeOere: number,
  bills: readonly { amountOere: number; frequency?: BillFrequency | undefined }[],
  history: { groceriesOere: number; transportationOere?: number; funOere: number },
  preference: BudgetPreference = 'Balanced',
  extraIncomeOere = 0,
) {
  if (!Number.isSafeInteger(incomeOere) || incomeOere <= 0)
    throw new AutoAllocationError('INVALID_INCOME');
  const fullIncome = total([incomeOere, extraIncomeOere]);
  const fixedExpensesOere = total(
    bills.map((bill) => monthlyBillAllocation(bill.amountOere, bill.frequency)),
  );
  const needs = total([fixedExpensesOere, history.groceriesOere, history.transportationOere ?? 0]);
  if (needs > fullIncome) return { shortfallOere: needs - fullIncome } as const;
  const baseline = BigInt(Math.max(incomeOere, needs));
  const extra = BigInt(fullIncome) - baseline;
  const savingsOere = Number(
    adaptiveSavings(baseline, BigInt(needs), preference) +
      extra -
      discretionaryShare(extra, preference),
  );
  return {
    split: 'HISTORY',
    incomeOere: fullIncome,
    fixedExpensesOere,
    groceriesOere: history.groceriesOere,
    ...(history.transportationOere !== undefined
      ? { transportationOere: history.transportationOere }
      : {}),
    funOere: fullIncome - needs - savingsOere,
    savingsOere,
  } as const;
}

export function allocateAccountDraft(
  income: number,
  bills: Parameters<typeof allocateFromSpendingHistory>[1],
  observed: Parameters<typeof allocateFromSpendingHistory>[2] | undefined,
  preference: BudgetPreference = 'Balanced',
  estimates: DraftEstimates = {},
) {
  const extra = estimates.extraIncomeOere ?? 0;
  if (!Number.isSafeInteger(income + extra)) return { error: 'AMOUNT_OVERFLOW' } as const;
  const fixed = bills.reduce(
    (sum, bill) => sum + BigInt(monthlyBillAllocation(bill.amountOere, bill.frequency)),
    0n,
  );
  if (fixed > BigInt(income + extra)) return { error: 'BILLS_EXCEED_INCOME' } as const;
  const groceries = estimates.groceriesOere ?? observed?.groceriesOere;
  const transportation = estimates.transportationOere ?? observed?.transportationOere;
  if (fixed * 2n >= BigInt(income) && (groceries === undefined || transportation === undefined))
    return { error: 'MISSING_ESSENTIALS' } as const;
  if (fixed + BigInt(groceries ?? 0) + BigInt(transportation ?? 0) > BigInt(income + extra))
    return { error: 'ESSENTIALS_EXCEED_INCOME' } as const;
  const plan = allocateFromSpendingHistory(
    income,
    bills,
    {
      groceriesOere:
        groceries ?? Math.max(0, Math.floor(income / 2) - Number(fixed) - (transportation ?? 0)),
      transportationOere: transportation ?? 0,
      funOere: observed?.funOere ?? 0,
    },
    preference,
    extra,
  );
  if ('shortfallOere' in plan) return { error: 'ESSENTIALS_EXCEED_INCOME' } as const;
  return plan;
}

/** Legacy offline setup has no observed groceries. Reserve only the uncommitted balance. */
export function allocateBillsFirst(
  income: number,
  bills: Parameters<typeof allocateFromSpendingHistory>[1],
) {
  const fixed = total(bills.map((bill) => monthlyBillAllocation(bill.amountOere, bill.frequency)));
  return allocateFromSpendingHistory(income, bills, {
    groceriesOere: Math.max(0, income - fixed),
    funOere: 0,
  });
}

export function draftGuidance(plan: BudgetPlan) {
  const totals = calculatePlan(plan);
  const income = BigInt(totals.incomeOere);
  const needs = plan.pots.reduce(
    (sum, pot, index) =>
      pot.type === 'FIXED_EXPENSE' ||
      (pot.type === 'SPENDING' && (pot.purpose === 'GROCERIES' || pot.purpose === 'TRANSPORTATION'))
        ? sum + BigInt(totals.pots[index]!.allocationOere)
        : sum,
    0n,
  );
  if (plan.income.rows.some((row) => row.id === 'extra-pay'))
    return 'Extra pay covers essential costs first. Your preference applies to the remainder.';
  if (needs * 100n >= income * 95n)
    return 'Essentials leave little room. The remaining balance is available for spending.';
  if (needs * 100n >= income * 80n)
    return 'Essentials use most of your income. We kept savings low to leave spending money.';
  if (needs * 2n > income)
    return 'Essentials exceed 50% of income, so we reduced the savings target.';
  return 'Your preference determines where any surplus goes.';
}

export type DraftAmount = number | null | 'invalid';
export type PotProgress = {
  id: string;
  status: 'complete' | 'not-entered' | 'incomplete' | 'invalid';
};
export type AllocationProgress = { pots: PotProgress[] } & (
  | {
      status: 'ready';
      incomeOere: number;
      enteredAllocationOere: number;
      remainingOere: number;
      missingPotAmounts: number;
    }
  | { status: 'income-incomplete' | 'invalid' | 'overflow' }
);
/** Missing values stay missing: the remainder describes entered allocations only. */
export function calculateAllocationProgress(
  income: readonly DraftAmount[],
  pots: readonly { id: string; amounts: readonly DraftAmount[] }[],
): AllocationProgress {
  const invalid = (amount: DraftAmount) =>
    amount !== null && (typeof amount !== 'number' || !Number.isSafeInteger(amount) || amount < 0);
  const progress: PotProgress[] = pots.map(({ id, amounts }) => ({
    id,
    status: amounts.some(invalid)
      ? 'invalid'
      : amounts.length > 0 && amounts.every((amount) => amount === null)
        ? 'not-entered'
        : amounts.some((amount) => amount === null)
          ? 'incomplete'
          : 'complete',
  }));
  if (income.some(invalid) || progress.some((pot) => pot.status === 'invalid')) {
    return { status: 'invalid', pots: progress };
  }
  if (!income.length || income.some((amount) => amount === null)) {
    return { status: 'income-incomplete', pots: progress };
  }
  const amounts = pots.flatMap((pot) => pot.amounts);
  const numbers = (values: readonly DraftAmount[]) =>
    values.filter((value): value is number => typeof value === 'number');
  try {
    const incomeOere = total(numbers(income));
    const enteredAllocationOere = total(numbers(amounts));
    return {
      status: 'ready',
      pots: progress,
      incomeOere,
      enteredAllocationOere,
      remainingOere: incomeOere - enteredAllocationOere,
      missingPotAmounts: amounts.filter((amount) => amount === null).length,
    };
  } catch (error) {
    if (!(error instanceof AllocationError)) throw error;
    return { status: 'overflow', pots: progress };
  }
}

/** Review a residual allocation without choosing priorities or mutating the plan. */
export function proposeSavingsUpdate(plan: BudgetPlan, potId: string, rowId: string) {
  const pot = plan.pots.find((item) => item.id === potId && item.type === 'SAVINGS');
  const row = pot?.rows.find((item) => item.id === rowId);
  if (!pot || !row) throw new Error('INVALID_SAVINGS_ROW');
  const totals = calculatePlan(plan);
  const afterOere = row.amountOere + totals.unallocatedOere;
  if (afterOere < 0) throw new Error('INSUFFICIENT_CAPACITY');
  if (!Number.isSafeInteger(afterOere)) throw new AllocationError('AMOUNT_OVERFLOW');
  const beforePotOere = totals.pots.find((item) => item.id === potId)!.allocationOere;
  return {
    potId,
    rowId,
    beforeOere: row.amountOere,
    afterOere,
    beforePotOere,
    afterPotOere: beforePotOere + totals.unallocatedOere,
  };
}

/** Preserve a manually entered transportation allowance during explicit auto allocation. */
export function reserveTransportation(incomeOere: number, amounts: readonly number[]) {
  if (amounts.some((a) => !Number.isSafeInteger(a) || a < 0))
    throw new AutoAllocationError('INVALID_INCOME');
  const transportationOere = total([...amounts]);
  if (transportationOere >= incomeOere) throw new AutoAllocationError('BILLS_EXCEED_CAPACITY');
  return { transportationOere, remainingIncomeOere: incomeOere - transportationOere };
}
