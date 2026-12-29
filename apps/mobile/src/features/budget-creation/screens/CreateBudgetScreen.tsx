import { draftGuidance } from '@budget-builder/budget-core/allocations';
import { BudgetPreferenceDialog } from '../components/BudgetPreferenceDialog';

import type { DraftEstimates, BudgetPreference } from '@budget-builder/contracts';
import { useSalarySuggestion } from '../hooks/useSalarySuggestion';
import { AppText } from '../../../foundation/components/AppText';
import type { Budget, BudgetPlan } from '@budget-builder/contracts';
import { useEffect, useMemo, useState, useRef, type ComponentRef } from 'react';
import { AccessibilityInfo, BackHandler, Keyboard, StyleSheet, View } from 'react-native';
import { Button } from '../../../foundation/components/Button';
import { Screen } from '../../../foundation/components/Screen';
import { spacing } from '../../../foundation/theme/theme';
import { BudgetEditor } from '../../budget-editor';
import { BudgetInfoOverlay } from '../components/BudgetInfoOverlay';
import { BudgetSetupError } from '../components/BudgetSetupError';
import { BudgetSetupLoading } from '../components/BudgetSetupLoading';
import { CreationHeader } from '../components/CreationHeader';
import { SaveRecoveryFeedback } from '../components/SaveRecoveryFeedback';
import { manualPlan, withDefaultSavingsRollover } from '../editor/manualPlan';
import {
  creationServices,
  useBudgetCreation,
  type CreationServices,
} from '../hooks/useBudgetCreation';

export function CreateBudgetScreen({
  accountId,
  step: controlledStep,
  onStepChange,
  onBack,
  onCreated,
  onOpenExisting,
  onDirty,
  onBusy,
  services = creationServices,
}: {
  step?: 'allocate' | 'review';
  onStepChange?: (step: 'allocate' | 'review') => void;
  accountId: string;
  onBack: () => void;
  onCreated: (budget: Budget) => void;
  onOpenExisting: (budget: Budget) => void;
  onDirty: () => void;
  onBusy: (busy: boolean) => void;
  services?: CreationServices;
}) {
  const [localStep, setLocalStep] = useState<'allocate' | 'review'>('allocate');
  const step = controlledStep ?? localStep;
  const setStep = onStepChange ?? setLocalStep;
  const infoTrigger = useRef<ComponentRef<typeof View>>(null);
  function closeInfo() {
    setInfoOpen(false);
    requestAnimationFrame(() => {
      if (infoTrigger.current)
        AccessibilityInfo.sendAccessibilityEvent(infoTrigger.current, 'focus');
    });
  }
  const [infoOpen, setInfoOpen] = useState(false);
  const [estimates, setEstimates] = useState<DraftEstimates>({});
  const [choosing, setChoosing] = useState(false);
  const [initialPlan] = useState(manualPlan);
  const [generated, setGenerated] = useState<{
    preference: BudgetPreference;
    plan: BudgetPlan;
    revision: number;
  }>();
  const editedName = useRef<string>(undefined);
  function fillDraft(plan: BudgetPlan, preference: BudgetPreference) {
    setGenerated((previous) => ({
      preference,
      plan: withDefaultSavingsRollover({ ...plan, name: editedName.current ?? plan.name }),
      revision: (previous?.revision ?? 0) + 1,
    }));
    onDirty();
  }
  const salary = useSalarySuggestion(accountId, services.salary);
  const flow = useBudgetCreation(accountId, onCreated, onBusy, services);
  const loadSuggestions = useMemo(
    () =>
      services.suggest ? (signal: AbortSignal) => services.suggest!(accountId, signal) : undefined,
    [services.suggest, accountId],
  );
  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      if (step !== 'review') return false;
      if (!flow.busy) setStep('allocate');
      return true;
    });
    return () => back.remove();
  }, [step, flow.busy, setStep]);
  const feedback = (
    <SaveRecoveryFeedback
      error={flow.error}
      needsCheck={flow.needsCheck}
      checking={flow.checking}
      checkMessage={flow.checkMessage}
      existing={flow.existing}
      onCheck={() => void flow.checkSaved()}
      onOpenExisting={onOpenExisting}
    />
  );
  return (
    <>
      <Screen contentStyle={styles.screen} scrollResetKey={step}>
        <View
          style={styles.content}
          accessibilityElementsHidden={infoOpen}
          importantForAccessibility={infoOpen ? 'no-hide-descendants' : 'auto'}
        >
          <CreationHeader
            accountLabel={
              flow.state.status === 'ready'
                ? `${flow.state.data.account.name} · ${flow.state.data.account.maskedIdentifier ?? 'Identifier unavailable'}`
                : undefined
            }
            title={step === 'review' ? 'Review budget' : 'Create budget'}
            onBack={() => {
              if (step === 'review') setStep('allocate');
              else onBack();
            }}
            infoRef={infoTrigger}
            busy={flow.busy}
            onInfo={() => {
              Keyboard.dismiss();
              setInfoOpen(true);
            }}
          />
          {flow.state.status === 'loading' ? (
            <BudgetSetupLoading />
          ) : flow.state.status === 'error' ? (
            <BudgetSetupError message={flow.state.message} onRetry={flow.retry} />
          ) : (
            <>
              {step === 'allocate' && services.generateDraft ? (
                <Button
                  label={flow.autoBusy ? 'Filling budget…' : 'Auto Budget'}
                  disabled={flow.busy || flow.needsCheck || flow.checking}
                  onPress={() => {
                    Keyboard.dismiss();
                    setChoosing(true);
                  }}
                />
              ) : null}
              {choosing && (
                <BudgetPreferenceDialog
                  initialEstimates={estimates}
                  initial={generated?.preference ?? 'Balanced'}
                  close={() => setChoosing(false)}
                  confirm={(preference, estimates) => {
                    setEstimates(estimates);
                    setChoosing(false);
                    void flow.generateDraft(preference, estimates, (plan) =>
                      fillDraft(plan, preference),
                    );
                  }}
                />
              )}
              {step === 'allocate' && generated ? (
                <AppText variant="small" accessibilityLiveRegion="polite">
                  {generated.preference} budget.{' '}
                  {generated.plan.autoBudgetBasis === 'PROVISIONAL'
                    ? 'Provisional amounts filled. Edit them before continuing if needed.'
                    : 'Based on your spending history. You can edit all amounts.'}{' '}
                  {draftGuidance(generated.plan)} Check the income estimate before saving. It uses
                  the lowest of up to three recent pay months and any detected recurring SU.
                </AppText>
              ) : null}
              {step === 'allocate' ? feedback : null}
              <BudgetEditor
                showDraftAutoBudget={!services.generateDraft}
                creationStep={step}
                onNext={() => setStep('review')}
                key={generated?.revision ?? 0}
                initialPlan={generated?.plan ?? initialPlan}
                startBlank={!generated}
                onNameChange={(name) => {
                  editedName.current = name;
                }}
                salarySuggestion={salary?.data}
                loadBillSuggestions={loadSuggestions}
                onDirty={onDirty}
                onSubmit={(plan) => void flow.submit(plan)}
                busy={flow.busy}
                submitDisabled={flow.needsCheck || flow.checking}
              />
              {step === 'review' ? feedback : null}
            </>
          )}
        </View>
      </Screen>
      {infoOpen ? (
        <BudgetInfoOverlay
          salary={salary?.data}
          salaryMessage={salary?.message}
          quality={flow.state.status === 'ready' ? flow.state.data.quality : undefined}
          onClose={closeInfo}
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  screen: { paddingTop: 8 },
  content: { gap: spacing.medium },
});
