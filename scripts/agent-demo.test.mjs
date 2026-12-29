import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createLocalRuntime } from '../apps/backend/dist/runtime.js';
import { readAgentStream } from '../apps/mobile/src/features/budget-shared/api/agent.ts';
import { manualPlan } from '../apps/mobile/src/features/budget-creation/editor/manualPlan.ts';
import {
  createDraft,
  validateDraft,
  amountText,
} from '../apps/mobile/src/features/budget-editor/editor/draft.ts';
import { createAutoAllocationDraft } from '../apps/mobile/src/features/budget-editor/editor/autoAllocation.ts';

test('US-04/06: live local agent, synthetic streamed draft and explicit category confirmation', async () => {
  const app = createLocalRuntime({ BUDGET_AGENT: 'local' });
  const api = request(app);
  async function run(path, body) {
    const res = await api
      .post('/api/v1/' + path)
      .send(body)
      .expect(200);
    return readAgentStream(new Response(res.text).body.getReader(), () => {});
  }
  const p = await run('accounts/demo-account/budget-suggestions', {});
  assert.equal(p.source, 'LOCAL_AGENT');
  assert.equal(p.allocation.transportationOere, 89000);
  assert.equal(p.allocation.groceriesOere, 326000);
  assert.equal(p.allocation.fixedExpensesOere, 980000);
  const draft = createDraft(manualPlan());
  draft.name = 'Synthetic';
  draft.widgets[0].rows[0].input = amountText(p.allocation.incomeOere);
  const result = createAutoAllocationDraft(draft, p.evidence, []);
  const { split, ...amounts } = result.allocation;
  assert.deepEqual(amounts, p.allocation);
  const validated = validateDraft(result.draft);
  assert.ok(validated.plan, validated.error);
  const generated = (
    await api.post('/api/v1/budgets/auto-draft').send({ accountId: 'demo-account' }).expect(200)
  ).body;
  assert.equal(generated.autoBudgetBasis, 'HISTORY');
  assert.equal(
    generated.pots.find((pot) => pot.purpose === 'FUN').rows[0].amountOere,
    p.allocation.funOere,
  );
  assert.ok(p.allocation.funOere >= 65000);
  assert.deepEqual((await api.get('/api/v1/budgets').expect(200)).body.items, []);
  const saved = (
    await api
      .post('/api/v1/budgets')
      .send({ accountId: 'demo-account', plan: generated })
      .expect(201)
  ).body;
  for (let i = 0; i < 3; i++)
    await api.post('/api/v1/demo/timeline').send({ action: 'next' }).expect(200);
  const path = 'budgets/' + saved.id;
  const queue = async () =>
    (await api.get('/api/v1/' + path + '/activity?review=uncategorized').expect(200)).body;
  const summary = (await api.get('/api/v1/' + path + '/spending').expect(200)).body;
  const transport = saved.plan.pots.find((p) => p.purpose === 'TRANSPORTATION');
  assert.equal(
    summary.pots.find((p) => p.potId === transport.id).numbers.recordedSpendingOere,
    4950,
  );
  const page = await queue();
  assert.equal(page.items.length, 1);
  const record = page.items[0];
  const hint = await run(path + '/category-suggestions', {
    transactionId: record.transaction.id,
    month: '2026-12',
    expectedSnapshotVersion: page.snapshotVersion,
  });
  assert.equal(record.transaction.text, 'Cinema');
  assert.equal(hint.potId, saved.plan.pots.find((p) => p.purpose === 'FUN').id);
  assert.equal(hint.source, 'LOCAL_AGENT');
  assert.equal((await queue()).items.length, 1);
  await api
    .put('/api/v1/' + path + '/transactions/' + record.transaction.id + '/correction')
    .send({
      expectedRevision: record.correctionRevision,
      expectedBudgetRevision: saved.revision,
      decision: { kind: 'EXPENSE', potId: hint.potId },
    })
    .expect(200);
  assert.equal((await queue()).items.length, 0);
});
