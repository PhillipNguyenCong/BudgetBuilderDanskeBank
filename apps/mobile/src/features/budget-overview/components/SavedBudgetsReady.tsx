import type { Budget } from '@budget-builder/contracts';
import { useRef, type ComponentRef } from 'react';
import { AccessibilityInfo, View } from 'react-native';
import { AppText } from '../../../foundation/components/AppText';
import { Button } from '../../../foundation/components/Button';
import { BudgetSwitcher } from './BudgetSwitcher';
import { DeleteBudgetAction } from './DeleteBudgetAction';
import { SavedBudgetOverview } from './SavedBudgetOverview';
import type { SpendingState } from '../hooks/useSpendingSummary';

export function SavedBudgetsReady({
  budgets,
  active,
  selected,
  onSelect,
  onCreate,
  onDelete,
  onEdit,
  onRetry,
  showRefresh,
  spending,
  onRetrySpending,
  onOpenPot,
  onOpenActivity,
  onOpenUndated,
}: {
  budgets: Budget[];
  active: boolean;
  selected?: Budget;
  onSelect: (id: string) => void;
  onCreate: () => void;
  onDelete: (id: string) => Promise<void>;
  onEdit?: ((id: string) => void) | undefined;
  onRetry: () => void;
  showRefresh: boolean;
  spending: SpendingState;
  onRetrySpending: () => void;
  onOpenPot?: ((budgetId: string, potId: string) => void) | undefined;
  onOpenUndated?: ((budgetId: string) => void) | undefined;
  onOpenActivity?: ((budgetId: string) => void) | undefined;
}) {
  const heading = useRef<ComponentRef<typeof View>>(null);
  function selectBudget(id: string) {
    onSelect(id);
    requestAnimationFrame(() => {
      if (heading.current) AccessibilityInfo.sendAccessibilityEvent(heading.current, 'focus');
    });
  }
  return (
    <>
      {budgets.length > 1 || (!selected && budgets.length > 0) ? (
        <BudgetSwitcher budgets={budgets} selectedId={selected?.id} onSelect={selectBudget} />
      ) : null}
      {selected ? (
        <SavedBudgetOverview
          key={`overview-${selected.id}`}
          active={active}
          budget={selected}
          headingFocusTarget={heading}
          spending={spending}
          onRetrySpending={onRetrySpending}
          onPlanSaved={onRetry}
          onOpenPot={onOpenPot}
          onOpenActivity={onOpenActivity}
          onOpenUndated={onOpenUndated}
        />
      ) : (
        <AppText accessibilityRole="alert">
          {budgets.length
            ? 'The selected budget is unavailable. Choose one of your saved budgets above.'
            : 'No saved budget matches this selection. Refresh budgets or create a budget.'}
        </AppText>
      )}
      <Button label="New budget" variant="secondary" onPress={onCreate} />
      {showRefresh ? (
        <Button label="Refresh budgets" variant="secondary" onPress={onRetry} />
      ) : null}
      {selected && onEdit ? (
        <Button label="Edit budget" onPress={() => onEdit(selected.id)} />
      ) : null}
      {selected ? (
        <DeleteBudgetAction
          key={`delete-${selected.id}`}
          name={selected.plan.name}
          onDelete={() => onDelete(selected.id)}
        />
      ) : null}
    </>
  );
}
