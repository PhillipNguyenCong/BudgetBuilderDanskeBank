import type { Budget } from '@budget-builder/contracts';
import { act } from '@testing-library/react-native';
import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { Alert } from 'react-native';
import Tabs from '../app/(tabs)/_layout';
import BudgetLayout from '../app/(tabs)/budget/_layout';
import CreateBudget from '../app/(tabs)/budget/create';
import BudgetHome from '../app/(tabs)/budget/index';
import BudgetPot from '../app/(tabs)/budget/pot';
import BudgetActivity from '../app/(tabs)/budget/activity';
import SelectAccount from '../app/(tabs)/budget/select-account';
import Cards from '../app/(tabs)/cards';
import Home from '../app/(tabs)/home';
import More from '../app/(tabs)/more';
import Root from '../app/index';
import type { AccountSelectionData } from '../features/account-selection/api';
import { createBudget } from '../features/budget-shared';

let mockSaved: Budget[] = [];
const mockSelection: AccountSelectionData = {
  user: { id: 'demo-user', displayName: 'Demo Customer', isDemo: true },
  accounts: {
    items: [
      {
        id: 'owned',
        name: 'Everyday',
        currency: 'DKK',
        maskedIdentifier: '••1234',
        availableBalanceOere: null,
        bookedBalanceOere: null,
        updatedAt: null,
        issues: [],
      },
    ],
    quality: {
      asOf: '2026-09-03T12:00:00Z',
      coverage: { from: '2026-07-01', to: '2026-09-03', completeMonths: 2 },
      duplicatesRemoved: 0,
      issues: [],
    },
  },
  usedAccountIds: [],
};
jest.mock('../features/account-selection/api/accounts', () => ({
  loadAccountSelection: jest.fn(async () => mockSelection),
}));
jest.mock('../features/budget-shared/api/budgets', () => ({
  listBudgets: jest.fn(async () => mockSaved),
  createBudget: jest.fn(async (accountId, plan) => {
    const { calculatePlan } = require('@budget-builder/budget-core/allocations');
    const saved = {
      id: 'new-budget',
      accountId,
      plan,
      revision: 1,
      totals: calculatePlan(plan),
      createdAt: '2026-11-09T12:00:00Z',
      updatedAt: '2026-11-09T12:00:00Z',
    };
    mockSaved = [saved];
    return saved;
  }),
}));

jest.mock('../features/budget-overview/api', () => ({
  getSpendingSummary: jest.fn(async (id) => {
    const { spendingSummary } = require('./spendingFixtures');
    return spendingSummary(mockSaved.find((budget) => budget.id === id));
  }),
  getBudgetActivity: jest.fn(async () => ({
    budgetRevision: 1,
    snapshotVersion: 'a'.repeat(64),
    snapshotDate: '2026-10-15',
    items: [],
    page: { offset: 0, limit: 25, total: 0, hasMore: false },
  })),
  getBudgetTransaction: jest.fn(),
  correctBudgetTransaction: jest.fn(),
}));

beforeEach(() => {
  mockSaved = [];
  jest.clearAllMocks();
});

it('US-03: cancelling manual setup discards only the local draft and never writes a budget', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  try {
    const router = await renderRouter(
      {
        index: Root,
        '(tabs)/_layout': Tabs,
        '(tabs)/budget/_layout': BudgetLayout,
        '(tabs)/budget/index': BudgetHome,
        '(tabs)/budget/pot': BudgetPot,
        '(tabs)/budget/activity': BudgetActivity,
        '(tabs)/budget/select-account': SelectAccount,
        '(tabs)/budget/create': CreateBudget,
        '(tabs)/home': Home,
        '(tabs)/cards': Cards,
        '(tabs)/more': More,
      },
      { initialUrl: '/budget/create?accountId=owned' },
    );
    await screen.findByLabelText('Budget name');
    await fireEvent.changeText(screen.getByLabelText('Budget name'), 'Unsaved plan');
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(alert).toHaveBeenCalledWith(
      'Discard budget draft?',
      expect.any(String),
      expect.any(Array),
    );
    expect(screen.getByLabelText('Budget name')).toHaveDisplayValue('Unsaved plan');
    const discard = alert.mock.calls[0]![2]!.find((button) => button.text === 'Discard draft')!;
    await act(() => discard.onPress!());
    expect(await screen.findByText('Select an account')).toBeVisible();
    expect(router.getPathname()).toBe('/budget/select-account');
    expect(createBudget).not.toHaveBeenCalled();
  } finally {
    alert.mockRestore();
  }
});

it('US-03: routes account selection through manual creation to the saved plan without a discard prompt', async () => {
  mockSaved = [];
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  try {
    const router = await renderRouter(
      {
        index: Root,
        '(tabs)/_layout': Tabs,
        '(tabs)/budget/_layout': BudgetLayout,
        '(tabs)/budget/index': BudgetHome,
        '(tabs)/budget/pot': BudgetPot,
        '(tabs)/budget/activity': BudgetActivity,
        '(tabs)/budget/select-account': SelectAccount,
        '(tabs)/budget/create': CreateBudget,
        '(tabs)/home': Home,
        '(tabs)/cards': Cards,
        '(tabs)/more': More,
      },
      { initialUrl: '/' },
    );
    await fireEvent.press(await screen.findByRole('button', { name: 'Create budget' }));
    await fireEvent.press(
      await screen.findByRole('radio', { name: 'Everyday, ••1234, Available balance unknown' }),
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
    expect(await screen.findByLabelText('Budget name')).toBeVisible();
    await fireEvent.changeText(screen.getByLabelText('Budget name'), 'November plan');
    for (const [name, amount] of [
      ['Income', '24000,55'],
      ['Groceries', '0'],
      ['Fun budget', '8000.10'],
      ['Fixed expenses', '12000,20'],
      ['Savings', '4000.25'],
    ]) {
      if (name === 'Fixed expenses') {
        await fireEvent.press(screen.getByRole('button', { name: 'Add bills to Fixed expenses' }));
        await fireEvent.press(screen.getByRole('button', { name: 'Add bill to Fixed expenses' }));
        await fireEvent.changeText(screen.getByLabelText('Fixed expenses row 1 label'), 'Rent');
        await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
      }
      await fireEvent.changeText(screen.getByLabelText(`${name} row 1 amount in DKK`), amount);
      if (name === 'Fixed expenses') {
        await fireEvent.press(screen.getByRole('button', { name: 'OK' }));
        await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
      }
    }
    await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
    expect(createBudget).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Create budget' }));
    expect(await screen.findByRole('button', { name: 'View Income details' })).toBeVisible();
    expect(router.getPathname()).toBe('/budget');
    expect(screen.getByRole('header', { name: 'November plan' })).toBeVisible();
    expect(screen.getByRole('tab', { name: 'Budget' })).toBeSelected();
    expect(createBudget).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByRole('button', { name: 'View Fixed expenses details' }));
    expect(await screen.findByText('Rent: 12.000,20 kr.')).toBeVisible();
    expect(router.getPathname()).toBe('/budget/pot');
    expect(screen.getByRole('tab', { name: 'Budget' })).toBeSelected();
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    await screen.findByRole('button', { name: 'View Income details' });
    expect(createBudget).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'View Income details' })).toHaveAccessibilityValue({
      text: '24.000,55 kr., planned per month',
    });
    expect(mockSaved[0]!.plan.income.rows[0]!.amountOere).toBe(2400055);
    expect(mockSaved[0]!.totals.unallocatedOere).toBe(0);
    expect(alert).not.toHaveBeenCalled();
  } finally {
    alert.mockRestore();
  }
});

jest.mock('../features/budget-creation/api/setup', () => ({
  loadBudgetSetup: jest.fn(async () => ({
    account: mockSelection.accounts.items[0],
    quality: mockSelection.accounts.quality,
  })),
}));
