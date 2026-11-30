import { DateSchema, NonNegativeOereSchema, type SpendingNumbers } from '@budget-builder/contracts';

export function remainingDays(date: string): number {
  DateSchema.parse(date);
  const day = new Date(`${date}T00:00:00Z`);
  const end = new Date(day);
  end.setUTCMonth(day.getUTCMonth() + 1, 0);
  return end.getUTCDate() - day.getUTCDate() + 1;
}

/** Round a non-negative allowance directly from integer oere to whole DKK. */
export function periodShareDkk(amountOere: bigint, days: number, periodDays: number) {
  const denominator = BigInt(days * 100);
  return Number((amountOere * BigInt(periodDays) + denominator / 2n) / denominator);
}

function plannedPeriodDkk(monthlyOere: number, month: string, days: number): number {
  NonNegativeOereSchema.parse(monthlyOere);
  return periodShareDkk(BigInt(monthlyOere), remainingDays(`${month}-01`), days);
}

export const plannedDailyDkk = (monthlyOere: number, month: string) =>
  plannedPeriodDkk(monthlyOere, month, 1);

export const plannedWeeklyDkk = (monthlyOere: number, month: string) =>
  plannedPeriodDkk(monthlyOere, month, 7);

export function monthlySpendingPace(
  numbers: Pick<SpendingNumbers, 'allocationOere' | 'carriedInOere' | 'remainingOere'>,
  date: string,
): 'on-pace' | 'ahead-of-pace' | 'over-budget' | 'unavailable' {
  if (numbers.remainingOere < 0) return 'over-budget';
  const allowance = BigInt(numbers.allocationOere) + BigInt(numbers.carriedInOere);
  if (allowance === 0n) return 'unavailable';

  const monthDays = remainingDays(`${date.slice(0, 7)}-01`);
  const elapsedDays = monthDays - remainingDays(date) + 1;
  // The remainder already includes booked spending and known outstanding commitments.
  const used = allowance - BigInt(numbers.remainingOere);
  return used * BigInt(monthDays) > allowance * BigInt(elapsedDays) ? 'ahead-of-pace' : 'on-pace';
}
