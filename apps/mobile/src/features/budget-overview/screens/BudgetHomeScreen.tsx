import { CategoryNotifications } from '../containers/CategoryNotifications';
import { Button } from '../../../foundation/components/Button';
import { isHistorical, monthLabel } from '../components/budgetMonth';
import { BudgetMonthSchema } from '@budget-builder/contracts';
import { useEffect } from 'react';
import { AppState, Pressable, View } from 'react-native';
import { colors, spacing } from '../../../foundation/theme/theme';
import { Screen } from '../../../foundation/components/Screen';
import { deleteBudget, listBudgets } from '../../budget-shared';
import { BudgetsError } from '../components/BudgetsError';
import { BudgetsLoading } from '../components/BudgetsLoading';
import { SavedBudgetsReady } from '../components/SavedBudgetsReady';
import { useSavedBudgets } from '../hooks/useSavedBudgets';
import { BudgetIntroScreen } from './BudgetIntroScreen';
import { useSpendingSummary } from '../hooks/useSpendingSummary';
import { getSpendingSummary } from '../api';
import { AppText } from '../../../foundation/components/AppText';

export function BudgetHomeScreen({
  onCreate,
  onEdit,
  onPreview,
  selectedId,
  month,
  onOpenBudgetLog,
  onReturnCurrentMonth,
  onOpenUndated,
  onSelect,
  active = true,
  load = listBudgets,
  removeBudget = deleteBudget,
  loadSpending = getSpendingSummary,
  onOpenPot,
  onOpenActivity,
}: {
  onCreate: () => void;
  onEdit?: (budgetId: string) => void;
  onPreview: () => void;
  selectedId?: string;
  month?: string | undefined;
  onOpenBudgetLog?: (budgetId: string) => void;
  onReturnCurrentMonth?: () => void;
  onOpenUndated?: (budgetId: string) => void;
  onSelect: (id: string) => void;
  active?: boolean;
  load?: typeof listBudgets;
  removeBudget?: typeof deleteBudget;
  loadSpending?: typeof getSpendingSummary;
  onOpenPot?: (budgetId: string, potId: string) => void;
  onOpenActivity?: (budgetId: string) => void;
}) {
  const { state, retry, remove } = useSavedBudgets(active, load, selectedId);
  const selected =
    state.status === 'ready'
      ? (state.budgets.find((budget) => budget.id === selectedId) ??
        (!selectedId ? state.budgets[0] : undefined))
      : undefined;
  const spending = useSpendingSummary(
    selected?.id,
    selected?.revision,
    active,
    loadSpending,
    month,
  );
  const refreshSpending = spending.retry;
  const hasSelection = !!selected;
  useEffect(() => {
    if (!active || !hasSelection) return;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') refreshSpending();
    });
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') refreshSpending();
    }, 30_000);
    return () => {
      subscription.remove();
      clearInterval(timer);
    };
  }, [active, hasSelection, refreshSpending]);
  const showCurrentMonthShortcut =
    selected &&
    onReturnCurrentMonth &&
    (spending.state.status === 'ready'
      ? isHistorical(spending.state.data)
      : !!month && spending.state.status === 'error');
  if (state.status === 'ready' && !state.budgets.length && !state.refreshing && !selectedId)
    return <BudgetIntroScreen onCreate={onCreate} onPreview={onPreview} />;
  return (
    <Screen
      contentStyle={selected ? { paddingTop: spacing.small, gap: spacing.medium } : undefined}
    >
      {selected ? (
        <CategoryNotifications
          key={selected.id}
          summary={spending.state.status === 'ready' ? spending.state.data : undefined}
          refresh={spending.retry}
          refreshing={
            spending.state.status === 'loading' ||
            (spending.state.status === 'ready' && spending.state.refreshing)
          }
          refreshFailed={
            spending.state.status === 'error' ||
            (spending.state.status === 'ready' && !!spending.state.error)
          }
        />
      ) : null}
      {selected?.plan.autoBudgetBasis === 'PROVISIONAL' ? (
        <AppText variant="small">
          Provisional budget · Limited spending history. Review your amounts as more transactions
          become available.
        </AppText>
      ) : null}
      {selected && onOpenBudgetLog ? (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: spacing.small,
          }}
        >
          <AppText variant="label">
            {BudgetMonthSchema.safeParse(
              month ?? (spending.state.status === 'ready' ? spending.state.data.month : undefined),
            ).success
              ? monthLabel(
                  month ?? (spending.state.status === 'ready' ? spending.state.data.month : ''),
                )
              : 'Monthly overview'}
          </AppText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Budget log"
            onPress={() => onOpenBudgetLog(selected.id)}
            style={{ minHeight: 44, minWidth: 44, justifyContent: 'center' }}
          >
            <AppText variant="label" style={{ color: colors.blue }}>
              Budget log
            </AppText>
          </Pressable>
        </View>
      ) : null}
      {showCurrentMonthShortcut && onReturnCurrentMonth ? (
        <Button label="Current month" variant="secondary" onPress={onReturnCurrentMonth} />
      ) : null}
      {selected &&
      ((state.status === 'ready' && state.refreshError) ||
        (spending.state.status === 'ready' && !!spending.state.error)) ? (
        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: spacing.small,
          }}
        >
          <AppText variant="small" accessibilityRole="alert" style={{ flex: 1 }}>
            Couldn’t refresh. Showing last available data.
          </AppText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Retry budget refresh"
            style={{ minHeight: 44, minWidth: 44, justifyContent: 'center' }}
            onPress={() => {
              retry();
              spending.retry();
            }}
          >
            <AppText variant="label" style={{ color: colors.blue }}>
              Retry
            </AppText>
          </Pressable>
        </View>
      ) : null}
      {state.status === 'loading' || (state.status === 'ready' && state.refreshing && !selected) ? (
        <BudgetsLoading />
      ) : state.status === 'error' ||
        (state.status === 'ready' && state.refreshError && !selected) ? (
        <BudgetsError onRetry={retry} onPreview={onPreview} />
      ) : (
        <SavedBudgetsReady
          active={active}
          budgets={state.budgets}
          selected={selected}
          onSelect={onSelect}
          onCreate={onCreate}
          onDelete={async (id) => {
            await removeBudget(id);
            remove(id);
            onSelect('');
          }}
          onEdit={onEdit}
          onRetry={retry}
          showRefresh={!selected}
          spending={spending.state}
          onRetrySpending={spending.retry}
          onOpenPot={onOpenPot}
          onOpenActivity={onOpenActivity}
          onOpenUndated={onOpenUndated}
        />
      )}
    </Screen>
  );
}
