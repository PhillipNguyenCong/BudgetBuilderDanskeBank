import { BudgetPlanSchema } from '@budget-builder/contracts';
import { validateAllocation } from '@budget-builder/budget-core';
import type { StoredBudget } from '../../features/budgets/repository.js';
import type { BankDataProvider } from './bank-data-provider.js';
import { JsonBankDataProvider } from './json-bank-data-provider.js';

const accountId = 'demo-hverdagskonto';
const activatedAt = '2026-07-01T10:00:00Z';
const snapshotAt = '2026-12-07T12:00:00Z';

function movement(bookedOn: string, label: string, amount: number) {
  return {
    id: `hverdagskonto-${bookedOn}-${label.toLowerCase()}`,
    bookedOn,
    direction: amount > 0 ? 'CREDIT' : 'DEBIT',
    amount: { value: amount, currency: 'DKK' },
    status: 'BOOKED',
    originalTransactionText: label,
  };
}

const monthlySpending = [
  { month: '07', groceries: 2850, fun: 1300 },
  { month: '08', groceries: 3300, fun: 2400 },
  { month: '09', groceries: 2600, fun: 1050 },
  { month: '10', groceries: 4050, fun: 2600 },
  { month: '11', groceries: 3100, fun: 1800 },
];

const exportData = {
  meta: {
    generatedAt: snapshotAt,
    period: { from: '2026-07-01', to: '2026-12-07' },
  },
  account: {
    id: accountId,
    name: 'Hverdagskonto',
    currency: 'DKK',
    accountNumber: '0000004726',
    lastUpdated: snapshotAt,
  },
  transactions: {
    isSuccess: true,
    items: [
      ...monthlySpending.flatMap(({ month, groceries, fun }) => {
        const date = `2026-${month}`;
        return [
          movement(`${date}-01`, 'Salary', 24000),
          movement(`${date}-02`, 'Rent', -9000),
          movement(`${date}-04`, 'Netto', -Math.floor(groceries / 3)),
          movement(`${date}-11`, 'Cinemaxx', -250),
          movement(`${date}-16`, 'Føtex', -(groceries - 2 * Math.floor(groceries / 3))),
          movement(`${date}-21`, 'Matas', -(fun - 250)),
          movement(`${date}-25`, 'Netto', -Math.floor(groceries / 3)),
        ];
      }),
      movement('2026-12-01', 'Salary', 24000),
      movement('2026-12-02', 'Rent', -9000),
      movement('2026-12-04', 'Netto', -620),
      movement('2026-12-06', 'Cinemaxx', -250),
    ],
  },
  payments: { isSuccess: true, items: [] },
};

const rolloverOff = { enabled: false, destination: null, targetPotId: null };

export function createHverdagskontoDemo(primary: BankDataProvider, ownerId: string) {
  const supplemental = new JsonBankDataProvider({ ownerId, load: async () => exportData });
  const bank: BankDataProvider = {
    getProfile: (owner) => primary.getProfile(owner),
    async listAccounts(owner) {
      const main = await primary.listAccounts(owner);
      if (!main) return null;
      const extra = await supplemental.listAccounts(owner);
      return { ...main, items: [...main.items, ...(extra?.items ?? [])] };
    },
    getSnapshot: (owner, id) => (id === accountId ? supplemental : primary).getSnapshot(owner, id),
  };
  const plan = BudgetPlanSchema.parse({
    name: 'Hverdagskonto',
    income: {
      id: 'income',
      name: 'Monthly salary',
      color: 'OCEAN',
      rows: [{ id: 'salary', label: 'Take-home salary', amountOere: 2400000 }],
    },
    pots: [
      {
        id: 'groceries',
        type: 'SPENDING',
        purpose: 'GROCERIES',
        name: 'Groceries',
        color: 'SKY',
        rows: [{ id: 'grocery-allowance', label: 'Groceries', amountOere: 350000 }],
        rollover: rolloverOff,
      },
      {
        id: 'fun',
        type: 'SPENDING',
        purpose: 'FUN',
        name: 'Fun budget',
        color: 'LAVENDER',
        rows: [{ id: 'fun-allowance', label: 'Fun', amountOere: 200000 }],
        rollover: rolloverOff,
      },
      {
        id: 'bills',
        type: 'FIXED_EXPENSE',
        name: 'Fixed expenses',
        color: 'SAND',
        rows: [{ id: 'rent', label: 'Rent', amountOere: 900000, subtype: 'RENT' }],
      },
      {
        id: 'savings',
        type: 'SAVINGS',
        name: 'Savings',
        color: 'MINT',
        rows: [{ id: 'monthly-savings', label: 'Savings', amountOere: 950000 }],
      },
    ],
  });
  validateAllocation(plan);
  const budget: StoredBudget = {
    id: 'demo-hverdagskonto-budget',
    ownerId,
    accountId,
    revision: 1,
    createdAt: activatedAt,
    updatedAt: activatedAt,
    plan,
  };
  return { bank, budget };
}
