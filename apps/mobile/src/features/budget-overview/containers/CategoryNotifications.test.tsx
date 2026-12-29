import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import {
  activityItem,
  activityPage,
  savedBudget,
  spendingSummary,
} from '../../../tests/spendingFixtures';
import { BudgetHomeScreen } from '../screens/BudgetHomeScreen';
import { getBudgetActivity, correctBudgetTransaction } from '../api';
jest.mock('../../budget-shared/api/agent', () => ({
  suggestCategory: jest.fn(async () => ({ potId: 'spending' })),
}));
jest.mock('../api', () => ({ getBudgetActivity: jest.fn(), correctBudgetTransaction: jest.fn() }));

it('US-06: skips without writing, saves an explicit category, advances and keeps the empty inbox visible', async () => {
  const budget = savedBudget();
  const records = ['first', 'second'].map((id) => ({
    ...activityItem(),
    potId: null,
    needsReview: true,
    transaction: { ...activityItem().transaction, id, text: id },
  }));
  const version = () => String(records.length).repeat(64);
  const loadSpending = async () => ({
    ...spendingSummary(budget),
    uncategorizedCount: records.length,
    snapshotVersion: version(),
  });
  jest
    .mocked(getBudgetActivity)
    .mockImplementation(async (_, options) =>
      activityPage(options?.review === 'uncategorized' ? records : [], 0, 5, version()),
    );
  jest
    .mocked(correctBudgetTransaction)
    .mockImplementation(async (_, transactionId, _r, _b, decision) => {
      records.splice(
        records.findIndex((item) => item.transaction.id === transactionId),
        1,
      );
      return { transactionId, decision, revision: 1, updatedAt: budget.updatedAt };
    });
  await render(
    <BudgetHomeScreen
      load={async () => [budget]}
      loadSpending={loadSpending}
      onOpenBudgetLog={jest.fn()}
      onSelect={jest.fn()}
      onCreate={jest.fn()}
      onPreview={jest.fn()}
    />,
  );
  await fireEvent.press(
    await screen.findByRole('button', { name: 'Notifications. 2 transactions need a category' }),
  );
  expect(await screen.findByText('first')).toBeTruthy();
  expect(await screen.findByText(/AI suggestion ·/)).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Save and next' })).toBeDisabled();
  await fireEvent.press(screen.getByText('Skip for now'));
  expect(correctBudgetTransaction).not.toHaveBeenCalled();
  expect(await screen.findByText('second')).toBeTruthy();
  await fireEvent.press(screen.getAllByText(/^Expense ·/)[0]!);
  jest.mocked(correctBudgetTransaction).mockRejectedValueOnce(new Error('Could not save.'));
  await fireEvent.press(screen.getByText('Save and next'));
  expect(await screen.findByText('Could not save.')).toBeTruthy();
  expect(screen.getByText('2 transactions remaining')).toBeTruthy();
  expect(screen.getByText(/^Selected · Expense ·/)).toBeTruthy();
  await fireEvent.press(screen.getByText('Save and next'));
  expect(correctBudgetTransaction).toHaveBeenCalledWith(
    budget.id,
    'second',
    0,
    1,
    expect.objectContaining({ kind: 'EXPENSE' }),
  );
  expect(await screen.findByText('first')).toBeTruthy();
  await fireEvent.press(screen.getByText('Transfer · exclude from spending'));
  await fireEvent.press(screen.getByText('Save category'));
  expect(await screen.findByText('No transactions to categorize')).toBeTruthy();
  await fireEvent.press(screen.getByText('Close'));
  await fireEvent.press(
    screen.getByRole('button', { name: 'Notifications. 0 transactions need a category' }),
  );
  await waitFor(() => expect(screen.getByText('No transactions to categorize')).toBeTruthy());
  expect(records).toHaveLength(0);
});
