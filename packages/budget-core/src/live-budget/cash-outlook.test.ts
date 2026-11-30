import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { PlannedPayment } from '@budget-builder/contracts';
import { scheduledCashOutlook } from './cash-outlook.js';

const payment: PlannedPayment = {
  id: 'bill',
  sourceId: 'source-bill',
  accountId: 'account',
  expectedDate: '2026-09-15',
  direction: 'DEBIT',
  status: 'SCHEDULED',
  amountOere: 240000,
  original: { amount: null, currency: 'DKK' },
  conversionBasis: 'DKK_AMOUNT',
  recurring: true,
  text: 'Insurance',
  counterparty: null,
  issues: [],
};
const input = { accountId: 'account', date: '2026-09-10', bookedBalanceOere: 180000 };

test('FR-05: scheduled cash outlook counts the full payment once and shows shortfall date', () => {
  assert.deepEqual(
    scheduledCashOutlook({
      ...input,
      payments: [payment, { ...payment, id: 'duplicate' }],
    }),
    {
      through: '2026-09-30',
      upcoming: { date: '2026-09-15', label: 'Insurance', amountOere: 240000 },
      scheduledBalanceOere: -60000,
      firstShortfall: '2026-09-15',
    },
  );
});

test('NFR-06: missing balance or payment details withhold expected balance', () => {
  assert.equal(
    scheduledCashOutlook({
      ...input,
      bookedBalanceOere: null,
      payments: [payment],
    })?.scheduledBalanceOere,
    null,
  );
  assert.equal(
    scheduledCashOutlook({
      ...input,
      payments: [{ ...payment, expectedDate: null }],
    })?.firstShortfall,
    null,
  );
});
