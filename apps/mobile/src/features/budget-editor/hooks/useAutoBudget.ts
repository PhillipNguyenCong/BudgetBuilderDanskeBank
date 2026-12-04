import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import type { BillSuggestions } from '@budget-builder/contracts';
import {
  type AutoBudgetEvidence,
  autoAllocationIncome,
  createAutoAllocationDraft,
  prepareAutoBills,
} from '../editor/autoAllocation';
import type { Draft } from '../editor/draft';
import {
  applyCarChecklist,
  createCarChecklist,
  type CarChecklistItem,
} from '../editor/carChecklist';

export type AutoBudgetOptions = {
  draft: Draft;
  dismissed: string[];
  disabled: boolean;
  load: (signal: AbortSignal) => Promise<BillSuggestions>;
  onApply: (draft: Draft) => void;
  onActiveChange: (active: boolean) => void;
};

export function useAutoBudget({
  draft,
  dismissed,
  disabled,
  load,
  onApply,
  onActiveChange,
}: AutoBudgetOptions) {
  const [status, setStatus] = useState<'closed' | 'confirm' | 'loading' | 'error' | 'car-review'>(
    'closed',
  );
  const [carChoice, setCarChoice] = useState<'yes' | 'no' | null>(null);
  const [checklist, setChecklist] = useState<CarChecklistItem[]>([]);
  const carReview = useRef<{ snapshot: Draft; draft: Draft; data: AutoBudgetEvidence } | null>(
    null,
  );
  const [incomeIssue, setIncomeIssue] = useState<{ draft: Draft; message: string }>();
  const [error, setError] = useState('');
  const [outcome, setOutcome] = useState<ReturnType<typeof createAutoAllocationDraft>>();
  const [evidence, setEvidence] = useState<AutoBudgetEvidence>();
  const [notes, setNotes] = useState<string[]>([]);
  const controller = useRef<AbortController | null>(null);
  const latest = useRef({ draft, disabled });
  latest.current = { draft, disabled };
  useEffect(() => () => controller.current?.abort(), []);

  function close() {
    controller.current?.abort();
    controller.current = null;
    carReview.current = null;
    setStatus('closed');
    onActiveChange(false);
  }
  function open() {
    if (disabled || status !== 'closed') return;
    setError('');
    try {
      autoAllocationIncome(draft);
    } catch (reason) {
      setIncomeIssue({
        draft,
        message: reason instanceof Error ? reason.message : 'Check your monthly income.',
      });
      return;
    }
    setIncomeIssue(undefined);
    setCarChoice(null);
    setChecklist([]);
    setEvidence(undefined);
    setStatus('confirm');
    onActiveChange(true);
  }
  async function confirm() {
    if (disabled || controller.current || carChoice === null) return;
    const current = new AbortController();
    controller.current = current;
    const snapshot = latest.current.draft;
    setStatus('loading');
    setError('');
    try {
      autoAllocationIncome(snapshot);
      const data: AutoBudgetEvidence = await load(current.signal).catch(() => ({
        suggestions: [],
        spendingHistory: null,
        notes: [
          'Account history could not be loaded. This estimate uses the bills already in your draft. Check for missing bills before saving.',
        ],
      }));
      if (current.signal.aborted) return;
      if (latest.current.draft !== snapshot || latest.current.disabled)
        throw new Error(
          'Your inputs changed while finding bills. Confirm auto allocation again to use the latest amounts.',
        );
      setEvidence(data);
      if (carChoice === 'yes') {
        const prepared = prepareAutoBills(snapshot, data, dismissed);
        carReview.current = { snapshot, draft: prepared, data };
        setChecklist(createCarChecklist(prepared, data.suggestions, dismissed));
        setStatus('car-review');
      } else apply(snapshot, data, snapshot);
    } catch (reason) {
      if (!current.signal.aborted) {
        setError(reason instanceof Error ? reason.message : 'Auto allocation failed. Try again.');
        setStatus('error');
      }
    } finally {
      if (controller.current === current) controller.current = null;
    }
  }
  function apply(value: Draft, data: AutoBudgetEvidence, snapshot: Draft) {
    if (latest.current.draft !== snapshot || latest.current.disabled)
      throw new Error(
        'Your inputs changed. Cancel and start auto allocation again to use the latest amounts.',
      );
    const result = createAutoAllocationDraft(value, data, dismissed);
    onApply(result.draft);
    setOutcome(result);
    const possible = data.suggestions.filter((bill) => bill.confidence === 'POSSIBLE').length;
    setNotes([
      ...data.notes,
      ...(data.spendingHistory !== undefined && possible
        ? [`${possible} possible bills are available to review under Add bills.`]
        : []),
    ]);
    AccessibilityInfo.announceForAccessibility('Your monthly budget is ready to review.');
    close();
  }
  function finishCarReview() {
    if (disabled || !carReview.current) return;
    setError('');
    try {
      const review = carReview.current;
      apply(applyCarChecklist(review.draft, checklist), review.data, review.snapshot);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Review the car costs and try again.');
    }
  }
  return {
    status,
    error,
    evidence,
    incomeIssue: incomeIssue?.draft === draft ? incomeIssue.message : undefined,
    outcome,
    notes,
    open,
    close,
    confirm,
    carChoice,
    setCarChoice,
    checklist,
    setChecklist,
    finishCarReview,
  };
}
