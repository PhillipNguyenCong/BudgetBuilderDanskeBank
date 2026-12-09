import type { Budget } from '@budget-builder/contracts';
import { StyleSheet, View } from 'react-native';
import { AppText } from '../../../foundation/components/AppText';
import { Card } from '../../../foundation/components/Card';
import { Disclosure } from '../../../foundation/components/Disclosure';
import { spacing } from '../../../foundation/theme/theme';
import { formatDkk, typeLabels, widgetColor } from '../../budget-shared';
import { SavedPlanningRow } from './SavedPlanningRow';
export type SavedWidget =
  (Budget['plan']['income'] & { type: 'INCOME' }) | Budget['plan']['pots'][number];

export function SavedPotDetails({
  widget,
  allocationOere,
  pots,
  showAllocation = true,
}: {
  widget: SavedWidget;
  allocationOere: number | undefined;
  pots: Budget['plan']['pots'];
  showAllocation?: boolean;
}) {
  const rollover = 'rollover' in widget ? widget.rollover : undefined;
  const label =
    widget.type === 'INCOME'
      ? 'Monthly income'
      : widget.type === 'FIXED_EXPENSE'
        ? 'Set aside per month'
        : 'Monthly allocation';
  const details = (
    <>
      <View style={styles.rows}>
        {widget.type !== 'SPENDING' || showAllocation ? (
          <AppText variant="heading" accessibilityRole="header">
            {widget.type === 'FIXED_EXPENSE' ? 'Bills' : 'Planning rows'}
          </AppText>
        ) : null}
        {widget.rows.length ? (
          widget.rows.map((row) => (
            <SavedPlanningRow key={row.id} row={row} fixed={widget.type === 'FIXED_EXPENSE'} />
          ))
        ) : (
          <AppText>No rows in this pot.</AppText>
        )}
      </View>
      {rollover ? (
        <AppText variant="small">
          Rollover preference:{' '}
          {rollover.enabled
            ? rollover.destination === 'TO_NEXT_MONTH'
              ? 'next month’s spending'
              : `to ${pots.find((pot) => pot.id === rollover.targetPotId)?.name ?? 'unavailable savings target'}`
            : 'off'}
        </AppText>
      ) : null}
    </>
  );
  return (
    <View style={styles.rows}>
      {showAllocation ? (
        <Card
          style={{
            backgroundColor: widgetColor(
              widget.type,
              widget.type === 'SPENDING' ? widget.purpose : undefined,
            ).background,
          }}
        >
          <AppText variant="label">{typeLabels[widget.type]}</AppText>
          <AppText variant="heading">
            {label}:{' '}
            {allocationOere === undefined ? 'Amount unavailable' : formatDkk(allocationOere)}
          </AppText>
        </Card>
      ) : null}
      {widget.type === 'SPENDING' && !showAllocation ? (
        <Disclosure label="Plan and rollover">{details}</Disclosure>
      ) : (
        details
      )}
    </View>
  );
}

const styles = StyleSheet.create({ rows: { gap: spacing.large } });
