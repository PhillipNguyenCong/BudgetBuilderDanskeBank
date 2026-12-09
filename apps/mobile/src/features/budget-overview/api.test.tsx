import {
  BudgetActivitySchema,
  ClassifiedTransactionSchema,
  SpendingSummarySchema,
  TransactionCorrectionSchema,
} from '@budget-builder/contracts';
import { requestJson } from '../../lib/api';
import {
  correctBudgetTransaction,
  getBudgetActivity,
  getBudgetTransaction,
  getSpendingSummary,
} from './api';

jest.mock('../../lib/api', () => ({ requestJson: jest.fn() }));

const request = jest.mocked(requestJson);
const base = '/api/v1/budgets/budget%2Fsynthetic';
const signal = new AbortController().signal;

beforeEach(() => request.mockClear());

it('requests the selected month only when supplied and validates the month before requesting', () => {
  getSpendingSummary('budget/synthetic', signal);
  expect(request).toHaveBeenLastCalledWith(`${base}/spending`, SpendingSummarySchema, signal);

  getSpendingSummary('budget/synthetic', signal, '2026-09');
  expect(request).toHaveBeenLastCalledWith(
    `${base}/spending?month=2026-09`,
    SpendingSummarySchema,
    signal,
  );

  expect(() => getSpendingSummary('budget/synthetic', signal, '2026-13')).toThrow();
  expect(request).toHaveBeenCalledTimes(2);
});

it('passes pagination and snapshot filters through the activity request', () => {
  getBudgetActivity('budget/synthetic');
  expect(request).toHaveBeenLastCalledWith(
    `${base}/activity?limit=25&offset=0`,
    BudgetActivitySchema,
    undefined,
  );

  const snapshot = 'a'.repeat(64);
  getBudgetActivity(
    'budget/synthetic',
    {
      limit: 5,
      offset: 10,
      range: 'account',
      potId: 'pot & other',
      month: '2026-09',
      review: 'undated',
      expectedSnapshotVersion: snapshot,
    },
    signal,
  );
  expect(request).toHaveBeenLastCalledWith(
    `${base}/activity?limit=5&offset=10&range=account&potId=pot+%26+other&month=2026-09&review=undated&expectedSnapshotVersion=${snapshot}`,
    BudgetActivitySchema,
    signal,
  );
});

it('reads an encoded transaction and retains the selected month during a reload', () => {
  const path = `${base}/transactions/tx%2Fsynthetic`;
  getBudgetTransaction('budget/synthetic', 'tx/synthetic', signal);
  expect(request).toHaveBeenLastCalledWith(path, ClassifiedTransactionSchema, signal);

  getBudgetTransaction('budget/synthetic', 'tx/synthetic', signal, '2026-09');
  expect(request).toHaveBeenLastCalledWith(
    `${path}?month=2026-09`,
    ClassifiedTransactionSchema,
    signal,
  );
});

it('writes a correction with both revision checks and supports restoring automatic classification', () => {
  const decision = { kind: 'EXPENSE', potId: 'spending' } as const;
  const path = `${base}/transactions/tx%2Fsynthetic/correction`;
  correctBudgetTransaction('budget/synthetic', 'tx/synthetic', 2, 4, decision);
  expect(request).toHaveBeenLastCalledWith(
    path,
    TransactionCorrectionSchema,
    undefined,
    undefined,
    {
      method: 'PUT',
      body: { expectedRevision: 2, expectedBudgetRevision: 4, decision },
      resourceLabel: 'transaction correction',
    },
  );

  correctBudgetTransaction('budget/synthetic', 'tx/synthetic', 3, 4, null);
  expect(request.mock.lastCall?.[4]).toMatchObject({
    body: { expectedRevision: 3, expectedBudgetRevision: 4, decision: null },
  });
});
