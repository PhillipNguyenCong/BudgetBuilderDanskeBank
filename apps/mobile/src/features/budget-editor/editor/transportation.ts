import { newRow, nextId, type Draft, type DraftWidget } from './draft';

export function addTransportation(draft: Draft): Draft {
  if (draft.widgets.some((widget) => widget.purpose === 'TRANSPORTATION')) return draft;
  const savings = draft.widgets.filter((widget) => widget.type === 'SAVINGS');
  const id = nextId(draft);
  const pot: DraftWidget = {
    id,
    name: 'Transportation',
    type: 'SPENDING',
    purpose: 'TRANSPORTATION',
    color: 'MINT',
    rollover:
      savings.length === 1
        ? { enabled: true, destination: 'TO_SAVINGS', targetPotId: savings[0]!.id }
        : { enabled: false, destination: null, targetPotId: null },
    rows: [],
  };
  const widgets = [...draft.widgets];
  const fun = widgets.findIndex((widget) => widget.purpose === 'FUN');
  widgets.splice(fun < 0 ? widgets.length : fun, 0, pot);
  pot.rows = [{ ...newRow(nextId({ ...draft, widgets })), label: 'Monthly transportation' }];
  return { ...draft, widgets };
}
