import { Fragment } from 'react';
import { allocationProgress } from '../editor/allocationProgress';
import { type DraftWidget } from '../editor/draft';
import { WidgetAllocationStatus } from './WidgetAllocationStatus';
import { BudgetWidget } from './BudgetWidget';

export function BudgetWidgetList({
  widgets,
  progress,
  onOpen,
  onChange,
  onAmountBlur,
  onAddRow,
}: {
  widgets: DraftWidget[];
  progress: ReturnType<typeof allocationProgress>;
  onOpen: (id: string) => void;
  onChange: (widget: DraftWidget) => void;
  onAmountBlur: (rowId: string) => void;
  onAddRow?: ((widgetId: string) => void) | undefined;
}) {
  return (
    <>
      {widgets.map((widget) => (
        <Fragment key={widget.id}>
          <BudgetWidget
            widget={widget}
            onOpen={() => onOpen(widget.id)}
            onChange={onChange}
            onAmountBlur={onAmountBlur}
            onAddRow={onAddRow ? () => onAddRow(widget.id) : undefined}
          />
          {widget.type === 'INCOME' ? <WidgetAllocationStatus progress={progress} /> : null}
        </Fragment>
      ))}
    </>
  );
}
