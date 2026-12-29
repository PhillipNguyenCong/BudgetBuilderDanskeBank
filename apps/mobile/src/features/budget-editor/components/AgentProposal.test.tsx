import { fireEvent, render, screen } from '@testing-library/react-native';
import type { BudgetSuggestion } from '@budget-builder/contracts';
import { billSuggestions } from '../../../tests/billSuggestionFixtures';
import { manualPlan } from '../../budget-creation/api';
import { suggestBudget } from '../../budget-shared';
import { BudgetEditor } from './BudgetEditor';
jest.mock('../../budget-shared/api/agent', () => ({ suggestBudget: jest.fn() }));
const proposal: BudgetSuggestion = {
  kind: 'budget',
  source: 'LOCAL_AGENT',
  explanation: 'Review your spending.',
  evidence: {
    ...billSuggestions(),
    suggestions: [],
    spendingHistory: {
      from: '2026-07-01',
      to: '2026-08-31',
      completeMonths: 2,
      reviewCount: 1,
      excludedOere: 1500,
      groceriesOere: 200000,
      funOere: 100000,
    },
  },
  allocation: {
    incomeOere: 1000000,
    fixedExpensesOere: 0,
    groceriesOere: 200000,
    funOere: 100000,
    savingsOere: 700000,
  },
};
async function mount() {
  const save = jest.fn();
  await render(
    <BudgetEditor
      initialPlan={manualPlan()}
      startBlank
      creationStep="allocate"
      proposalAccountId="demo-account"
      onSubmit={save}
      salarySuggestion={{
        accountId: 'demo-account',
        snapshotDate: '2026-09-03',
        suggestion: { transactionId: 'salary', paymentDate: '2026-08-31', amountOere: 1000000 },
        explanation: 'Synthetic salary',
      }}
    />,
  );
  return save;
}
it('US-04: previews without saving, keeps the entered name and applies only confirmed amounts', async () => {
  jest.mocked(suggestBudget).mockResolvedValue(proposal);
  const save = await mount();
  await fireEvent.changeText(screen.getByLabelText('Budget name'), 'My plan');
  expect(screen.getByLabelText('Groceries row 1 amount in DKK')).toHaveDisplayValue('');
  await fireEvent.press(await screen.findByText('Use suggested amounts'));
  expect(screen.getByLabelText('Budget name')).toHaveDisplayValue('My plan');
  expect(screen.getByLabelText('Groceries row 1 amount in DKK')).toHaveDisplayValue('2.000');
  expect(screen.getByLabelText('Savings row 1 amount in DKK')).toHaveDisplayValue('7.000');
  expect(save).not.toHaveBeenCalled();
});
it('US-04: editing an amount cancels a late proposal', async () => {
  jest.mocked(suggestBudget).mockImplementation(() => new Promise(() => {}));
  await mount();
  const signal = jest.mocked(suggestBudget).mock.calls.at(-1)![1];
  await fireEvent.changeText(screen.getByLabelText('Groceries row 1 amount in DKK'), '357');
  expect(signal.aborted).toBe(true);
  expect(screen.queryByText('Use suggested amounts')).toBeNull();
});

it('US-10: unavailable suggestions leave manual entry usable', async () => {
  jest.mocked(suggestBudget).mockRejectedValue(new Error('offline'));
  await mount();
  expect(await screen.findByText(/Suggestions are unavailable/)).toBeVisible();
  await fireEvent.press(screen.getByText('Continue manually'));
  expect(screen.queryByText('Use suggested amounts')).toBeNull();
  expect(screen.getByLabelText('Income row 1 amount in DKK')).toHaveDisplayValue('10.000');
});
