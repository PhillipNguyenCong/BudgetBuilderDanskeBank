import { AgentProposal } from './AgentProposal';
import type { SalarySuggestion, BudgetPlan } from '@budget-builder/contracts';
import { billIdentityKeys } from '@budget-builder/budget-core/bill-matching';
import { useRef, useState, type ReactNode } from 'react';
import { addTransportation, removeTransportation } from '../editor/transportation';
import { Alert, ActivityIndicator, Keyboard, StyleSheet, View } from 'react-native';
import { AppText } from '../../../foundation/components/AppText';
import { TextField } from '../../../foundation/components/TextField';
import { spacing } from '../../../foundation/theme/theme';
import { useBudgetEditor } from '../hooks/useBudgetEditor';
import { BudgetPlanSummary } from './BudgetPlanSummary';
import { BudgetSubmission } from './BudgetSubmission';
import { BudgetWidgetList } from './BudgetWidgetList';
import { BudgetWidgetOverlay } from './BudgetWidgetOverlay';
import { SavingsReview } from './SavingsReview';
import { useBillSuggestions, type BillSuggestionLoader } from '../hooks/useBillSuggestions';
import { remainingBillSuggestions } from '../editor/suggestedBills';
import { BillSuggestionPanel } from './BillSuggestionPanel';
import { formatDkk } from '../../budget-shared';
import { BudgetReview } from './BudgetReview';
import { Button } from '../../../foundation/components/Button';
import { validateDraft, type DraftWidget } from '../editor/draft';
import { AutoBudgetAction } from './AutoBudgetAction';

/** Mount with a new key when intentionally switching plans; rerenders never reset a draft. */
export function BudgetEditor({
  initialPlan,
  proposalAccountId,
  salarySuggestion,
  onDirty,
  startBlank = false,
  editingSaved = false,
  onSubmit,
  submitLabel,
  busy = false,
  submitDisabled = false,
  feedback,
  loadBillSuggestions,
  creationStep,
  onNext,
}: {
  creationStep?: 'allocate' | 'review';
  onNext?: () => void;
  initialPlan: BudgetPlan;
  proposalAccountId?: string | undefined;
  salarySuggestion?: SalarySuggestion | undefined;
  onDirty?: () => void;
  startBlank?: boolean;
  editingSaved?: boolean;
  onSubmit?: (plan: BudgetPlan) => void;
  submitLabel?: string | undefined;
  busy?: boolean;
  submitDisabled?: boolean;
  feedback?: ReactNode;
  loadBillSuggestions?: BillSuggestionLoader | undefined;
}) {
  const [autoActive, setAutoActive] = useState(false);
  const autoActiveRef = useRef(false);
  const {
    draft,
    allocationEdited,
    overlay,
    reviewSavings,
    reviewed,
    result,
    progress,
    update,
    applyAllocation,
    changeWidget,
    addRow,
    addSuggestedBills,
    commitAmount,
    applySavings,
    setOverlayId,
    setReviewSavings,
    setReviewed,
  } = useBudgetEditor({ initialPlan, startBlank, busy, onDirty, salarySuggestion });
  // Validate allocation independently so an unfinished review rule cannot trap Back navigation.
  const allocationResult = creationStep
    ? validateDraft({
        ...draft,
        widgets: draft.widgets.map((widget) =>
          widget.type === 'SPENDING'
            ? { ...widget, rollover: { enabled: false, destination: null, targetPotId: null } }
            : widget,
        ),
      })
    : result;
  const inReview = creationStep === 'review';
  const balanced =
    !!allocationResult.plan &&
    !allocationResult.error &&
    allocationResult.totals?.unallocatedOere === 0;
  const transport = draft.widgets.find((w) => w.purpose === 'TRANSPORTATION');
  const activeOverlay = useRef<string | undefined>(undefined);
  const touchedBills = useRef(new Set<string>());
  const discovery = useBillSuggestions(loadBillSuggestions, (data, targetId, auto) => {
    if (
      auto &&
      activeOverlay.current === targetId &&
      !touchedBills.current.has(targetId) &&
      !busy &&
      !autoActiveRef.current
    ) {
      addSuggestedBills(
        targetId,
        remainingBillSuggestions(
          draft,
          data.suggestions.filter((s) => s.confidence === 'RECURRING'),
          discovery.dismissed,
        ),
        true,
      );
    }
  });
  function change(widget: DraftWidget) {
    if (autoActiveRef.current) return;
    const previous = draft.widgets.find((item) => item.id === widget.id);
    if (widget.type === 'FIXED_EXPENSE' && previous && previous.rows !== widget.rows) {
      touchedBills.current.add(widget.id);
      const removed = previous.rows
        .filter((row) => !widget.rows.some((item) => item.id === row.id))
        .flatMap((row) => (row.match ? billIdentityKeys(row.match) : []));
      if (removed.length) discovery.dismiss(removed);
    }
    changeWidget(widget);
  }
  const remaining = remainingBillSuggestions(
    draft,
    discovery.state.data?.suggestions ?? [],
    discovery.dismissed,
  );
  return (
    <View style={styles.content}>
      {busy ? (
        <>
          <ActivityIndicator accessibilityLabel="Saving budget" />
          <AppText accessibilityLiveRegion="polite">Saving budget…</AppText>
        </>
      ) : null}
      {!inReview ? (
        <View
          pointerEvents={busy || autoActive ? 'none' : 'auto'}
          accessibilityElementsHidden={busy || !!overlay || autoActive}
          importantForAccessibility={busy || overlay || autoActive ? 'no-hide-descendants' : 'auto'}
        >
          <TextField
            keyboardDone
            label="Budget name"
            value={draft.name}
            maxLength={100}
            placeholder="e.g. Everyday budget"
            onChangeText={(name) => {
              if (!autoActiveRef.current) update({ ...draft, name });
            }}
          />
        </View>
      ) : null}
      {creationStep === 'allocate' &&
      proposalAccountId &&
      !allocationEdited &&
      !discovery.dismissed.length ? (
        <AgentProposal
          key={proposalAccountId}
          accountId={proposalAccountId}
          draft={draft}
          disabled={busy || !!overlay || autoActive || discovery.state.status === 'loading'}
          apply={applyAllocation}
        />
      ) : null}
      {creationStep === 'allocate' ? (
        <AutoBudgetAction
          draft={draft}
          dismissed={discovery.dismissed}
          disabled={busy || !!overlay}
          load={discovery.loadForAllocation}
          onApply={applyAllocation}
          onActiveChange={(active) => {
            autoActiveRef.current = active;
            setAutoActive(active);
          }}
        />
      ) : null}
      <View
        style={styles.content}
        pointerEvents={busy || autoActive ? 'none' : 'auto'}
        accessibilityElementsHidden={busy || !!overlay || autoActive}
        importantForAccessibility={busy || overlay || autoActive ? 'no-hide-descendants' : 'auto'}
      >
        {!inReview ? (
          <>
            <BudgetWidgetList
              widgets={draft.widgets}
              progress={progress}
              onOpen={(id) => {
                Keyboard.dismiss();
                setOverlayId(id);
                activeOverlay.current = id;
                if (draft.widgets.find((widget) => widget.id === id)?.type === 'FIXED_EXPENSE')
                  discovery.open(id);
              }}
              onChange={change}
              onAmountBlur={commitAmount}
              onAddRow={editingSaved ? addRow : undefined}
            />
            {creationStep === 'allocate' || editingSaved ? (
              <Button
                variant="secondary"
                disabled={busy || autoActive || !!overlay}
                label={transport ? 'Remove Transportation' : 'Add Transportation'}
                onPress={() => {
                  if (!transport) return applyAllocation(addTransportation(draft));
                  Alert.alert(
                    'Remove Transportation?',
                    'This removes the pot and its rollover settings from the draft. Redistribute the amount before saving. Trips may need review.',
                    [
                      { text: 'Cancel', style: 'cancel' },
                      {
                        text: 'Remove',
                        style: 'destructive',
                        onPress: () => applyAllocation(removeTransportation(draft)),
                      },
                    ],
                  );
                }}
              />
            ) : null}
          </>
        ) : null}
        {inReview && allocationResult.plan && allocationResult.totals ? (
          <BudgetReview plan={allocationResult.plan} totals={allocationResult.totals} />
        ) : null}
        {!creationStep || inReview ? (
          <BudgetPlanSummary
            result={result}
            widgets={draft.widgets}
            onChange={change}
            reviewOnly={inReview}
            onUpdateSavings={() => {
              Keyboard.dismiss();
              setReviewSavings(true);
            }}
          />
        ) : null}
        {creationStep === 'allocate' ? (
          <>
            {allocationResult.error ? (
              <AppText accessibilityRole="alert">{allocationResult.error}</AppText>
            ) : null}
            {allocationResult.totals && allocationResult.totals.unallocatedOere > 0 ? (
              <AppText accessibilityLiveRegion="polite">
                Allocate the remaining {formatDkk(allocationResult.totals.unallocatedOere)} to
                continue.
              </AppText>
            ) : null}
            <Button
              label="Next"
              disabled={!balanced || busy || autoActive}
              onPress={() => {
                Keyboard.dismiss();
                draft.widgets.forEach((widget) =>
                  widget.rows.forEach((row) => commitAmount(row.id)),
                );
                onNext?.();
              }}
            />
          </>
        ) : (
          <BudgetSubmission
            onSubmit={onSubmit}
            submitLabel={submitLabel}
            result={result}
            busy={busy}
            submitDisabled={submitDisabled || (inReview && !balanced)}
            reviewed={reviewed}
            onReview={() => setReviewed(true)}
          />
        )}
      </View>
      {overlay ? (
        <BudgetWidgetOverlay
          widget={overlay}
          savings={draft.widgets.filter((item) => item.type === 'SAVINGS')}
          progress={progress}
          onChange={change}
          onAddRow={() => {
            touchedBills.current.add(overlay.id);
            addRow(overlay.id);
          }}
          onClose={() => {
            touchedBills.current.add(overlay.id);
            activeOverlay.current = undefined;
            setOverlayId(undefined);
          }}
          suggestionPanel={
            loadBillSuggestions && overlay.type === 'FIXED_EXPENSE' ? (
              <BillSuggestionPanel
                state={discovery.state}
                remaining={remaining}
                disabled={busy || overlay.rows.length >= 1000}
                onAdd={() => addSuggestedBills(overlay.id, remaining)}
                onRefresh={() => discovery.refresh(overlay.id)}
              />
            ) : undefined
          }
          onAmountBlur={commitAmount}
        />
      ) : null}
      {!creationStep || inReview ? feedback : null}
      {reviewSavings && result.plan ? (
        <SavingsReview
          plan={result.plan}
          onCancel={() => setReviewSavings(false)}
          onApply={applySavings}
        />
      ) : null}
    </View>
  );
}
const styles = StyleSheet.create({
  content: { gap: spacing.medium },
});
