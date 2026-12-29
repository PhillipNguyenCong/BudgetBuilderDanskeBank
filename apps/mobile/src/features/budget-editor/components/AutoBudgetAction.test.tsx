import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { BillSuggestions } from '@budget-builder/contracts';
import { manualPlan } from '../../budget-creation/api';
import { billSuggestions } from '../../../tests/billSuggestionFixtures';
import { BudgetEditor } from './BudgetEditor';

const press = async (name: string) => {
  if (name === 'Fill in my budget') {
    const noCar = screen.queryByRole('radio', { name: 'No, I do not have a car' });
    if (noCar) await fireEvent.press(noCar);
  }
  await fireEvent.press(screen.getByRole('button', { name }));
};
const edit = (name: string, amount: string) =>
  fireEvent.changeText(screen.getByLabelText(`${name} row 1 amount in DKK`), amount);
async function mount(load = jest.fn(async (_signal: AbortSignal) => billSuggestions())) {
  const submit = jest.fn();
  const view = await render(
    <BudgetEditor
      initialPlan={manualPlan()}
      startBlank
      creationStep="allocate"
      loadBillSuggestions={load}
      onSubmit={submit}
    />,
  );
  await fireEvent.changeText(screen.getByLabelText('Budget name'), 'My auto budget');
  await edit('Income', '20000');
  return { view, load, submit };
}

it('US-04: requires confirmation before discovery, and Cancel preserves all inputs', async () => {
  const { load, submit } = await mount();
  for (const name of ['Income', 'Groceries', 'Fun budget', 'Savings'])
    expect(screen.getByLabelText(`${name} row 1 amount in DKK`)).toBeVisible();
  await edit('Savings', '500');
  await press('Create Auto Budget');
  expect(screen.getByRole('header', { name: 'Do you have a car?' })).toBeVisible();
  expect(load).not.toHaveBeenCalled();
  expect(screen.queryByText(/50\/30\/20/)).toBeNull();
  await press('How we calculate it');
  expect(screen.getByText(/One complete month gives an initial estimate/)).toBeVisible();
  await press('Cancel');
  expect(screen.getByLabelText('Savings row 1 amount in DKK')).toHaveDisplayValue('500');
  expect(screen.getByLabelText('Groceries row 1 amount in DKK')).toHaveDisplayValue('');
  expect(submit).not.toHaveBeenCalled();
});

it('US-03/04: Confirm fills the entire draft, updates guidance and still requires explicit saving', async () => {
  const data = billSuggestions();
  data.suggestions = [{ ...data.suggestions[0]!, confidence: 'POSSIBLE' }];
  const { view, load, submit } = await mount(jest.fn(async (_signal: AbortSignal) => data));
  await press('Create Auto Budget');
  await press('Fill in my budget');
  expect(await screen.findByText('Your monthly budget is ready to review')).toBeVisible();
  for (const line of [
    'Bills 8.000 kr.',
    'Groceries 2.000 kr.',
    'Fun 6.000 kr.',
    'Savings 4.000 kr.',
  ])
    expect(screen.getByLabelText(line)).toBeVisible();
  await press('How we calculated this');
  expect(screen.getByText(/50\/30\/20/)).toBeVisible();
  expect(screen.queryByTestId('auto-budget-confirmation')).toBeNull();
  expect(screen.getByLabelText('Groceries row 1 amount in DKK')).toHaveDisplayValue('2.000');
  expect(screen.getByLabelText('Fun budget row 1 amount in DKK')).toHaveDisplayValue('6.000');
  expect(screen.getByLabelText('Savings row 1 amount in DKK')).toHaveDisplayValue('4.000');
  expect(
    screen.getByText('1 possible bill included. Review them in Fixed expenses before saving.'),
  ).toBeVisible();
  expect(screen.getByText('0 kr.')).toBeVisible();
  expect(screen.getByRole('button', { name: 'Next' })).toBeEnabled();
  expect(submit).not.toHaveBeenCalled();
  await press('Create Auto Budget');
  await press('Fill in my budget');
  expect(load).toHaveBeenCalledTimes(1);
  await press('Next');
  await view.rerender(
    <BudgetEditor
      initialPlan={manualPlan()}
      startBlank
      creationStep="review"
      loadBillSuggestions={load}
      onSubmit={submit}
    />,
  );
  expect(screen.getAllByRole('radio', { name: /Keep unallocated/ })).toHaveLength(2);
  expect(
    screen.getByText('Review possible bills in Monthly breakdown before saving.'),
  ).toBeVisible();
  expect(screen.queryByText('Possible bill · recurrence unconfirmed')).toBeNull();
  await press('Monthly breakdown');
  expect(screen.getByText('Possible bill · recurrence unconfirmed')).toBeVisible();
  await press('Create budget');
  expect(submit).toHaveBeenCalledTimes(1);
  expect(submit.mock.calls[0]![0].pots.map((p: { name: string }) => p.name)).toEqual([
    'Fixed expenses',
    'Groceries',
    'Fun budget',
    'Savings',
  ]);
});

it.each([
  [1200000, '5.000'],
  [1300000, '4.000'],
  [1400000, '3.000'],
  [1700000, '0'],
])('US-04: bills %i use the automatic 85/5/10 fallback', async (amountOere, groceries) => {
  const data = billSuggestions();
  data.suggestions = [{ ...data.suggestions[0]!, amountOere }];
  await mount(jest.fn(async (_signal: AbortSignal) => data));
  await press('Create Auto Budget');
  await press('Fill in my budget');
  expect(await screen.findByText('Your monthly budget is ready to review')).toBeVisible();
  expect(screen.getByLabelText('Groceries row 1 amount in DKK')).toHaveDisplayValue(groceries);
  expect(screen.getByLabelText('Fun budget row 1 amount in DKK')).toHaveDisplayValue('1.000');
  expect(screen.getByLabelText('Savings row 1 amount in DKK')).toHaveDisplayValue('2.000');
  if (groceries === '0') expect(screen.getByText(/Groceries is zero/)).toBeVisible();
  await edit('Savings', '123');
  expect(screen.queryByText('Your monthly budget is ready to review')).toBeNull();
  expect(screen.queryByText(/Groceries is zero/)).toBeNull();
  expect(screen.getByLabelText('Savings row 1 amount in DKK')).toHaveDisplayValue('123');
  expect(screen.getByLabelText('Fun budget row 1 amount in DKK')).toHaveDisplayValue('1.000');
});

it('US-10: bills above 85% still yield a bills-first draft', async () => {
  const data = billSuggestions();
  data.suggestions[0]!.amountOere = 1800000;
  await mount(jest.fn(async (_signal: AbortSignal) => data));
  await press('Create Auto Budget');
  await press('Fill in my budget');
  expect(screen.getByLabelText('Groceries row 1 amount in DKK')).toHaveDisplayValue('1.901');
});

it('US-10: failed discovery can retry without saving or dropping manual input', async () => {
  const load = jest.fn(async (_signal: AbortSignal) => billSuggestions());
  load.mockRejectedValueOnce(new Error('offline'));
  await mount(load);
  await press('Create Auto Budget');
  await press('Fill in my budget');
  await press('How we calculated this');
  expect(screen.getByText(/Account history could not be loaded/)).toBeVisible();
  await press('Create Auto Budget');
  await press('Fill in my budget');
  expect(await screen.findByText('Your monthly budget is ready to review')).toBeVisible();
  expect(load).toHaveBeenCalledTimes(2);
});

it('US-04: cancelling discovery still allows the first Add bills tap to discover bills', async () => {
  const load = jest.fn((_signal: AbortSignal) => new Promise<BillSuggestions>(() => {}));
  await mount(load);
  await press('Create Auto Budget');
  await press('Fill in my budget');
  await press('Cancel allocation');
  load.mockImplementation(async () => billSuggestions());
  await press('Add bills to Fixed expenses');
  expect(await screen.findByLabelText('Fixed expenses row 1 label')).toHaveDisplayValue('Rent');
  expect(load).toHaveBeenCalledTimes(2);
});

it('US-04/05: auto allocation requires a customer choice when frequency is unknown', async () => {
  const data = billSuggestions();
  data.suggestions = [{ ...data.suggestions[0]!, frequency: null }];
  await mount(jest.fn(async (_signal: AbortSignal) => data));
  await press('Create Auto Budget');
  await press('Fill in my budget');
  expect(await screen.findByText(/excluded from the estimate/)).toBeVisible();
});

it('US-10: missing bill amounts are excluded from the estimate and can be completed', async () => {
  const data = billSuggestions();
  data.suggestions = [
    { ...data.suggestions[0]!, confidence: 'POSSIBLE', amountOere: null, frequency: null },
  ];
  const { load } = await mount(jest.fn(async (_signal: AbortSignal) => data));
  await press('Create Auto Budget');
  await press('Fill in my budget');
  expect(await screen.findByText(/excluded from the estimate/)).toBeVisible();
  expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
  await press('Add bills to Fixed expenses');
  expect(screen.getByText('Possible bill · review before saving')).toBeVisible();
  await edit('Fixed expenses', '8000');
  await press('Fixed expenses row 1 frequency: Choose frequency');
  await fireEvent.press(screen.getByRole('radio', { name: 'Fixed expenses row 1: Monthly' }));
  await press('Back');
  await press('Create Auto Budget');
  await press('Fill in my budget');
  expect(await screen.findByText('Your monthly budget is ready to review')).toBeVisible();
  expect(screen.getByLabelText('Groceries row 1 amount in DKK')).toHaveDisplayValue('2.000');
  expect(load).toHaveBeenCalledTimes(1);
});

it('US-04: pending allocation blocks duplicate runs; cancellation ignores late results and permits retry', async () => {
  let finish!: (data: BillSuggestions) => void;
  const load = jest.fn(
    (_signal: AbortSignal) =>
      new Promise<BillSuggestions>((resolve) => {
        finish = resolve;
      }),
  );
  await mount(load);
  await press('Create Auto Budget');
  await press('Fill in my budget');
  expect(await screen.findByText('Finding bills…')).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Fill in my budget' })).toBeNull();
  await press('Cancel allocation');
  expect(load.mock.calls[0]![0].aborted).toBe(true);
  await act(() => finish(billSuggestions()));
  expect(screen.queryByText('Your monthly budget is ready to review')).toBeNull();
  expect(screen.getByLabelText('Groceries row 1 amount in DKK')).toHaveDisplayValue('');
  load.mockImplementation(async () => billSuggestions());
  await press('Create Auto Budget');
  await press('Fill in my budget');
  expect(await screen.findByText('Your monthly budget is ready to review')).toBeVisible();
  expect(load).toHaveBeenCalledTimes(2);
});

it('US-04: leaving the draft aborts auto allocation even when the loader resolves later', async () => {
  let finish!: (data: BillSuggestions) => void;
  const load = jest.fn(
    (_signal: AbortSignal) =>
      new Promise<BillSuggestions>((resolve) => {
        finish = resolve;
      }),
  );
  const { view, submit } = await mount(load);
  await press('Create Auto Budget');
  await press('Fill in my budget');
  await view.unmount();
  expect(load.mock.calls[0]![0].aborted).toBe(true);
  await act(() => finish(billSuggestions()));
  expect(submit).not.toHaveBeenCalled();
});

it('directs missing income back to the editor before asking about a car', async () => {
  const { load } = await mount();
  await edit('Income', '');
  await press('Create Auto Budget');
  expect(screen.getByText(/in the Income field below/)).toBeVisible();
  expect(screen.queryByText('Do you have a car?')).toBeNull();
  expect(load).not.toHaveBeenCalled();
  await edit('Income', '20000');
  await press('Create Auto Budget');
  expect(screen.getByText('Do you have a car?')).toBeVisible();
});

it('US-04: partial-only evidence is visible alongside the provisional estimate', async () => {
  const data = billSuggestions();
  data.spendingHistory = null;
  data.observedMonths = [
    {
      from: '2026-09-01',
      to: '2026-09-12',
      complete: false,
      groceriesOere: 12500,
      funOere: 0,
      fixedExpensesOere: 0,
      review: [
        { id: 'unknown', label: 'Unknown merchant', amountOere: null, reason: 'Unknown amount.' },
      ],
    },
  ];
  const { submit } = await mount(jest.fn(async (_signal: AbortSignal) => data));
  await edit('Groceries', '750');
  await press('Create Auto Budget');
  await press('Fill in my budget');
  await press('How we calculated this');
  expect(await screen.findByText(/Partial month · observed only/)).toBeVisible();
  expect(screen.getByText(/Groceries 125 kr/)).toBeVisible();
  expect(screen.queryByText('Review transactions (1)')).toBeNull();
  await press('Missing amounts (1)');
  expect(screen.getByText(/Unknown merchant · Amount unknown/)).toBeVisible();
  expect(screen.getByLabelText('Groceries row 1 amount in DKK')).toHaveDisplayValue('1901');
  expect(submit).not.toHaveBeenCalled();
});

it('US-04: one complete month produces an editable estimate with observed evidence', async () => {
  const data = billSuggestions();
  data.spendingHistory = {
    from: '2026-08-01',
    to: '2026-08-31',
    completeMonths: 1,
    groceriesOere: 240000,
    funOere: 80000,
    excludedOere: 0,
    reviewCount: 0,
  };
  data.observedMonths = [
    {
      from: '2026-08-01',
      to: '2026-08-31',
      complete: true,
      groceriesOere: 240000,
      funOere: 80000,
      fixedExpensesOere: 809900,
      review: [],
    },
  ];
  const { submit } = await mount(jest.fn(async (_signal: AbortSignal) => data));
  await press('Create Auto Budget');
  await press('Fill in my budget');
  await press('How we calculated this');
  expect(screen.getByText(/Initial estimate from one complete month/)).toBeVisible();
  expect(screen.getByText(/Fixed expenses paid 8.099 kr/)).toBeVisible();
  expect(screen.getByLabelText('Groceries row 1 amount in DKK')).toHaveDisplayValue('2.400');
  expect(submit).not.toHaveBeenCalled();
});
