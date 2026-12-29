import { Alert } from 'react-native';
import { AppText } from '../../../foundation/components/AppText';
import { BackHeader } from '../../../foundation/components/BackHeader';
import { Button } from '../../../foundation/components/Button';
import { Screen } from '../../../foundation/components/Screen';
import { spacing } from '../../../foundation/theme/theme';
import { BudgetEditor } from '../../budget-editor';
import { useBudgetEdit } from '../hooks/useBudgetEdit';

export function EditBudgetScreen({
  budgetId,
  onBack,
  onDirty,
  onReset,
  onBusy,
  onSaved,
}: {
  budgetId: string;
  onBack: () => void;
  onDirty: () => void;
  onReset: () => void;
  onBusy: (busy: boolean) => void;
  onSaved: () => void;
}) {
  const flow = useBudgetEdit(budgetId, onSaved, onBusy);
  function confirmReload() {
    Alert.alert('Reload saved plan?', 'Reloading will discard your unsaved edits.', [
      { text: 'Keep editing', style: 'cancel' },
      {
        text: 'Reload plan',
        onPress: () => {
          flow.reloadLatest();
          onReset();
        },
      },
    ]);
  }
  return (
    <Screen contentStyle={{ paddingTop: spacing.small, gap: spacing.medium }}>
      <BackHeader title="Edit budget" onBack={onBack} disabled={flow.busy} />
      {flow.state.status === 'loading' ? (
        <AppText accessibilityLiveRegion="polite">Loading saved budget…</AppText>
      ) : flow.state.status === 'error' ? (
        <>
          <AppText accessibilityRole="alert">{flow.state.message}</AppText>
          {budgetId ? <Button label="Try again" onPress={flow.retry} /> : null}
        </>
      ) : (
        <>
          <AppText variant="label">Linked account</AppText>
          <AppText>{flow.state.accountLabel}</AppText>
          <BudgetEditor
            key={flow.state.budget.revision}
            initialPlan={flow.state.budget.plan}
            editingSaved
            onDirty={onDirty}
            onSubmit={(plan) => void flow.submit(plan)}
            submitLabel="Save changes"
            busy={flow.busy}
            submitDisabled={!!flow.recovery}
            feedback={
              <>
                {flow.message ? (
                  <AppText accessibilityLiveRegion="polite">{flow.message}</AppText>
                ) : null}
                {flow.recovery === 'check' ? (
                  <Button
                    label={flow.checking ? 'Checking saved plan…' : 'Check saved plan'}
                    variant="secondary"
                    disabled={flow.checking}
                    onPress={() => void flow.checkSaved()}
                  />
                ) : flow.recovery ? (
                  <Button label="Reload saved plan" variant="secondary" onPress={confirmReload} />
                ) : null}
              </>
            }
          />
        </>
      )}
    </Screen>
  );
}
