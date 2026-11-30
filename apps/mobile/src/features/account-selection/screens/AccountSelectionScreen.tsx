import { BackHeader } from '../../../foundation/components/BackHeader';
import { Screen } from '../../../foundation/components/Screen';
import { loadAccountSelection } from '../api/accounts';
import { AccountSelectionReady } from '../components/AccountSelectionReady';
import { AccountsError } from '../components/AccountsError';
import { AccountsLoading } from '../components/AccountsLoading';
import { useAccountSelection } from '../hooks/useAccountSelection';
export function AccountSelectionScreen({
  onBack,
  onContinue,
  load = loadAccountSelection,
}: {
  onBack: () => void;
  onContinue: (accountId: string) => void;
  load?: typeof loadAccountSelection;
}) {
  const { state, selectedId, setSelectedId, retry } = useAccountSelection(load);
  return (
    <Screen>
      <BackHeader title="Select an account" onBack={onBack} />
      {state.status === 'loading' ? (
        <AccountsLoading />
      ) : state.status === 'error' ? (
        <AccountsError message={state.message} onRetry={retry} />
      ) : (
        <AccountSelectionReady
          data={state.data}
          selectedId={selectedId}
          onSelect={setSelectedId}
          onContinue={onContinue}
          onRetry={retry}
          onBackToBudget={onBack}
        />
      )}
    </Screen>
  );
}
