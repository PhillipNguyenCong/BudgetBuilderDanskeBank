import type { SpendingNumbers } from '@budget-builder/contracts';

export function spendingShareLeft(numbers: SpendingNumbers): number | null {
  const allowance = numbers.allocationOere + numbers.carriedInOere;
  return allowance > 0 ? Math.max(0, Math.min(1, numbers.remainingOere / allowance)) : null;
}
