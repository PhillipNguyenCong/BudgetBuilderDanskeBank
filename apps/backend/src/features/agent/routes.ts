import { randomUUID } from 'node:crypto';
import { Router, type Response } from 'express';
import {
  AgentEventSchema,
  BudgetRunSchema,
  CategoryRunSchema,
  IdSchema,
  type AgentEvent,
  type AgentStep,
  type BudgetSuggestion,
  type CategorySuggestion,
} from '@budget-builder/contracts';
import type { AccountService } from '../accounts/service.js';
import type { SpendingService } from '../spending/service.js';
import type { Classifier } from '../../infrastructure/local-agent.js';
import { owner } from '../../shared/identity.js';
import { proposeBudget, suggestCategory } from './service.js';

async function stream(
  res: Response,
  run: (ctx: {
    signal: AbortSignal;
    step: (name: AgentStep) => void;
  }) => Promise<BudgetSuggestion | CategorySuggestion>,
) {
  const controller = new AbortController();
  if (res.destroyed) return;
  res.once('close', () => controller.abort());
  res.set({ 'Content-Type': 'text/event-stream', 'X-Accel-Buffering': 'no' });
  const send = (event: AgentEvent) => {
    if (!res.destroyed)
      res.write('data: ' + JSON.stringify(AgentEventSchema.parse(event)) + '\n\n');
  };
  const ids = { threadId: randomUUID(), runId: randomUUID() };
  let current: AgentStep | undefined;
  function finish() {
    if (current) send({ type: 'STEP_FINISHED', stepName: current });
  }
  function step(stepName: AgentStep) {
    finish();
    current = stepName;
    send({ type: 'STEP_STARTED', stepName });
  }
  try {
    send({ type: 'RUN_STARTED', ...ids });
    const snapshot = await run({ signal: controller.signal, step });
    finish();
    send({ type: 'STATE_SNAPSHOT', snapshot });
    send({ type: 'RUN_FINISHED', ...ids });
  } catch {
    send({ type: 'RUN_ERROR', message: 'Unable to complete the analysis.' });
  } finally {
    res.end();
  }
}
export function agentRoutes(
  accounts: AccountService,
  spending: SpendingService,
  classifier?: Classifier,
) {
  const router = Router();
  router.post('/accounts/:id/budget-suggestions', async (req, res) => {
    BudgetRunSchema.parse(req.body);
    const tools = await accounts.planningTools(owner(res), IdSchema.parse(req.params.id));
    await stream(res, (ctx) => proposeBudget(tools, { ...ctx, classifier }));
  });
  router.post('/budgets/:id/category-suggestions', async (req, res) => {
    const id = IdSchema.parse(req.params.id);
    const { transactionId, month, expectedSnapshotVersion } = CategoryRunSchema.parse(req.body);
    const purchase = await spending.reviewPurchase(
      owner(res),
      id,
      month,
      expectedSnapshotVersion,
      transactionId,
    );
    await stream(res, (ctx) =>
      suggestCategory(id, expectedSnapshotVersion, purchase, { ...ctx, classifier }),
    );
  });
  return router;
}
