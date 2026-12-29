import { discoverBills } from '@budget-builder/budget-core';
import { scheduledCashOutlook } from '@budget-builder/budget-core';
import {
  SpendingSummarySchema,
  TransactionCorrectionSchema,
  type ActivityQuerySchema,
  type CorrectTransactionSchema,
} from '@budget-builder/contracts';
import {
  calculateLiveBudgetSnapshot,
  remainingDays,
} from '@budget-builder/budget-core/live-budget';
import type { z } from 'zod';
import type { BudgetService } from '../budgets/service.js';
import type { AccountService } from '../accounts/service.js';
import { AppError, notFound } from '../../shared/errors.js';
import {
  BudgetRevisionConflict,
  CorrectionConflict,
  type CorrectionRepository,
} from './repository.js';
import { createHash } from 'node:crypto';

export class SpendingService {
  constructor(
    private readonly budgets: BudgetService,
    private readonly accounts: AccountService,
    private readonly corrections: CorrectionRepository,
    private readonly clock: () => Date = () => new Date(),
  ) {}
  private async view(ownerId: string, id: string, month?: string) {
    const budget = await this.budgets.get(ownerId, id);
    const [data, corrections] = await Promise.all([
      this.accounts.snapshot(ownerId, budget.accountId),
      this.corrections.list(ownerId, id),
    ]);
    const parts = new Intl.DateTimeFormat('en', {
      timeZone: 'Europe/Copenhagen',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date(data.quality.asOf));
    const get = (type: string) => parts.find((p) => p.type === type)!.value;
    const sourceDate = `${get('year')}-${get('month')}-${get('day')}`;
    const sourceCutoff =
      data.quality.coverage.to && data.quality.coverage.to < sourceDate
        ? data.quality.coverage.to
        : sourceDate;
    const calendarDate = (value: Date) => {
      const parts = new Intl.DateTimeFormat('en', {
        timeZone: 'Europe/Copenhagen',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).formatToParts(value);
      const part = (type: string) => parts.find((item) => item.type === type)!.value;
      return `${part('year')}-${part('month')}-${part('day')}`;
    };
    const today = calendarDate(this.clock());
    const startDate = calendarDate(new Date(budget.createdAt));
    const startMonth = startDate.slice(0, 7);
    const currentMonth = today.slice(0, 7) < startMonth ? startMonth : today.slice(0, 7);
    const availableMonths: string[] = [];
    const cursor = new Date(`${startMonth}-01T00:00:00Z`);
    while (cursor.toISOString().slice(0, 7) <= currentMonth) {
      availableMonths.push(cursor.toISOString().slice(0, 7));
      cursor.setUTCMonth(cursor.getUTCMonth() + 1);
    }
    if (month && !availableMonths.includes(month))
      throw new AppError(400, 'VALIDATION_ERROR', 'Choose a month when this budget was active.');
    const selectedMonth = month ?? currentMonth;
    const next = new Date(`${selectedMonth}-01T00:00:00Z`);
    next.setUTCMonth(next.getUTCMonth() + 1);
    next.setUTCDate(0);
    const periodDate =
      selectedMonth === today.slice(0, 7) ? today : next.toISOString().slice(0, 10);
    const date =
      sourceCutoff.startsWith(selectedMonth) && sourceCutoff < periodDate
        ? sourceCutoff
        : periodDate;
    const suggestionsAt = (date: string) =>
      discoverBills({
        accountId: budget.accountId,
        transactions: data.transactions,
        payments: data.payments,
        coverage: data.quality.coverage,
        date,
        predictBill: this.accounts.predictBill,
      }).suggestions;
    const billSuggestions = suggestionsAt(date);
    const calculate = (date: string, bills: typeof billSuggestions) =>
      calculateLiveBudgetSnapshot({
        plan: budget.plan,
        accountId: budget.accountId,
        transactions: data.transactions,
        corrections,
        billSuggestions: bills,
        predictMerchant: this.accounts.merchantRelease?.predict,
        date,
        coverage: data.quality.coverage,
      });
    const calculated = calculate(date, billSuggestions);
    const inboxDate = sourceCutoff < today ? sourceCutoff : today;
    const inbox = () => {
      if (inboxDate < startDate) return [];
      const current =
        date === inboxDate ? calculated : calculate(inboxDate, suggestionsAt(inboxDate));
      return current.uncategorized.filter((item) => item.transaction.date! >= startDate);
    };
    const snapshotVersion = createHash('sha256')
      .update(
        JSON.stringify([
          budget.id,
          budget.revision,
          this.accounts.merchantRelease?.version ?? null,
          date,
          sourceCutoff,
          inboxDate,
          data.quality,
          data.transactions,
          billSuggestions,
          corrections
            .map((c) => [c.transactionId, c.revision])
            .sort((a, b) => String(a[0]).localeCompare(String(b[0]))),
        ]),
      )
      .digest('hex');
    return {
      budget,
      data,
      date,
      sourceCutoff,
      today,
      availableMonths,
      startMonth,
      currentMonth,
      calculated,
      inbox,
      suggestionsAt,
      corrections,
      snapshotVersion,
    };
  }
  async summary(ownerId: string, id: string, month?: string) {
    const {
      budget,
      data,
      date,
      sourceCutoff,
      today,
      availableMonths,
      startMonth,
      currentMonth,
      calculated: c,
      inbox,
      suggestionsAt,
      corrections,
      snapshotVersion,
    } = await this.view(ownerId, id, month);
    const prior = new Date(`${date.slice(0, 7)}-01T00:00:00Z`);
    prior.setUTCMonth(prior.getUTCMonth() - 1);
    const priorStart = prior.toISOString().slice(0, 10);
    prior.setUTCDate(Number(date.slice(8, 10)));
    const priorThrough = prior.toISOString().slice(0, 10);
    let spendingChange: {
      potId: string;
      differenceOere: number;
      currentThrough: string;
      priorThrough: string;
    } | null = null;
    if (
      data.quality.coverage.from &&
      data.quality.coverage.from <= priorStart &&
      sourceCutoff >= date &&
      priorThrough.slice(0, 7) === priorStart.slice(0, 7)
    ) {
      const previous = calculateLiveBudgetSnapshot({
        plan: budget.plan,
        accountId: budget.accountId,
        transactions: data.transactions,
        corrections,
        predictMerchant: this.accounts.merchantRelease?.predict,
        billSuggestions: suggestionsAt(priorThrough),
        date: priorThrough,
        coverage: data.quality.coverage,
      });
      for (const { potId, numbers } of c.pots) {
        const baseline = previous.pots.find((pot) => pot.potId === potId)?.numbers;
        if (!baseline || numbers.reviewAffectingCount || baseline.reviewAffectingCount) continue;
        const differenceOere = numbers.recordedSpendingOere - baseline.recordedSpendingOere;
        if (
          differenceOere &&
          Number.isSafeInteger(differenceOere) &&
          (!spendingChange || Math.abs(differenceOere) > Math.abs(spendingChange.differenceOere))
        )
          spendingChange = { potId, differenceOere, currentThrough: date, priorThrough };
      }
    }
    return SpendingSummarySchema.parse({
      budget,
      account: data.account,
      snapshotDate: date,
      sourceSnapshotDate: sourceCutoff,
      spendingChange,
      cashOutlook:
        date === today && today === sourceCutoff && data.account.updatedAt
          ? scheduledCashOutlook({
              date,
              accountId: budget.accountId,
              bookedBalanceOere:
                new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Copenhagen' }).format(
                  new Date(data.account.updatedAt),
                ) === date
                  ? data.account.bookedBalanceOere
                  : null,
              payments: data.payments,
            })
          : null,
      availableMonths,
      startMonth,
      currentMonth,
      uncategorizedCount: inbox().length,
      undatedReviewCount: c.activity.filter((item) => item.transaction.date === null).length,
      month: date.slice(0, 7),
      daysRemaining: remainingDays(date),
      mode: 'SOURCE_SNAPSHOT',
      snapshotVersion,
      quality: data.quality,
      defaultSpendingPotId: c.defaultSpendingPotId,
      retainedCorrectionCount: c.retainedCorrectionCount,
      reviewCount: c.reviewCount,
      overall: c.overall,
      pots: c.pots,
      fixedExpenses: c.fixedExpenses,
      recent: c.activity
        .filter(
          (a) =>
            a.transaction.date?.startsWith(date.slice(0, 7)) &&
            a.transaction.date <= date &&
            (a.kind === 'EXPENSE' || a.kind === 'REFUND' || a.needsReview),
        )
        .slice(0, 5),
    });
  }
  async reviewPurchase(
    ownerId: string,
    id: string,
    month: string,
    version: string,
    transactionId: string,
  ) {
    const view = await this.view(ownerId, id, month);
    if (view.snapshotVersion !== version)
      throw new AppError(409, 'SPENDING_CHANGED', 'Refresh spending before review.');
    const item = view.inbox().find((row) => row.transaction.id === transactionId);
    if (!item) throw notFound();
    return { item, plan: view.budget.plan };
  }
  async activity(ownerId: string, id: string, query: z.infer<typeof ActivityQuerySchema>) {
    const { calculated, budget, date, snapshotVersion, inbox } = await this.view(
      ownerId,
      id,
      query.month,
    );
    if (query.expectedSnapshotVersion && query.expectedSnapshotVersion !== snapshotVersion)
      throw new AppError(
        409,
        'SPENDING_CHANGED',
        'Spending inputs changed. Refresh spending and activity together.',
      );
    if (query.potId && !budget.plan.pots.some((p) => p.id === query.potId)) throw notFound();
    const items =
      query.review === 'uncategorized'
        ? inbox()
        : calculated.activity.filter(
            (a) =>
              (!query.potId || a.potId === query.potId) &&
              (query.review === 'undated'
                ? a.transaction.date === null
                : query.range === 'account' ||
                  !!a.transaction.date?.startsWith(query.month ?? date.slice(0, 7))),
          );
    return {
      budgetRevision: budget.revision,
      snapshotVersion,
      snapshotDate: date,
      items: items.slice(query.offset, query.offset + query.limit),
      page: {
        limit: query.limit,
        offset: query.offset,
        total: items.length,
        hasMore: query.offset + query.limit < items.length,
      },
    };
  }
  async transaction(ownerId: string, id: string, transactionId: string, month?: string) {
    const { calculated } = await this.view(ownerId, id, month);
    const found = calculated.activity.find((a) => a.transaction.id === transactionId);
    if (!found) throw notFound();
    return found;
  }
  async correct(
    ownerId: string,
    id: string,
    transactionId: string,
    input: z.infer<typeof CorrectTransactionSchema>,
  ) {
    const budget = await this.budgets.get(ownerId, id);
    if (input.expectedBudgetRevision !== budget.revision)
      throw new AppError(
        409,
        'PLAN_CHANGED',
        'The budget plan changed. Reload before correcting this transaction.',
      );
    const data = await this.accounts.snapshot(ownerId, budget.accountId);
    const tx = data.transactions.find((t) => t.id === transactionId);
    if (!tx) throw notFound();
    const d = input.decision;
    const target = budget.plan.pots.find((p) => p.id === d?.potId);
    if (
      d &&
      ((d.kind === 'EXPENSE' &&
        (tx.direction !== 'DEBIT' || !target || target.type === 'SAVINGS')) ||
        (d.kind === 'REFUND' &&
          (tx.direction !== 'CREDIT' || !target || target.type === 'SAVINGS')) ||
        (d.kind === 'CREDIT' && tx.direction !== 'CREDIT'))
    )
      throw new AppError(
        422,
        'INVALID_ASSIGNMENT',
        'The transaction direction or target pot is not eligible.',
      );
    try {
      const saved = await this.corrections.save({
        ownerId,
        budgetId: id,
        transactionId,
        sourceId: tx.sourceId,
        expectedRevision: input.expectedRevision,
        expectedBudgetRevision: input.expectedBudgetRevision,
        decision: input.decision,
        updatedAt: this.clock().toISOString(),
      });
      return TransactionCorrectionSchema.parse({
        transactionId: saved.transactionId,
        revision: saved.revision,
        decision: saved.decision,
        updatedAt: saved.updatedAt,
      });
    } catch (error) {
      if (error instanceof BudgetRevisionConflict)
        throw new AppError(
          409,
          'PLAN_CHANGED',
          'The budget plan changed. Reload before correcting this transaction.',
        );
      if (error instanceof CorrectionConflict)
        throw new AppError(
          409,
          'CORRECTION_CONFLICT',
          'This classification changed. Reload before trying again.',
        );
      throw error;
    }
  }
}
