import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Alert } from 'react-native';
import { manualPlan } from '../../budget-creation/api';
import { BudgetEditor } from './BudgetEditor';
import { MonthlySpendingEvidence } from './MonthlySpendingEvidence';

it.each([true, false])(
  'US-04/13: add and confirm removing Transportation, saved editor %s',
  async (saved) => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    try {
      await render(
        <BudgetEditor
          initialPlan={manualPlan()}
          editingSaved={saved}
          {...(saved ? {} : { creationStep: 'allocate' as const })}
        />,
      );
      await fireEvent.press(screen.getByText('Add Transportation'));
      const field = screen.getByLabelText('Transportation row 1 amount in DKK');
      await fireEvent.changeText(field, '500');
      await fireEvent.press(screen.getByText('Remove Transportation'));
      expect(screen.getByLabelText('Transportation row 1 amount in DKK')).toHaveDisplayValue('500');
      await act(() =>
        alert.mock.calls
          .at(-1)?.[2]
          ?.find((b) => b.text === 'Remove')
          ?.onPress?.(),
      );
      expect(screen.queryByLabelText('Transportation row 1 amount in DKK')).toBeNull();
    } finally {
      alert.mockRestore();
    }
  },
);
it('US-10: missing fare has a category but no fabricated amount', async () => {
  await render(
    <MonthlySpendingEvidence
      months={undefined}
      undated={[
        {
          id: 'dsb',
          label: 'DSB',
          category: 'TRANSPORTATION',
          amountOere: null,
          reason: 'Unknown amount.',
        },
      ]}
    />,
  );
  await fireEvent.press(screen.getByText('Missing amounts (1)'));
  expect(screen.getByText('DSB · Amount unknown · Transportation')).toBeVisible();
  expect(screen.queryByText(/Review transactions/)).toBeNull();
});
