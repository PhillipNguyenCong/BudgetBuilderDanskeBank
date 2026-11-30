import { useRef, useState, type ComponentRef } from 'react';
import { AccessibilityInfo, View } from 'react-native';
import type { Budget, BudgetPlan } from '@budget-builder/contracts';
import { BudgetEditor } from '../../budget-editor';
import { formatDkk, getBudget, updateBudget } from '../../budget-shared';
import { AppText } from '../../../foundation/components/AppText';
import { Button } from '../../../foundation/components/Button';
import { ApiError } from '../../../lib/api';
import { SavedBudgetModal } from '../components/SavedBudgetModal';

export function SuggestedPotEdit({
  budget,
  potId,
  excessOere,
  onSaved,
}: {
  budget: Budget;
  potId: string;
  excessOere: number;
  onSaved: () => void;
}) {
  const [draft, setDraft] = useState<{ budget: Budget; plan: BudgetPlan; increase: number }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [blocked, setBlocked] = useState(false);
  const trigger = useRef<ComponentRef<typeof View>>(null);
  const running = useRef(false);
  const restoreFocus = () => {
    if (trigger.current) AccessibilityInfo.sendAccessibilityEvent(trigger.current, 'focus');
  };
  const increase = Math.min(excessOere, budget.totals.unallocatedOere);
  async function open() {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError('');
    try {
      const latest = await getBudget(budget.id);
      if (latest.revision !== budget.revision) {
        onSaved();
        throw new Error(
          'The saved plan changed. Refresh spending and review the latest suggestion.',
        );
      }
      const plan = {
        ...latest.plan,
        pots: latest.plan.pots.map((pot) =>
          pot.type === 'SPENDING' ? { ...pot, rows: pot.rows.map((row) => ({ ...row })) } : pot,
        ),
      };
      const pot = plan.pots.find((item) => item.id === potId);
      if (
        pot?.type !== 'SPENDING' ||
        pot.rows.length !== 1 ||
        increase <= 0 ||
        increase > latest.totals.unallocatedOere
      )
        throw new Error('This adjustment is no longer available. Refresh your budget.');
      pot.rows[0]!.amountOere += increase;
      setBlocked(false);
      setDraft({ budget: latest, plan, increase });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not load the latest plan.');
    } finally {
      running.current = false;
      setBusy(false);
    }
  }
  async function save(plan: BudgetPlan) {
    if (!draft || running.current || blocked) return;
    running.current = true;
    setBusy(true);
    setError('');
    try {
      await updateBudget(draft.budget.id, draft.budget.revision, plan);
      setDraft(undefined);
      onSaved();
      requestAnimationFrame(restoreFocus);
    } catch (reason) {
      const reload = reason instanceof ApiError && (reason.outcomeUnknown || reason.status === 409);
      setBlocked(reload);
      setError(
        reload
          ? 'Refresh saved budgets before trying again. The latest saved plan may have changed.'
          : reason instanceof Error
            ? reason.message
            : 'Could not save the adjustment.',
      );
    } finally {
      running.current = false;
      setBusy(false);
    }
  }
  return (
    <View ref={trigger}>
      <Button
        label={`Review a ${formatDkk(increase)} allowance increase`}
        variant="secondary"
        disabled={busy}
        onPress={() => void open()}
      />
      {error && !draft ? <AppText accessibilityRole="alert">{error}</AppText> : null}
      {draft ? (
        <SavedBudgetModal
          title="Review allowance adjustment"
          busy={busy}
          onClose={() => {
            setDraft(undefined);
            setError('');
            if (blocked) onSaved();
          }}
          onRestoreFocus={restoreFocus}
        >
          <AppText>
            This proposal uses {formatDkk(draft.increase)} of your unallocated income.
          </AppText>
          <BudgetEditor
            initialPlan={draft.plan}
            busy={busy}
            submitDisabled={blocked}
            submitLabel="Save changes"
            onSubmit={(plan) => void save(plan)}
            feedback={error ? <AppText accessibilityRole="alert">{error}</AppText> : undefined}
          />
        </SavedBudgetModal>
      ) : null}
    </View>
  );
}
