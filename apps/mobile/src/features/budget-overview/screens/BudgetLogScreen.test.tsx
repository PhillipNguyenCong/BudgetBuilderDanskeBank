import { fireEvent, render, screen } from '@testing-library/react-native';
import { BudgetLogScreen } from './BudgetLogScreen';
import { spendingSummary } from '../../../tests/spendingFixtures';
it('US-12: lists active months vertically, newest first, and opens the selected overview', async () => {
  const summary = spendingSummary();
  summary.budget.createdAt = '2026-09-01T12:00:00Z';
  summary.startMonth = '2026-09';
  summary.currentMonth = '2026-11';
  summary.month = '2026-11';
  summary.snapshotDate = '2026-11-30';
  summary.quality.coverage = { from: '2026-09-01', to: '2026-10-31', completeMonths: 2 };
  summary.availableMonths = ['2026-08', '2026-09', '2026-10', '2026-11'];
  const spending = summary.budget.plan.pots.find((pot) => pot.type === 'SPENDING')!;
  const savings = summary.budget.plan.pots.find((pot) => pot.type === 'SAVINGS')!;
  spending.rollover = { enabled: true, destination: 'TO_SAVINGS', targetPotId: savings.id };
  const onOpenMonth = jest.fn();
  await render(
    <BudgetLogScreen
      budgetId="saved"
      onBack={jest.fn()}
      onOpenMonth={onOpenMonth}
      load={async (_id, _signal, month) =>
        month
          ? {
              ...summary,
              month,
              snapshotDate: month === '2026-09' ? '2026-09-30' : '2026-10-31',
              pots: month === '2026-09' ? summary.pots : [],
              overall: {
                ...summary.overall,
                remainingOere: month === '2026-09' ? 280000 : -10000,
                overspentOere: month === '2026-09' ? 0 : 10000,
              },
            }
          : summary
      }
    />,
  );
  expect(await screen.findByText('3 months since September 2026')).toBeVisible();
  expect(await screen.findByRole('header', { name: 'Estimated total savings' })).toBeVisible();
  expect(screen.getByText('14.800 kr.')).toBeVisible();
  expect(screen.getByText('12.000 kr.')).toBeVisible();
  expect(screen.getByText('2.800 kr.')).toBeVisible();
  expect(await screen.findByText('Estimated rollover to savings · 2.800 kr.')).toBeVisible();
  expect(screen.getByText('100 kr. over everyday allowance')).toBeVisible();
  expect(screen.getAllByText('Planned savings · 4.000 kr.')).toHaveLength(3);
  expect(screen.getByText('Activity coverage unavailable')).toBeVisible();
  expect(screen.getByRole('header', { name: 'Past months' })).toBeVisible();
  expect(screen.getAllByText('View recap')).toHaveLength(2);
  expect(screen.getByText('View dashboard')).toBeVisible();
  expect(screen.queryByRole('button', { name: 'View August 2026 budget' })).toBeNull();
  expect(screen.getAllByRole('button').map((button) => button.props.accessibilityLabel)).toEqual([
    'Back',
    'View November 2026 budget',
    'View October 2026 budget',
    'View September 2026 budget',
  ]);
  await fireEvent.press(screen.getByRole('button', { name: 'View October 2026 budget' }));
  expect(onOpenMonth).toHaveBeenCalledWith('2026-10');
});
it('US-10: a failed log request offers retry without a false month list', async () => {
  const load = jest
    .fn()
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce({
      ...spendingSummary(),
      startMonth: '2026-10',
      currentMonth: '2026-10',
      availableMonths: ['2026-10'],
    });
  await render(
    <BudgetLogScreen budgetId="saved" onBack={jest.fn()} onOpenMonth={jest.fn()} load={load} />,
  );
  expect(await screen.findByText('Could not load budget log. offline')).toBeVisible();
  expect(screen.queryByRole('button', { name: /View .* budget/ })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByRole('button', { name: 'View October 2026 budget' })).toBeVisible();
});
