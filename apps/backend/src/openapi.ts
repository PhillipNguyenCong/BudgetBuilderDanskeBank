import { z } from 'zod';
import { readFileSync, writeFileSync } from 'node:fs';
import {
  AgentEventSchema,
  BudgetRunSchema,
  CategoryRunSchema,
  UserProfileSchema,
  userProfileExample,
  AccountListSchema,
  TransactionPageSchema,
  PaymentPageSchema,
  CreateBudgetSchema,
  AutoBudgetDraftSchema,
  UpdateBudgetSchema,
  BudgetSchema,
  BudgetPlanSchema,
  BudgetListSchema,
  ErrorSchema,
  createBudgetExample,
  SpendingSummarySchema,
  BudgetActivitySchema,
  ClassifiedTransactionSchema,
  CorrectTransactionSchema,
  TransactionCorrectionSchema,
  BillSuggestionsSchema,
  DemoTimelineSchema,
  DemoTimelineActionSchema,
  SalarySuggestionSchema,
} from '@budget-builder/contracts';
import { calculatePlan } from '@budget-builder/budget-core';
const schemas = {
  AgentEvent: AgentEventSchema,
  BudgetRun: BudgetRunSchema,
  CategoryRun: CategoryRunSchema,
  UserProfile: UserProfileSchema,
  AccountList: AccountListSchema,
  TransactionPage: TransactionPageSchema,
  PaymentPage: PaymentPageSchema,
  CreateBudget: CreateBudgetSchema,
  AutoBudgetDraft: AutoBudgetDraftSchema,
  UpdateBudget: UpdateBudgetSchema,
  Budget: BudgetSchema,
  BudgetPlan: BudgetPlanSchema,
  BudgetList: BudgetListSchema,
  ApiError: ErrorSchema,
  SpendingSummary: SpendingSummarySchema,
  BudgetActivity: BudgetActivitySchema,
  ClassifiedTransaction: ClassifiedTransactionSchema,
  CorrectTransaction: CorrectTransactionSchema,
  TransactionCorrection: TransactionCorrectionSchema,
  DemoTimeline: DemoTimelineSchema,
  DemoTimelineAction: DemoTimelineActionSchema,
  BillSuggestions: BillSuggestionsSchema,
  SalarySuggestion: SalarySuggestionSchema,
};
const ref = (name: string) => ({ $ref: '#/components/schemas/' + name });
const response = (name: string, description: string) => ({
  description,
  content: { 'application/json': { schema: ref(name) } },
});
const errors = {
  '400': response('ApiError', 'Invalid input'),
  '401': response('ApiError', 'Unauthenticated'),
  '404': response('ApiError', 'Resource not found'),
  '409': response('ApiError', 'Account in use or stale revision'),
  '413': response('ApiError', 'Request exceeds 1 MiB'),
  '422': response('ApiError', 'Over-allocation or monetary overflow'),
  '503': response('ApiError', 'Bank data unavailable; no fallback dataset is used'),
  '500': response('ApiError', 'Safe internal error'),
};
const id = {
  name: 'id',
  in: 'path',
  required: true,
  schema: { type: 'string', minLength: 1, maxLength: 128 },
};
const pagination = [
  {
    name: 'limit',
    in: 'query',
    schema: { type: 'integer', minimum: 1, maximum: 100, default: 50 },
  },
  {
    name: 'offset',
    in: 'query',
    schema: { type: 'integer', minimum: 0, maximum: 100000, default: 0 },
  },
  ...['from', 'to'].map((name) => ({
    name,
    in: 'query',
    schema: { type: 'string', format: 'date' },
  })),
];
const read = (name: string, operationId: string, parameters: unknown[] = []) => ({
  operationId,
  parameters,
  responses: { '200': response(name, 'Success'), ...errors },
});
const agentRun = (operationId: string, body: string) => ({
  post: {
    operationId,
    parameters: [id],
    requestBody: { required: true, content: { 'application/json': { schema: ref(body) } } },
    responses: {
      '200': {
        description:
          'AG-UI events. Each SSE data line carries one AgentEvent. Only accept the snapshot after RUN_FINISHED.',
        content: { 'text/event-stream': { schema: ref('AgentEvent') } },
      },
      ...errors,
    },
  },
});
export const openapi = {
  openapi: '3.1.0',
  info: {
    title: 'Budget Builder API',
    version: '1.0.0',
    description:
      'Local demo identity only. All money is integer øre. Budget writes validate cross-row IDs, allocation totals and savings targets in addition to the JSON schemas. Raw datasets never reach clients. Local agent suggestions are read-only. Forecasts and rollover execution are separate.',
  },
  servers: [{ url: 'http://127.0.0.1:3001' }],
  paths: {
    '/api/v1/accounts/{id}/budget-suggestions': agentRun('suggestBudget', 'BudgetRun'),
    '/api/v1/budgets/{id}/category-suggestions': agentRun('suggestCategory', 'CategoryRun'),
    '/api/v1/budgets/{id}/spending': {
      get: read('SpendingSummary', 'getSpendingSummary', [
        id,
        {
          name: 'month',
          in: 'query',
          schema: { type: 'string', pattern: '^[0-9]{4}-[0-9]{2}$' },
          description:
            'Active budget month from Copenhagen creation month through the current calendar month; defaults to current month.',
        },
      ]),
    },
    '/api/v1/budgets/{id}/activity': {
      get: read('BudgetActivity', 'getBudgetActivity', [
        id,
        {
          name: 'range',
          in: 'query',
          schema: { type: 'string', enum: ['account'] },
          description:
            'Include all linked-account dates, newest first, with undated records last. Defaults to the selected month.',
        },
        {
          name: 'review',
          in: 'query',
          schema: { type: 'string', enum: ['undated', 'uncategorized'] },
          description:
            'Review undated records or uncategorized purchases since budget creation across active months.',
        },
        {
          name: 'limit',
          in: 'query',
          schema: { type: 'integer', minimum: 1, maximum: 100, default: 25 },
        },
        {
          name: 'offset',
          in: 'query',
          schema: { type: 'integer', minimum: 0, maximum: 100000, default: 0 },
        },
        { name: 'potId', in: 'query', schema: { type: 'string' } },
        { name: 'month', in: 'query', schema: { type: 'string', pattern: '^[0-9]{4}-[0-9]{2}$' } },
        {
          name: 'expectedSnapshotVersion',
          in: 'query',
          schema: { type: 'string', pattern: '^[a-f0-9]{64}$' },
        },
      ]),
    },
    '/api/v1/budgets/{id}/transactions/{transactionId}': {
      get: read('ClassifiedTransaction', 'getBudgetTransaction', [
        id,
        {
          name: 'month',
          in: 'query',
          schema: { type: 'string', pattern: '^[0-9]{4}-[0-9]{2}$' },
          description: 'Retain the selected monthly classification context.',
        },
        { ...id, name: 'transactionId' },
      ]),
    },
    '/api/v1/budgets/{id}/transactions/{transactionId}/correction': {
      put: {
        operationId: 'correctBudgetTransaction',
        parameters: [id, { ...id, name: 'transactionId' }],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: ref('CorrectTransaction') } },
        },
        responses: {
          '200': response(
            'TransactionCorrection',
            'Correction saved independently of the budget plan',
          ),
          ...errors,
        },
      },
    },
    '/api/v1/demo/timeline': {
      get: read('DemoTimeline', 'getDemoTimeline'),
      post: {
        operationId: 'changeDemoTimeline',
        requestBody: {
          required: true,
          content: { 'application/json': { schema: ref('DemoTimelineAction') } },
        },
        responses: {
          '200': response('DemoTimeline', 'Updated local synthetic timeline'),
          ...errors,
        },
      },
    },
    '/api/v1/me': { get: read('UserProfile', 'getCurrentUser') },
    '/api/v1/accounts': { get: read('AccountList', 'listAccounts') },
    '/api/v1/accounts/{id}/salary-suggestion': {
      get: {
        summary: 'Suggest the latest main salary for an owned account',
        parameters: [id],
        responses: {
          '200': response('SalarySuggestion', 'Editable salary suggestion or no eligible salary'),
          ...errors,
        },
      },
    },
    '/api/v1/accounts/{id}/bill-suggestions': {
      get: read('BillSuggestions', 'getBillSuggestions', [id]),
    },
    '/api/v1/accounts/{id}/transactions': {
      get: read('TransactionPage', 'listTransactions', [id, ...pagination]),
    },
    '/api/v1/accounts/{id}/payments': {
      get: read('PaymentPage', 'listPayments', [id, ...pagination]),
    },
    '/api/v1/budgets/auto-draft': {
      post: {
        operationId: 'generateBudgetDraft',
        requestBody: {
          required: true,
          content: { 'application/json': { schema: ref('AutoBudgetDraft') } },
        },
        responses: { '200': response('BudgetPlan', 'Editable budget draft'), ...errors },
      },
    },
    '/api/v1/budgets': {
      get: read('BudgetList', 'listBudgets'),
      post: {
        operationId: 'createBudget',
        requestBody: {
          required: true,
          content: {
            'application/json': { schema: ref('CreateBudget'), example: createBudgetExample },
          },
        },
        responses: {
          '201': response('Budget', 'Created; Location identifies the budget'),
          ...errors,
        },
      },
    },
    '/api/v1/budgets/{id}': {
      get: read('Budget', 'getBudget', [id]),
      delete: {
        operationId: 'deleteBudget',
        parameters: [id],
        responses: { '204': { description: 'Budget absent for the current owner' }, ...errors },
      },
      put: {
        operationId: 'replaceBudgetPlan',
        parameters: [id],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: ref('UpdateBudget') } },
        },
        responses: { '200': response('Budget', 'Saved with incremented revision'), ...errors },
      },
    },
  },
  components: {
    schemas: Object.fromEntries(
      Object.entries(schemas).map(([name, schema]) => {
        const { $schema, ...json } = z.toJSONSchema(schema);
        return [name, json];
      }),
    ),
  },
};
const budgetExample = BudgetSchema.parse({
  id: 'budget-example',
  accountId: createBudgetExample.accountId,
  revision: 1,
  createdAt: '2026-09-03T12:00:00.000Z',
  updatedAt: '2026-09-03T12:00:00.000Z',
  plan: createBudgetExample.plan,
  totals: calculatePlan(createBudgetExample.plan),
});
const files = {
  'docs/openapi.json': openapi,
  'docs/examples/user-profile-response.json': UserProfileSchema.parse(userProfileExample),
  'docs/examples/create-budget.json': createBudgetExample,
  'docs/examples/budget-response.json': budgetExample,
};
for (const [path, value] of Object.entries(files)) {
  const serialized = JSON.stringify(value, null, 2) + '\n';
  if (process.argv.includes('--check')) {
    if (readFileSync(path, 'utf8') !== serialized)
      throw new Error('Generated API artifact is stale: ' + path);
  } else writeFileSync(path, serialized);
}
