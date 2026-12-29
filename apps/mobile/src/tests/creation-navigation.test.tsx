import { calculatePlan } from '@budget-builder/budget-core/allocations';
import { createBudgetExample, type Budget } from '@budget-builder/contracts';
import { act } from '@testing-library/react-native';
import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { Alert } from 'react-native';
import Tabs from '../app/(tabs)/_layout';
import BudgetLayout from '../app/(tabs)/budget/_layout';
import CreateBudget from '../app/(tabs)/budget/create';
import EditBudget from '../app/(tabs)/budget/edit';
import BudgetHome from '../app/(tabs)/budget/index';
import BudgetPot from '../app/(tabs)/budget/pot';
import BudgetActivity from '../app/(tabs)/budget/activity';
import SelectAccount from '../app/(tabs)/budget/select-account';
import Cards from '../app/(tabs)/cards';
import Home from '../app/(tabs)/home';
import More from '../app/(tabs)/more';
import Root from '../app/index';
import type { AccountSelectionData } from '../features/account-selection/api';
import { createBudget, updateBudget } from '../features/budget-shared';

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
  listAccounts: jest.fn(async () => mockSelection.accounts),
  loadAccountSelection: jest.fn(async () => mockSelection),
}));
jest.mock('../features/budget-shared/api/budgets', () => ({
  listBudgets: jest.fn(async () => mockSaved),
  getBudget: jest.fn(async (id) => mockSaved.find((budget) => budget.id === id)),
  updateBudget: jest.fn(async (id, revision, plan) => {
    const saved = mockSaved.find((budget) => budget.id === id)!;
    const { ApiError } = require('../lib/api');
    if (revision !== saved.revision)
      throw new ApiError('REVISION_CONFLICT', 'This budget changed while you were editing.', 409);
    const { calculatePlan } = require('@budget-builder/budget-core/allocations');
    const updated = { ...saved, revision: revision + 1, plan, totals: calculatePlan(plan) };
    mockSaved = [updated];
    return updated;
  }),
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
        '(tabs)/budget/edit': EditBudget,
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

it('US-03/13: creates a plan, saves an edit and returns to the refreshed overview', async () => {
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
        '(tabs)/budget/edit': EditBudget,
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
    const original = mockSaved[0]!;
    await fireEvent.press(screen.getByRole('button', { name: 'Edit budget' }));
    expect(await screen.findByText('Everyday · ••1234')).toBeVisible();
    expect(screen.getByLabelText('Budget name')).toHaveDisplayValue('November plan');
    expect(screen.queryByRole('button', { name: 'Create Auto Budget' })).toBeNull();
    await fireEvent.changeText(screen.getByLabelText('Budget name'), 'Updated November plan');
    await fireEvent.changeText(screen.getByLabelText('Fun budget row 1 amount in DKK'), '7500.50');
    await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByRole('header', { name: 'Updated November plan' })).toBeVisible();
    expect(updateBudget).toHaveBeenCalledWith(
      original.id,
      original.revision,
      {
        ...original.plan,
        name: 'Updated November plan',
        pots: original.plan.pots.map((pot) =>
          pot.type === 'SPENDING' && pot.purpose === 'FUN'
            ? { ...pot, rows: [{ ...pot.rows[0], amountOere: 750050 }] }
            : pot,
        ),
      },
      expect.any(Object),
    );
    expect(router.getPathname()).toBe('/budget');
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
    expect(mockSaved[0]!.totals.unallocatedOere).toBe(49960);
    expect(alert).not.toHaveBeenCalled();
  } finally {
    alert.mockRestore();
  }
});

it('US-13: retains the draft on revision conflict and requires confirmation to reload', async () => {
  const plan = createBudgetExample.plan;
  const saved = {
    id: 'existing',
    accountId: 'owned',
    plan,
    totals: calculatePlan(plan),
    revision: 1,
    createdAt: '2026-11-09T12:00:00Z',
    updatedAt: '2026-11-09T12:00:00Z',
  };
  mockSaved = [saved];
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  try {
    const router = await renderRouter(
      {
        index: Root,
        '(tabs)/_layout': Tabs,
        '(tabs)/budget/_layout': BudgetLayout,
        '(tabs)/budget/index': BudgetHome,
        '(tabs)/budget/edit': EditBudget,
        '(tabs)/home': Home,
        '(tabs)/cards': Cards,
        '(tabs)/more': More,
      },
      { initialUrl: '/budget' },
    );
    await fireEvent.press(await screen.findByRole('button', { name: 'Edit budget' }));
    await fireEvent.changeText(await screen.findByLabelText('Budget name'), 'Local edits');
    mockSaved = [{ ...saved, revision: 2, plan: { ...plan, name: 'Newer saved plan' } }];
    await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Check saved plan' }));
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();
    await fireEvent.press(await screen.findByRole('button', { name: 'Reload saved plan' }));
    expect(screen.getByLabelText('Budget name')).toHaveDisplayValue('Local edits');
    const reload = alert.mock.calls[0]![2]!.find((button) => button.text === 'Reload plan')!;
    await act(() => reload.onPress!());
    expect(screen.getByLabelText('Budget name')).toHaveDisplayValue('Newer saved plan');
    await fireEvent.changeText(screen.getByLabelText('Budget name'), 'Discarded draft');
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    const discard = alert.mock.calls[1]![2]!.find((button) => button.text === 'Discard edits')!;
    await act(() => discard.onPress!());
    expect(await screen.findByRole('header', { name: 'Newer saved plan' })).toBeVisible();
    expect(router.getPathname()).toBe('/budget');
    expect(updateBudget).toHaveBeenCalledTimes(1);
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
