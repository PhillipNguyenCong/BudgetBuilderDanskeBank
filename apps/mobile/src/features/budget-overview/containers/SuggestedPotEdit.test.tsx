import { fireEvent, render, screen } from '@testing-library/react-native';
import type { BudgetPlan } from '@budget-builder/contracts';
import { ApiError } from '../../../lib/api';
import { savedBudget } from '../../../tests/spendingFixtures';
import { getBudget, updateBudget } from '../../budget-shared';
import { SuggestedPotEdit } from './SuggestedPotEdit';

jest.mock('../../budget-shared', () => ({
  ...jest.requireActual('../../budget-shared'),
  getBudget: jest.fn(),
  updateBudget: jest.fn(),
}));

jest.mock('../../budget-editor', () => {
  const { Button } = jest.requireActual('../../../foundation/components/Button');
  return {
    BudgetEditor: ({
      initialPlan,
      submitDisabled,
      onSubmit,
      feedback,
    }: {
      initialPlan: BudgetPlan;
      submitDisabled: boolean;
      onSubmit: (plan: BudgetPlan) => void;
      feedback: React.ReactNode;
    }) => (
      <>
        {feedback}
        <Button
          label="Save changes"
          disabled={submitDisabled}
          onPress={() => onSubmit(initialPlan)}
        />
      </>
    ),
  };
});

beforeEach(() => jest.resetAllMocks());

async function review(budget = savedBudget()) {
  budget.totals.unallocatedOere = 5000;
  const onSaved = jest.fn();
  await render(
    <SuggestedPotEdit budget={budget} potId="spending" excessOere={9000} onSaved={onSaved} />,
  );
  await fireEvent.press(screen.getByRole('button', { name: /Review a .* allowance increase/ }));
  return onSaved;
}

it('caps an adjustment at available income and waits for explicit save', async () => {
  const budget = savedBudget();
  const original = structuredClone(budget.plan);
  jest.mocked(getBudget).mockResolvedValue(budget);
  jest.mocked(updateBudget).mockResolvedValue(budget);

  const onSaved = await review(budget);
  expect(await screen.findByText('Review allowance adjustment')).toBeVisible();
  expect(updateBudget).not.toHaveBeenCalled();

  await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
  const expected = structuredClone(original);
  expected.pots.find((pot) => pot.id === 'spending')!.rows[0]!.amountOere += 5000;
  expect(updateBudget).toHaveBeenCalledWith(budget.id, budget.revision, expected);
  expect(budget.plan).toEqual(original);
  expect(onSaved).toHaveBeenCalledTimes(1);
});

it('refreshes a stale suggestion before the user can edit a plan', async () => {
  const budget = savedBudget();
  jest.mocked(getBudget).mockResolvedValue({ ...budget, revision: budget.revision + 1 });

  const onSaved = await review(budget);
  expect(await screen.findByText(/The saved plan changed/)).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Save changes' })).toBeNull();
  expect(updateBudget).not.toHaveBeenCalled();
  expect(onSaved).toHaveBeenCalledTimes(1);
});

it.each([
  new ApiError('PLAN_CONFLICT', 'A newer revision exists.', 409),
  new ApiError('SAVE_UNCONFIRMED', 'Could not confirm the write.', undefined, true),
])('blocks a repeat save after %s and refreshes on close', async (failure) => {
  const budget = savedBudget();
  jest.mocked(getBudget).mockResolvedValue(budget);
  jest.mocked(updateBudget).mockRejectedValue(failure);

  const onSaved = await review(budget);
  await fireEvent.press(await screen.findByRole('button', { name: 'Save changes' }));
  expect(await screen.findByText(/Refresh saved budgets/)).toBeVisible();
  expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();
  expect(updateBudget).toHaveBeenCalledTimes(1);
  await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
  expect(onSaved).toHaveBeenCalledTimes(1);
});

it('rejects an adjustment when the latest plan has insufficient unallocated income', async () => {
  const budget = savedBudget();
  jest.mocked(getBudget).mockResolvedValue({
    ...budget,
    totals: { ...budget.totals, unallocatedOere: 4999 },
  });

  await review(budget);
  expect(await screen.findByText(/This adjustment is no longer available/)).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Save changes' })).toBeNull();
  expect(updateBudget).not.toHaveBeenCalled();
});

it('keeps the review open for a retry when a save fails with a known outcome', async () => {
  const budget = savedBudget();
  jest.mocked(getBudget).mockResolvedValue(budget);
  jest
    .mocked(updateBudget)
    .mockRejectedValueOnce(new ApiError('REJECTED', 'The plan could not be saved.', 422))
    .mockResolvedValueOnce(budget);

  const onSaved = await review(budget);
  await fireEvent.press(await screen.findByRole('button', { name: 'Save changes' }));
  expect(await screen.findByText('The plan could not be saved.')).toBeVisible();
  expect(onSaved).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
  expect(onSaved).toHaveBeenCalledTimes(1);
  expect(updateBudget).toHaveBeenCalledTimes(2);
});
