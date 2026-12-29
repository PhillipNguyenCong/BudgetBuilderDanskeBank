import type { Budget, BudgetPlan } from '@budget-builder/contracts';
import { useEffect, useRef, useState } from 'react';
import { ApiError } from '../../../lib/api';
import { listAccounts } from '../../account-selection/api';
import { getBudget, updateBudget } from '../../budget-shared';

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; budget: Budget; accountLabel: string };
type Recovery = 'check' | { latest: Budget };

export function useBudgetEdit(
  budgetId: string,
  onSaved: () => void,
  onBusy: (busy: boolean) => void,
) {
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(false);
  const [message, setMessage] = useState<string>();
  const [recovery, setRecovery] = useState<Recovery>();
  const lifetime = useRef<AbortController | null>(null);
  const lock = useRef(false);

  useEffect(() => {
    if (!budgetId) {
      setState({ status: 'error', message: 'Choose a saved budget to edit.' });
      return;
    }

    const controller = new AbortController();
    lifetime.current = controller;
    setState({ status: 'loading' });
    void Promise.all([getBudget(budgetId, controller.signal), listAccounts(controller.signal)])
      .then(([budget, accounts]) => {
        if (controller.signal.aborted) return;
        const account = accounts.items.find((item) => item.id === budget.accountId);
        if (!account) throw new Error('The linked account is no longer available.');
        const accountLabel = [account.name, account.maskedIdentifier].filter(Boolean).join(' · ');
        setState({ status: 'ready', budget, accountLabel });
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return;
        controller.abort();
        setState({
          status: 'error',
          message: cause instanceof Error ? cause.message : 'Could not load the saved budget.',
        });
      });
    return () => controller.abort();
  }, [budgetId, attempt]);

  async function submit(plan: BudgetPlan) {
    const signal = lifetime.current?.signal;
    if (!signal || signal.aborted || lock.current || recovery || state.status !== 'ready') return;
    lock.current = true;
    setBusy(true);
    onBusy(true);
    setMessage(undefined);
    try {
      await updateBudget(state.budget.id, state.budget.revision, plan, signal);
      if (!signal.aborted) onSaved();
    } catch (cause) {
      if (signal.aborted) return;
      if (
        cause instanceof ApiError &&
        (cause.outcomeUnknown || cause.code === 'REVISION_CONFLICT')
      ) {
        setRecovery('check');
        setMessage(
          cause.outcomeUnknown
            ? 'The save could not be confirmed. Check the latest saved plan before retrying.'
            : cause.message,
        );
      } else {
        setMessage('Could not save your changes. Your edits are still here. Try again.');
      }
    } finally {
      lock.current = false;
      if (!signal.aborted) {
        setBusy(false);
        onBusy(false);
      }
    }
  }

  async function checkSaved() {
    const signal = lifetime.current?.signal;
    if (!signal || signal.aborted || lock.current || state.status !== 'ready') return;
    lock.current = true;
    setChecking(true);
    try {
      const latest = await getBudget(state.budget.id, signal);
      if (signal.aborted) return;
      if (latest.revision !== state.budget.revision) {
        setRecovery({ latest });
        setMessage('A newer saved plan is available. Your draft is still here.');
      } else {
        setRecovery(undefined);
        setMessage('The saved plan has the same revision. You can try saving your edits again.');
      }
    } catch {
      if (!signal.aborted) setMessage('Could not check the saved plan. Your edits are still here.');
    } finally {
      lock.current = false;
      if (!signal.aborted) setChecking(false);
    }
  }

  function reloadLatest() {
    if (recovery && recovery !== 'check' && state.status === 'ready') {
      setState({ ...state, budget: recovery.latest });
      setRecovery(undefined);
      setMessage(undefined);
    }
  }

  return {
    state,
    retry: () => setAttempt((value) => value + 1),
    submit,
    busy,
    checking,
    message,
    recovery,
    checkSaved,
    reloadLatest,
  };
}
