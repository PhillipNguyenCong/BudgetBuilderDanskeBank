import { inferCarExpenseKind } from '@budget-builder/budget-core/allocations';
import { insertSuggestedBills, remainingBillSuggestions } from './suggestedBills';
import type { BillSuggestion, BillFrequency, CarExpenseKind } from '@budget-builder/contracts';
import { draftRow, parseAmount, type Draft, type DraftRow } from './draft';

const categories: {
  kind: CarExpenseKind;
  label: string;
  frequency?: BillFrequency;
}[] = [
  { kind: 'INSURANCE', label: 'Car insurance / bilforsikring', frequency: 'MONTHLY' },
  {
    kind: 'VEHICLE_TAX',
    label: 'Vehicle tax / ejerafgift',
  },
  {
    kind: 'INSPECTION',
    label: 'Inspection / syn',
    frequency: 'EVERY_TWO_YEARS',
  },
  {
    kind: 'TYRES',
    label: 'Tyre changes / dækskift',
    frequency: 'HALF_YEARLY',
  },
  {
    kind: 'MAINTENANCE',
    label: 'Service / workshop check',
    frequency: 'YEARLY',
  },
];
export type CarChecklistItem = Pick<(typeof categories)[number], 'kind' | 'label'> & {
  existingRows: DraftRow[];
  row: DraftRow;
};

export function createCarChecklist(
  draft: Draft,
  possible: BillSuggestion[] = [],
  dismissed: string[] = [],
): CarChecklistItem[] {
  const rows = draft.widgets
    .filter((widget) => widget.type === 'FIXED_EXPENSE')
    .flatMap((widget) => widget.rows);
  const used = new Set(
    draft.widgets.flatMap((widget) => [widget.id, ...widget.rows.map((row) => row.id)]),
  );
  const available = remainingBillSuggestions(
    draft,
    possible.filter((bill) => bill.confidence === 'POSSIBLE'),
    dismissed,
  );
  const target = draft.widgets.find((widget) => widget.type === 'FIXED_EXPENSE');
  const stagedRows = target
    ? insertSuggestedBills(draft, target.id, available, false)
        .widgets.find((widget) => widget.id === target.id)!
        .rows.filter((row) => !rows.includes(row))
    : [];
  for (const row of stagedRows) used.add(row.id);
  return categories.map((category) => {
    const base = `car-${category.kind.toLowerCase()}`;
    let id = base;
    let suffix = 1;
    while (used.has(id)) id = `${base}-${suffix++}`;
    used.add(id);
    const existingRows = rows.filter((row) => inferCarExpenseKind(row) === category.kind);
    const matches = stagedRows.filter((row) => inferCarExpenseKind(row) === category.kind);
    const candidate = matches[0];
    if (!existingRows.length && matches.length === 1 && candidate) {
      return {
        kind: category.kind,
        label: category.label,
        existingRows,
        row: {
          ...candidate,
          carExpense: { kind: category.kind, basis: 'PAYMENT' as const },
          ...(candidate.frequency || !category.frequency ? {} : { frequency: category.frequency }),
        },
      };
    }
    return {
      kind: category.kind,
      label: category.label,
      existingRows,
      row: {
        ...draftRow({
          id,
          label: category.label,
          amountOere: 0,
          ...(category.frequency ? { frequency: category.frequency } : {}),
          carExpense: {
            kind: category.kind,
            basis: 'PAYMENT',
          },
          source: {
            kind: 'USER',
            recordIds: [],
            period: null,
            explanation: `User-entered ${category.label} payment amount and frequency.`,
          },
        }),
        input: '',
        originalInput: '',
      },
    };
  });
}

export function hasIncompleteCarCost(item: CarChecklistItem): boolean {
  if (item.existingRows.length)
    return item.existingRows.some((row) => parseAmount(row).amount === undefined);
  return (
    item.row.input.trim() !== '' &&
    (parseAmount(item.row).amount === undefined || !item.row.frequency)
  );
}

export function applyCarChecklist(draft: Draft, items: CarChecklistItem[]): Draft {
  const fixed = draft.widgets.find((widget) => widget.type === 'FIXED_EXPENSE');
  if (!fixed) throw new Error('A Fixed expenses widget is needed for car costs.');
  const edited = new Map(items.flatMap((item) => item.existingRows).map((row) => [row.id, row]));
  for (const row of edited.values()) {
    if (parseAmount(row).amount === undefined)
      throw new Error(
        `Enter the amount for ${row.label}. Existing bills remain included until removed in Fixed expenses.`,
      );
  }
  const additions = items
    .filter((item) => !item.existingRows.length && item.row.input.trim() !== '')
    .map((item) => {
      if (hasIncompleteCarCost(item))
        throw new Error(`Check the amount and payment frequency for ${item.label}.`);
      return item.row;
    });
  if (fixed.rows.length + additions.length > 1000)
    throw new Error('There are too many bills. Review your bill list before adding car costs.');
  return {
    ...draft,
    widgets: draft.widgets.map((widget) =>
      widget.type === 'FIXED_EXPENSE'
        ? {
            ...widget,
            rows: [
              ...widget.rows.map((row) => {
                const current = edited.get(row.id) ?? row;
                const kind = inferCarExpenseKind(current);
                return !kind || kind === 'FUEL' || current.carExpense
                  ? current
                  : { ...current, carExpense: { kind, basis: 'PAYMENT' as const } };
              }),
              ...(widget.id === fixed.id ? additions : []),
            ],
          }
        : widget,
    ),
  };
}
