import { estimatedSavingsRollover } from '@budget-builder/budget-core/allocations';
import type { SpendingSummary } from '@budget-builder/contracts';
import { AppText } from '../../../foundation/components/AppText';
import { formatDkk } from '../../budget-shared';

export function SavingsRollover({
  summary,
  currentMonth,
  showSources = false,
}: {
  summary: SpendingSummary;
  currentMonth: string;
  showSources?: boolean;
}) {
  const { entries, incomplete } = estimatedSavingsRollover(summary, currentMonth);
  const total = entries.reduce((sum, entry) => sum + BigInt(entry.amountOere), 0n);
  return (
    <>
      {total > 0n ? (
        <AppText variant="small">Estimated rollover to savings · {formatDkk(total)}</AppText>
      ) : null}
      {showSources &&
        entries.map(({ potId, source, target, amountOere }) => (
          <AppText key={potId} variant="small">
            {source} to {target} · {formatDkk(amountOere)}
          </AppText>
        ))}
      {incomplete ? (
        <AppText variant="small">
          Some rollover amounts are unavailable while activity is incomplete.
        </AppText>
      ) : null}
    </>
  );
}
