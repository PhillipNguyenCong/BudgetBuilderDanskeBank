import assert from 'node:assert/strict';
import { test } from 'node:test';
import { monthlySpendingPace } from '@budget-builder/budget-core';
import { createDemoTimeline } from './demo-timeline.js';
import { JsonBankDataProvider } from './json-bank-data-provider.js';

test('US-06/10: covered zero, synthetic purchase and delayed December data remain distinct', async () => {
  const timeline = createDemoTimeline();
  const provider = new JsonBankDataProvider({ load: timeline.load, volatile: true });
  const snapshot = () => provider.getSnapshot('demo-user', 'demo-account');
  const first = (await snapshot())!;
  assert.equal(first.quality.coverage.to, '2026-12-01');
  assert.equal(first.transactions.filter((tx) => tx.date?.startsWith('2026-12')).length, 0);
  assert.equal(
    monthlySpendingPace(
      { allocationOere: 500000, carriedInOere: 0, remainingOere: 500000 },
      timeline.state().date,
    ),
    'on-pace',
  );
  timeline.change('next');
  const second = (await snapshot())!;
  assert.equal(second.quality.coverage.to, '2026-12-02');
  assert.equal(second.transactions.find((tx) => tx.date === '2026-12-02')?.amountOere, 32000);
  timeline.change('toggle-delay');
  const delayed = (await snapshot())!;
  assert.equal(timeline.state().date, '2026-12-02');
  assert.equal(delayed.quality.coverage.to, '2026-11-30');
  assert.equal(delayed.transactions.filter((tx) => tx.date?.startsWith('2026-12')).length, 0);
  timeline.change('reset');
  assert.deepEqual(timeline.state(), { date: '2026-12-01', delayed: false, canAdvance: true });
  assert.deepEqual(await snapshot(), first);
});
