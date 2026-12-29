import { agentRoutes } from './features/agent/routes.js';
import type { Classifier } from './infrastructure/local-agent.js';
import { DemoTimelineActionSchema } from '@budget-builder/contracts';
import type { createDemoTimeline } from './infrastructure/banking/demo-timeline.js';
import express from 'express';
import { UserService } from './features/users/service.js';
import { userRoutes } from './features/users/routes.js';
import { randomUUID } from 'node:crypto';
import { healthRouter } from './features/health/routes.js';
import { AccountService } from './features/accounts/service.js';
import { BudgetService } from './features/budgets/service.js';
import { accountRoutes } from './features/accounts/routes.js';
import { transactionsRoutes } from './features/transactions/routes.js';
import { paymentsRoutes } from './features/payments/routes.js';
import { budgetRoutes } from './features/budgets/routes.js';
import type { BankDataProvider } from './infrastructure/banking/bank-data-provider.js';
import type { BudgetRepository } from './features/budgets/repository.js';
import type { IdentityProvider } from './infrastructure/identity/demo-identity.js';
import { errorHandler } from './shared/error-handler.js';
import {
  MemoryCorrectionRepository,
  type CorrectionRepository,
} from './features/spending/repository.js';
import { SpendingService } from './features/spending/service.js';
import { MemoryBudgetRepository } from './features/budgets/memory-repository.js';
import { spendingRoutes } from './features/spending/routes.js';
export interface AppDependencies {
  classifier?: Classifier;
  bank: BankDataProvider;
  budgets: BudgetRepository;
  identity: IdentityProvider;
  timeline?: ReturnType<typeof createDemoTimeline>;
  clock?: () => Date;
  id?: () => string;
  corrections?: CorrectionRepository;
  predictBill?: AccountService['predictBill'];
  merchantRelease?: NonNullable<AccountService['merchantRelease']>;
}
export function createApp(dependencies: AppDependencies) {
  const app = express();
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    res.locals.requestId = randomUUID();
    next();
  });
  app.use('/health', healthRouter);
  app.use(express.json({ limit: '1mb' }));
  const demo = express.Router();
  const timeline = dependencies.timeline;
  if (timeline) {
    demo.get('/demo/timeline', (_req, res) => res.json(timeline.state()));
    demo.post('/demo/timeline', (req, res) => {
      const input = DemoTimelineActionSchema.safeParse(req.body);
      if (!input.success) {
        res
          .status(400)
          .json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid demo action.' } });
        return;
      }
      timeline.change(input.data.action);
      res.json(timeline.state());
    });
  }
  const corrections =
    dependencies.corrections ??
    new MemoryCorrectionRepository((ownerId, budgetId) =>
      dependencies.budgets instanceof MemoryBudgetRepository
        ? dependencies.budgets.currentRevision(ownerId, budgetId)
        : null,
    );
  const accounts = new AccountService(
      dependencies.bank,
      dependencies.merchantRelease,
      dependencies.predictBill,
    ),
    budgets = new BudgetService(
      dependencies.budgets,
      accounts,
      dependencies.clock,
      dependencies.id,
      corrections instanceof MemoryCorrectionRepository
        ? (ownerId, id) => corrections.removeBudget(ownerId, id)
        : undefined,
    );
  const spending = new SpendingService(budgets, accounts, corrections, dependencies.clock);
  app.use(
    '/api/v1',
    async (req, res, next) => {
      const identity = await dependencies.identity(req);
      if (!identity.userId) {
        res
          .status(401)
          .json({ error: { code: 'UNAUTHENTICATED', message: 'Authentication is required.' } });
        return;
      }
      res.locals.userId = identity.userId;
      next();
    },
    demo,
    userRoutes(new UserService(dependencies.bank)),
    accountRoutes(accounts),
    transactionsRoutes(accounts),
    paymentsRoutes(accounts),
    budgetRoutes(budgets, accounts, dependencies.classifier),
    spendingRoutes(spending),
    agentRoutes(accounts, spending, dependencies.classifier),
  );
  app.use((_req, res) => {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Route not found.' } });
  });
  app.use(errorHandler);
  return app;
}
