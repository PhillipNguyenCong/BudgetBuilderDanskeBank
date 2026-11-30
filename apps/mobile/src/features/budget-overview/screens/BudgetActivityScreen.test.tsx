import { fireEvent, render, screen } from '@testing-library/react-native';
import { activityItem, spendingSummary } from '../../../tests/spendingFixtures';
import * as api from '../api';
import { BudgetActivityScreen } from './BudgetActivityScreen';

it('puts the daily Groceries guide first and keeps the weekly guide in covered details', async () => {
  const summary = spendingSummary();
  const pot = summary.budget.plan.pots.find((item) => item.type === 'SPENDING')!;
  if (pot.type !== 'SPENDING') throw new Error('Expected a spending pot');
  pot.purpose = 'GROCERIES';
  await render(
    <BudgetActivityScreen
      budgetId={summary.budget.id}
      potId={pot.id}
      onBack={jest.fn()}
      onOpenActivity={jest.fn()}
      loadSummary={async () => summary}
      loadActivity={async () => ({
        budgetRevision: 1,
        snapshotVersion: summary.snapshotVersion,
        snapshotDate: summary.snapshotDate,
        items: [],
        page: { limit: 25, offset: 0, total: 0, hasMore: false },
      })}
    />,
  );
  await screen.findByText('About 165 kr. per day');
  const guides = screen.getAllByText(/^About (165|1\.153) kr\./);
  expect(guides.map((guide) => [guide.props.children].flat().join(''))).toEqual([
    'About 165 kr. per day',
    'About 1.153 kr. for the next 7 days · 17 days remaining',
  ]);
});

it('US-06: pot breakdown and linked transactions refresh after a correction', async () => {
  let corrected = false;
  const initial = spendingSummary();
  const loadSummary = jest.fn(async () =>
    corrected
      ? {
          ...initial,
          pots: initial.pots.map((p) => ({
            ...p,
            numbers: {
              ...p.numbers,
              recordedSpendingOere: 470000,
              remainingOere: 330000,
              weeklyGuideDkk: 1359,
              dailyGuideDkk: 194,
            },
          })),
        }
      : initial,
  );
  const loadActivity = jest.fn(async () => ({
    budgetRevision: 1,
    snapshotVersion: 'a'.repeat(64),
    snapshotDate: '2026-10-15',
    items: [activityItem()],
    page: { limit: 25, offset: 0, total: 1, hasMore: false },
  }));
  const save = jest.spyOn(api, 'correctBudgetTransaction').mockImplementation(async () => {
    corrected = true;
    return {
      transactionId: 'shop',
      revision: 1,
      decision: { kind: 'TRANSFER', potId: null },
      updatedAt: '2026-10-15T12:00:00Z',
    };
  });
  try {
    await render(
      <BudgetActivityScreen
        budgetId="saved"
        potId="spending"
        onBack={jest.fn()}
        onOpenActivity={jest.fn()}
        loadSummary={loadSummary}
        loadActivity={loadActivity}
      />,
    );
    expect(await screen.findByText('Booked: 5.200 kr.')).toBeVisible();
    expect(screen.getAllByText('Monthly allocation: 8.000 kr.')).toHaveLength(1);
    expect(screen.queryByText('Carried in: 0 kr.')).toBeNull();
    expect(screen.queryByText('Unconfirmed commitments: 0 kr.')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Plan and rollover' }));
    expect(screen.getByText('Rollover preference: off')).toBeVisible();
    await fireEvent.press(
      await screen.findByRole('button', { name: 'View Synthetic grocery shop classification' }),
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Transfer · exclude from spending' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Save classification' }));
    expect(await screen.findByText('3.300 kr.')).toBeVisible();
    expect(screen.getByText('Booked: 4.700 kr.')).toBeVisible();
    expect(loadActivity.mock.calls.length).toBeGreaterThanOrEqual(2);
    expect(screen.queryByRole('button', { name: 'Save classification' })).toBeNull();
  } finally {
    save.mockRestore();
  }
});
