import { Disclosure } from '../../../foundation/components/Disclosure';
import { MonthlySpendingEvidence } from './MonthlySpendingEvidence';
import { useEffect, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import type { BudgetSuggestion } from '@budget-builder/contracts';
import { AppText } from '../../../foundation/components/AppText';
import { Button } from '../../../foundation/components/Button';
import { colors, spacing } from '../../../foundation/theme/theme';
import { formatDkk, suggestBudget } from '../../budget-shared';
import { createAutoAllocationDraft } from '../editor/autoAllocation';
import type { Draft } from '../editor/draft';

export function AgentProposal({
  accountId,
  draft,
  disabled,
  apply,
  load = suggestBudget,
}: {
  accountId: string;
  draft: Draft;
  disabled: boolean;
  apply: (draft: Draft) => void;
  load?: typeof suggestBudget;
}) {
  const [proposal, setProposal] = useState<BudgetSuggestion>();
  const [status, setStatus] = useState('Analyzing account history…');
  const [attempt, retry] = useState(0);
  const [failed, setFailed] = useState(false);
  const [dismissed, dismiss] = useState(false);
  useEffect(() => {
    if (dismissed) return;
    const controller = new AbortController();
    setFailed(false);
    setStatus('Analyzing account history…');
    setProposal(undefined);
    void load(accountId, controller.signal, (step) => {
      if (!controller.signal.aborted) setStatus(step + '…');
    })
      .then((data) => {
        if (!controller.signal.aborted) setProposal(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [accountId, attempt, load, dismissed]);
  if (dismissed) return null;
  const allocation = proposal?.allocation;
  const history = proposal?.evidence.spendingHistory;
  function preview() {
    if (!proposal || !allocation || !history || history.requiresReview) return;
    try {
      const next = createAutoAllocationDraft(draft, proposal.evidence, []);
      const a = next.allocation;
      if (
        next.shortfallOere ||
        next.incompleteBills ||
        a.incomeOere !== allocation.incomeOere ||
        a.fixedExpensesOere !== allocation.fixedExpensesOere ||
        a.groceriesOere !== allocation.groceriesOere ||
        a.transportationOere !== allocation.transportationOere ||
        a.funOere !== allocation.funOere ||
        a.savingsOere !== allocation.savingsOere
      )
        return;
      return next.draft;
    } catch {
      return;
    }
  }
  const next = preview();
  return (
    <View style={styles.card}>
      <AppText variant="label">
        {allocation ? 'Your suggested budget' : 'Budget suggestions'}
      </AppText>
      {!proposal ? (
        failed ? (
          <>
            <AppText>Suggestions are unavailable. You can still enter your own amounts.</AppText>
            <Button
              label="Try suggestions again"
              variant="secondary"
              disabled={disabled}
              onPress={() => retry((n) => n + 1)}
            />
          </>
        ) : (
          <AppText accessibilityLiveRegion="polite">{status}</AppText>
        )
      ) : (
        <>
          <AppText variant="small">
            {proposal.source === 'LOCAL_AGENT'
              ? 'Local AI assisted with merchant categories.'
              : proposal.source === 'UNAVAILABLE'
                ? 'Local AI unavailable. Using recognized purchases only.'
                : 'Based on recognized purchases.'}
          </AppText>
          {history ? (
            <AppText variant="small">
              {history.from} – {history.to} · {history.completeMonths} complete{' '}
              {history.completeMonths === 1 ? 'month' : 'months'} · {history.reviewCount} for review
            </AppText>
          ) : null}
          {history?.excludedOere ? (
            <AppText variant="small">
              {formatDkk(history.excludedOere)} in purchases excluded from the estimate. Check these
              before using the suggested savings amount.
            </AppText>
          ) : null}
          <AppText variant="small">{proposal.explanation}</AppText>
          <Disclosure label="Review spending history">
            <MonthlySpendingEvidence
              months={proposal.evidence.observedMonths}
              undated={proposal.evidence.undatedReview}
            />
            {proposal.evidence.notes.map((note, index) => (
              <AppText key={index} variant="small">
                {note}
              </AppText>
            ))}
          </Disclosure>
          {allocation ? (
            <>
              {(
                [
                  ['Income', allocation.incomeOere],
                  ['Fixed expenses', allocation.fixedExpensesOere],
                  ['Groceries', allocation.groceriesOere],
                  ...(allocation.transportationOere !== undefined
                    ? [['Transportation', allocation.transportationOere] as const]
                    : []),
                  ['Fun', allocation.funOere],
                  ['Savings', allocation.savingsOere],
                ] as const
              ).map(([label, amount]) => (
                <View key={label} style={styles.row}>
                  <AppText>{label}</AppText>
                  <AppText variant="label">{formatDkk(amount)}</AppText>
                </View>
              ))}
              {next ? (
                <Button
                  label="Use suggested amounts"
                  disabled={disabled}
                  onPress={() => apply(next)}
                />
              ) : (
                <AppText variant="small">
                  Check the suggested salary and bills. Your current inputs are unchanged.
                </AppText>
              )}
            </>
          ) : null}
        </>
      )}
      <Button
        label="Continue manually"
        variant="secondary"
        disabled={disabled}
        onPress={() => dismiss(true)}
      />
    </View>
  );
}
const styles = StyleSheet.create({
  card: {
    padding: spacing.large,
    gap: spacing.medium,
    borderRadius: 18,
    backgroundColor: colors.tint,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: spacing.small,
  },
});
