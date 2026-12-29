import { fireEvent, render, screen } from '@testing-library/react-native';
import { manualPlan } from '../../budget-creation/api';
import { BudgetEditor } from './BudgetEditor';
import { MonthlySpendingEvidence } from './MonthlySpendingEvidence';

it.each([true, false])(
  'US-04/13: Transportation remains editable after it is added, saved editor %s',
  async (saved) => {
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
    expect(field).toHaveDisplayValue('500');
    expect(screen.queryByText('Remove Transportation')).toBeNull();
    expect(screen.queryByText('Add Transportation')).toBeNull();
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
