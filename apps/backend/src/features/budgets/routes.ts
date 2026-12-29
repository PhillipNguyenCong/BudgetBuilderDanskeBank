import { Router } from 'express';
import {
  IdSchema,
  AutoBudgetDraftSchema,
  CreateBudgetSchema,
  UpdateBudgetSchema,
  BudgetListSchema,
} from '@budget-builder/contracts';
import type { BudgetService } from './service.js';
import { owner } from '../../shared/identity.js';
import type { AccountService } from '../accounts/service.js';
import type { Classifier } from '../../infrastructure/local-agent.js';
import { generateBudgetDraft } from './auto-draft.js';
export function budgetRoutes(
  service: BudgetService,
  accounts: AccountService,
  classifier?: Classifier,
) {
  const router = Router();
  router.get('/budgets', async (_req, res) => {
    res.json(BudgetListSchema.parse(await service.list(owner(res))));
  });
  router.get('/budgets/:id', async (req, res) => {
    res.json(await service.get(owner(res), IdSchema.parse(req.params.id)));
  });
  router.delete('/budgets/:id', async (req, res) => {
    await service.delete(owner(res), IdSchema.parse(req.params.id));
    res.status(204).end();
  });
  router.post('/budgets/auto-draft', async (req, res) => {
    const { accountId, preference, estimates } = AutoBudgetDraftSchema.parse(req.body);
    const controller = new AbortController();
    res.once('close', () => controller.abort());
    const plan = await generateBudgetDraft(
      accounts,
      owner(res),
      accountId,
      controller.signal,
      classifier,
      preference,
      estimates,
    );
    res.json(plan);
  });
  router.post('/budgets', async (req, res) => {
    const input = CreateBudgetSchema.parse(req.body);
    const result = await service.create(owner(res), input.accountId, input.plan);
    res
      .status(201)
      .location('/api/v1/budgets/' + result.id)
      .json(result);
  });
  router.put('/budgets/:id', async (req, res) => {
    const input = UpdateBudgetSchema.parse(req.body);
    res.json(
      await service.update(
        owner(res),
        IdSchema.parse(req.params.id),
        input.expectedRevision,
        input.plan,
      ),
    );
  });
  return router;
}
