import assert from 'node:assert/strict';
import { test } from 'node:test';
import { billPredictor, trainBillModel } from './model.js';

const booking = (text: string, date: string | null = null, amountOere: number | null = null) => ({
  text,
  counterparty: null,
  date,
  amountOere,
});

test('bill model recognizes repeated merchant evidence but abstains for purchases and ties', () => {
  const insurance = [
    booking('Indboforsikring', '2026-01-03', 50000),
    booking('Indboforsikring', '2026-02-03', 50000),
  ];
  const purchase = [booking('Bookshop', '2026-02-10', 10000)];
  const utilities = [
    booking('Energy', '2026-01-10', 25000),
    booking('Energy', '2026-02-10', 30000),
  ];
  const predict = billPredictor(
    trainBillModel([
      { label: 'INSURANCE', bookings: insurance },
      { label: 'PURCHASE', bookings: purchase },
      { label: 'UTILITIES', bookings: utilities },
      { label: 'TELECOM', bookings: utilities },
    ]),
  );

  assert.equal(predict(insurance), 'INSURANCE');
  assert.equal(predict(insurance.map((item) => ({ ...item, text: 'Different merchant' }))), null);
  assert.equal(predict(purchase), null);
  assert.equal(predict(utilities), null);
  assert.equal(
    predict([booking('Indboforsikring shared with a long unrelated description')]),
    null,
  );
});

test('bill model rejects empty training data and incompatible releases', () => {
  assert.throws(() => trainBillModel([]));
  assert.throws(() => billPredictor({ version: 'unknown', examples: [] }));
});
