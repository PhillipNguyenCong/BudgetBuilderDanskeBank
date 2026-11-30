import { manualPlan } from '../../budget-creation/api';
import { billSuggestions } from '../../../tests/billSuggestionFixtures';
import { createDraft, draftRow, validateDraft } from './draft';
import { createAutoAllocationDraft } from './autoAllocation';
import { createCarChecklist, applyCarChecklist } from './carChecklist';

function draft() {
  const value = createDraft(manualPlan());
  value.name = 'Car budget';
  value.widgets[0]!.rows[0]!.input = '20000';
  return value;
}

it('US-04/05: blank costs create no bills and biennial syn can change the allocation split', () => {
  const value = draft();
  const checklist = createCarChecklist(value);
  expect(checklist).toHaveLength(5);
  expect(applyCarChecklist(value, checklist).widgets[1]!.rows).toHaveLength(0);
  const selected = checklist.map((item) => ({
    ...item,
    row: { ...item.row, input: item.kind === 'INSPECTION' ? '4800' : '' },
  }));
  const withCar = applyCarChecklist(value, selected);
  const data = billSuggestions();
  data.suggestions = [{ ...data.suggestions[0]!, amountOere: 990000 }];
  const result = createAutoAllocationDraft(withCar, data, []);
  expect(result.allocation.split).toBe('85/5/10');
  expect(result.allocation.fixedExpensesOere).toBe(1010000);
  expect(validateDraft(result.draft).plan?.pots[0]!.rows[0]).toEqual(
    expect.objectContaining({
      amountOere: 480000,
      frequency: 'EVERY_TWO_YEARS',
      carExpense: { kind: 'INSPECTION', basis: 'PAYMENT' },
    }),
  );
  expect(value.widgets[1]!.rows).toHaveLength(0);
});

it('US-04: recognized bills and renamed reserves are preserved without duplicates on repeated runs', () => {
  const value = draft();
  value.widgets[1]!.rows = [
    draftRow({ id: 'tax', label: 'Grøn ejerafgift', amountOere: 240000, frequency: 'HALF_YEARLY' }),
    draftRow({
      id: 'syn',
      label: 'Renamed reserve',
      amountOere: 10000,
      carExpense: { kind: 'INSPECTION', basis: 'MONTHLY_RESERVE' },
    }),
  ];
  const checklist = createCarChecklist(value);
  expect(checklist.find((item) => item.kind === 'VEHICLE_TAX')!.existingRows[0]!.frequency).toBe(
    'HALF_YEARLY',
  );
  expect(checklist.find((item) => item.kind === 'INSPECTION')!.existingRows).toHaveLength(1);
  const result = applyCarChecklist(value, checklist);
  expect(result.widgets[1]!.rows[0]).toEqual(
    expect.objectContaining({
      id: 'tax',
      amountOere: 240000,
      frequency: 'HALF_YEARLY',
      input: '2400',
    }),
  );
  expect(result.widgets[1]!.rows[1]).toBe(value.widgets[1]!.rows[1]);
  expect(applyCarChecklist(result, createCarChecklist(result)).widgets[1]!.rows).toHaveLength(2);
});

it('US-04/10: existing missing car amounts can be completed without replacing labels or source evidence', () => {
  const value = draft();
  const row = draftRow({
    id: 'tax',
    label: 'Grøn ejerafgift',
    amountOere: 0,
    frequency: 'HALF_YEARLY',
    source: {
      kind: 'SUGGESTED',
      recordIds: ['tax-record'],
      explanation: 'Amount unavailable.',
      period: null,
    },
    originalSuggestion: { label: 'Grøn ejerafgift', amountOere: null, frequency: 'HALF_YEARLY' },
  });
  value.widgets[1]!.rows = [{ ...row, input: '', originalInput: '' }];
  const items = createCarChecklist(value);
  expect(() => applyCarChecklist(value, items)).toThrow(/Enter the amount/);
  const tax = items.find((item) => item.kind === 'VEHICLE_TAX')!;
  tax.existingRows = tax.existingRows.map((existing) => ({ ...existing, input: '1200' }));
  const result = validateDraft(applyCarChecklist(value, items));
  expect(result.plan?.pots[0]!.rows[0]).toEqual(
    expect.objectContaining({
      amountOere: 120000,
      label: 'Grøn ejerafgift',
      frequency: 'HALF_YEARLY',
      source: row.source,
      originalSuggestion: row.originalSuggestion,
      adjustedByUser: true,
    }),
  );
});

it('combines annual service, biennial syn and half-yearly tyre changes', () => {
  const amounts: Record<string, string> = { MAINTENANCE: '1200', INSPECTION: '1500', TYRES: '200' };
  const value = draft();
  const items = createCarChecklist(value).map((item) => ({
    ...item,
    row: { ...item.row, input: amounts[item.kind] ?? '' },
  }));
  const data = billSuggestions();
  data.suggestions = [];
  const result = createAutoAllocationDraft(applyCarChecklist(value, items), data, []);
  expect(result.allocation.fixedExpensesOere).toBe(19584);
  const bills = validateDraft(result.draft).plan?.pots.find((pot) => pot.type === 'FIXED_EXPENSE');
  expect(bills?.rows.map((row) => row.frequency)).toEqual([
    'EVERY_TWO_YEARS',
    'HALF_YEARLY',
    'YEARLY',
  ]);
});

it('leaves existing fuel rows intact when the checklist is applied', () => {
  const value = draft();
  const fuel = draftRow({ id: 'fuel', label: 'Fuel', amountOere: 30000 });
  value.widgets[1]!.rows = [fuel];
  const checklist = createCarChecklist(value);
  expect(checklist.flatMap((item) => item.existingRows)).toHaveLength(0);
  expect(applyCarChecklist(value, checklist).widgets[1]!.rows).toEqual([fuel]);
});
