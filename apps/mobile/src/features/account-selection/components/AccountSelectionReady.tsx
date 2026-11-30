import { Card } from '../../../foundation/components/Card';
import { AppText } from '../../../foundation/components/AppText';
import { Button } from '../../../foundation/components/Button';
import { type AccountSelectionData } from '../api/accounts';
import { AccountHistory } from './AccountHistory';
import { AccountOption } from './AccountOption';
import { AccountsEmpty } from './AccountsEmpty';

export function AccountSelectionReady({
  data,
  selectedId,
  onSelect,
  onContinue,
  onRetry,
  onBackToBudget,
}: {
  data: AccountSelectionData;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onContinue: (id: string) => void;
  onRetry: () => void;
  onBackToBudget: () => void;
}) {
  const available = data.accounts.items.filter(({ id }) => !data.usedAccountIds.includes(id));
  const used = data.accounts.items.filter(({ id }) => data.usedAccountIds.includes(id));
  const canContinue = available.some(({ id }) => id === selectedId);
  if (!data.accounts.items.length) return <AccountsEmpty onRetry={onRetry} />;

  return (
    <>
      {available.length ? (
        <>
          <AppText>Choose the account you want to budget from.</AppText>
          {available.map((account) => (
            <AccountOption
              key={account.id}
              account={account}
              selected={selectedId === account.id}
              unavailable={false}
              onSelect={() => onSelect(account.id)}
            />
          ))}
          <Button
            label="Continue"
            disabled={!canContinue}
            onPress={() => {
              if (selectedId && canContinue) onContinue(selectedId);
            }}
            accessibilityHint="Open manual budget setup for the selected account."
          />
        </>
      ) : (
        <Card>
          <AppText variant="heading" accessibilityRole="header">
            All your accounts already have a budget
          </AppText>
          <AppText>Each account can have one budget.</AppText>
          <Button label="Back to budget" onPress={onBackToBudget} />
        </Card>
      )}
      {used.length ? (
        <AppText variant="label" accessibilityRole="header">
          Accounts with a budget
        </AppText>
      ) : null}
      {used.map((account) =>
        available.length ? (
          <AccountOption
            key={account.id}
            account={account}
            selected={false}
            unavailable
            onSelect={() => onSelect(account.id)}
          />
        ) : (
          <Card key={account.id}>
            <AppText variant="label">{account.name}</AppText>
            <AppText variant="small">
              {account.maskedIdentifier ?? 'Account number unavailable'}
            </AppText>
          </Card>
        ),
      )}
      <AccountHistory quality={data.accounts.quality} />
    </>
  );
}
