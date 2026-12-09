import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getTableConfig } from 'drizzle-orm/pg-core';
import { budgets, transactionCorrections } from './schema.js';

test('FR-01: an account has at most one budget', () => {
  const config = getTableConfig(budgets);
  const accountIndex = config.indexes.find(
    (index) => index.config.name === 'budgets_account_unique',
  );
  assert.ok(accountIndex);
  assert.equal(accountIndex.config.unique, true);
  assert.deepEqual(
    accountIndex.config.columns.map((column) => ('name' in column ? column.name : null)),
    ['account_id'],
  );
});

test('US-10: transaction corrections are budget-scoped and deleted with the budget', () => {
  const config = getTableConfig(transactionCorrections);
  assert.deepEqual(
    config.primaryKeys[0]?.columns.map((column) => column.name),
    ['budget_id', 'transaction_id'],
  );
  const budgetReference = config.foreignKeys[0];
  assert.ok(budgetReference);
  assert.equal(budgetReference.onDelete, 'cascade');
  assert.deepEqual(budgetReference.reference().foreignColumns, [budgets.id]);
});
