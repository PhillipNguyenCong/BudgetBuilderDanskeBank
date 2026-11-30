import { fireEvent, render, screen } from '@testing-library/react-native';
import type { BillSuggestions } from '@budget-builder/contracts';
import { manualPlan } from '../../budget-creation/api';
import { billSuggestions } from '../../../tests/billSuggestionFixtures';
import { BudgetEditor } from './BudgetEditor';

const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));
const yes = () => fireEvent.press(screen.getByRole('radio', { name: 'Yes, I have a car' }));
async function mount(data: BillSuggestions = billSuggestions()) {
  const load = jest.fn(async (_signal: AbortSignal) => data);
  const save = jest.fn();
  const view = await render(
    <BudgetEditor
      initialPlan={manualPlan()}
      startBlank
      creationStep="allocate"
      loadBillSuggestions={load}
      onSubmit={save}
    />,
  );
  await fireEvent.changeText(screen.getByLabelText('Budget name'), 'Car plan');
  await fireEvent.changeText(screen.getByLabelText('Income row 1 amount in DKK'), '20000');
  return { load, save, view };
}

it('US-04: requires an explicit car answer before discovery and cancellation changes nothing', async () => {
  const { load } = await mount();
  await press('Create Auto Budget');
  expect(screen.getByText('Do you have a car?')).toBeVisible();
  expect(screen.getByRole('button', { name: 'Continue' })).toBeDisabled();
  expect(screen.getByRole('radio', { name: 'Yes, I have a car' })).not.toBeChecked();
  expect(screen.getByRole('radio', { name: 'No, I do not have a car' })).not.toBeChecked();
  await yes();
  expect(screen.getByRole('button', { name: 'Review car costs' })).toBeEnabled();
  expect(load).not.toHaveBeenCalled();
  await press('Cancel');
  expect(screen.getByLabelText('Groceries row 1 amount in DKK')).toHaveDisplayValue('');
});

it('US-04/05: keeps detected half-yearly tax, edits syn frequency and uses the fallback before saving', async () => {
  const data = billSuggestions();
  data.suggestions = [
    data.suggestions[0]!,
    {
      ...data.suggestions[1]!,
      label: 'Grøn ejerafgift',
      amountOere: 120000,
      frequency: 'HALF_YEARLY',
      match: { merchantKeys: ['payee:vehicle tax authority'] },
    },
  ];
  const { view, load, save } = await mount(data);
  await press('Create Auto Budget');
  await yes();
  await press('Review car costs');
  expect(await screen.findByRole('header', { name: 'Your car expenses' })).toBeVisible();
  expect(screen.getByRole('button', { name: 'Edit Grøn ejerafgift' })).toBeVisible();
  expect(screen.getByText(/200 kr.\/month/)).toBeVisible();
  await press('Edit Grøn ejerafgift');
  expect(
    screen.getByRole('button', {
      name: 'Vehicle tax / ejerafgift included bill 1 frequency: Every 6 months',
    }),
  ).toBeVisible();
  expect(save).not.toHaveBeenCalled();
  await fireEvent.changeText(screen.getByLabelText('Inspection / syn amount in DKK'), '6000');
  expect(screen.getByText('250 kr./month')).toBeVisible();
  await press('Inspection / syn frequency: Every 2 years');
  await fireEvent.press(screen.getByRole('radio', { name: 'Inspection / syn: Quarterly' }));
  expect(screen.getByText('2.000 kr./month')).toBeVisible();
  await press('Fill in my budget');
  expect(await screen.findByText('Your monthly budget is ready to review')).toBeVisible();
  expect(screen.getByLabelText('Groceries row 1 amount in DKK')).toHaveDisplayValue('6.800');
  expect(screen.getByLabelText('Fun budget row 1 amount in DKK')).toHaveDisplayValue('1.000');
  expect(save).not.toHaveBeenCalled();
  await press('Next');
  await view.rerender(
    <BudgetEditor
      initialPlan={manualPlan()}
      startBlank
      creationStep="review"
      loadBillSuggestions={load}
      onSubmit={save}
    />,
  );

  await press('Create budget');
  const rows = save.mock.calls[0]![0].pots.find(
    (pot: { type: string }) => pot.type === 'FIXED_EXPENSE',
  ).rows;
  expect(rows).toHaveLength(3);
  expect(rows.find((row: { label: string }) => row.label === 'Grøn ejerafgift').frequency).toBe(
    'HALF_YEARLY',
  );
  expect(
    rows.find((row: { carExpense?: { kind: string } }) => row.carExpense?.kind === 'INSPECTION'),
  ).toEqual(
    expect.objectContaining({
      amountOere: 600000,
      frequency: 'QUARTERLY',
      carExpense: { kind: 'INSPECTION', basis: 'PAYMENT' },
    }),
  );
});

it('US-10: blank costs can be left blank, entered tax needs a frequency and cancel retains the draft', async () => {
  await mount();
  await press('Create Auto Budget');
  await yes();
  await press('Review car costs');
  await screen.findByRole('header', { name: 'Your car expenses' });
  expect(screen.getByRole('button', { name: 'Fill in my budget' })).toBeEnabled();
  expect(screen.queryByLabelText('Service / workshop check amount in DKK')).toBeNull();
  await press('Other car costs');
  expect(screen.getByLabelText('Service / workshop check amount in DKK')).toHaveDisplayValue('');
  const tax = screen.getByLabelText('Vehicle tax / ejerafgift amount in DKK');
  expect(tax).toHaveDisplayValue('');
  await fireEvent.changeText(tax, '1200');
  expect(screen.getByRole('button', { name: 'Fill in my budget' })).toBeDisabled();
  expect(screen.getByText('Frequency required')).toBeVisible();
  await press('Vehicle tax / ejerafgift frequency: Choose frequency');
  await fireEvent.press(screen.getByRole('radio', { name: 'Vehicle tax / ejerafgift: Yearly' }));
  expect(screen.getByRole('button', { name: 'Fill in my budget' })).toBeEnabled();
  expect(screen.getByText('100 kr./month')).toBeVisible();
  await press('Cancel');
  expect(screen.getByLabelText('Groceries row 1 amount in DKK')).toHaveDisplayValue('');
  expect(screen.getByRole('button', { name: 'Add bills to Fixed expenses' })).toBeVisible();
});

it('US-04: repeated runs include the syn payment once', async () => {
  await mount();
  await press('Create Auto Budget');
  await yes();
  await press('Review car costs');
  await screen.findByRole('header', { name: 'Your car expenses' });
  await fireEvent.changeText(screen.getByLabelText('Inspection / syn amount in DKK'), '2400');
  await press('Fill in my budget');
  await press('Create Auto Budget');
  await yes();
  await press('Review car costs');
  await screen.findByRole('header', { name: 'Your car expenses' });
  expect(screen.getByRole('button', { name: 'Edit Inspection / syn' })).toBeVisible();
  expect(screen.queryByLabelText('Inspection / syn amount in DKK')).toBeNull();
  await press('Fill in my budget');
  expect(screen.getByLabelText('Groceries row 1 amount in DKK')).toHaveDisplayValue('1.801');
});

it('US-04/05: tyres reserve exact oere and fuel stays out of bill suggestions', async () => {
  const data = billSuggestions();
  data.suggestions = [
    {
      ...data.suggestions[0]!,
      label: 'Benzin',
      amountOere: 45000,
      frequency: 'MONTHLY',
    },
  ];
  await mount(data);
  await press('Add bills to Fixed expenses');
  await screen.findByRole('button', { name: 'Suggestion details' });
  await press('Suggestion details');
  expect(screen.getByText('No new bills to add.')).toBeVisible();
  expect(screen.queryByText(/Benzin ·/)).toBeNull();
  expect(screen.queryByDisplayValue('Benzin')).toBeNull();
  await press('Close');
  await press('Create Auto Budget');
  await yes();
  await press('Review car costs');
  await screen.findByRole('header', { name: 'Your car expenses' });
  await fireEvent.changeText(
    screen.getByLabelText('Car insurance / bilforsikring amount in DKK'),
    '560',
  );
  await fireEvent.changeText(screen.getByLabelText('Tyre changes / dækskift amount in DKK'), '200');
  expect(screen.getByText('33,34 kr./month')).toBeVisible();
  await press('Fill in my budget');
  expect(screen.getByLabelText('Bills 593,34 kr.')).toBeVisible();
});

it('keeps a possible bill editable when its missing amount needs correction', async () => {
  const data = billSuggestions();
  data.suggestions = [
    {
      ...data.suggestions[0]!,
      label: 'Car insurance',
      confidence: 'POSSIBLE',
      amountOere: null,
      frequency: 'YEARLY',
    },
  ];
  await mount(data);
  await press('Create Auto Budget');
  await yes();
  await press('Review car costs');
  expect(await screen.findByText('Possible bill · recurrence unconfirmed')).toBeVisible();
  const field = screen.getByLabelText(
    'Car insurance / bilforsikring included bill 1 amount in DKK',
  );
  await fireEvent.changeText(field, '240000');
  await press('Fill in my budget');
  expect(screen.getByText(/Your monthly bills exceed 85%/)).toBeVisible();
  expect(field).toHaveDisplayValue('240000');
  await fireEvent.changeText(field, '1200');
  await press('Fill in my budget');
  expect(screen.getByLabelText('Bills 100 kr.')).toBeVisible();
  expect(screen.getByText(/1 possible bill included/)).toBeVisible();
});
