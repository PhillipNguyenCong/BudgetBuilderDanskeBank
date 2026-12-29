import { ErrorSchema } from '@budget-builder/contracts';

export class ApiError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status?: number,
    public readonly outcomeUnknown = false,
  ) {
    super(message);
  }
}
const safeMessages: Record<string, string> = {
  MISSING_ESSENTIALS:
    'Bills use at least half your income. Open Auto Budget and enter groceries and transport under Monthly estimates. Enter 0 only if you have no costs.',
  ESSENTIALS_EXCEED_INCOME:
    'Your monthly essentials exceed income. Review income, bills, groceries and transport. Your draft is unchanged.',
  NO_RELIABLE_INCOME: 'No reliable income was found. Enter your income in manual setup.',
  BILLS_EXCEED_INCOME: 'Confirmed bills exceed income. Review them in manual setup.',
  SPENDING_CHANGED: 'Spending inputs changed. Refresh spending and activity together.',
  ACCOUNT_IN_USE: 'This account already has a budget. Your draft has not replaced it.',
  OVER_ALLOCATED: 'Allocations exceed income. Review your amounts before trying again.',
  AMOUNT_OVERFLOW: 'The combined amounts are too large.',
  VALIDATION_ERROR: 'Some budget details are invalid. Review your inputs.',
  NOT_FOUND: 'This account or budget is no longer available.',
  BANK_DATA_UNAVAILABLE: 'Bank data is temporarily unavailable. Please try again later.',
  CORRECTION_CONFLICT:
    'This classification changed. Reload the latest classification before saving again.',
  PLAN_CHANGED: 'The budget plan changed. Reload the latest data before saving again.',
  REVISION_CONFLICT: 'This budget changed while you were editing. Check the latest saved plan.',
  INVALID_ASSIGNMENT: 'Choose an eligible pot for this transaction direction.',
};
const unconfirmed = (resourceLabel = 'budget') =>
  new ApiError(
    'SAVE_UNCONFIRMED',
    resourceLabel === 'budget'
      ? 'We could not confirm whether your budget was saved. Check saved budgets before trying again.'
      : 'We could not confirm whether your transaction correction was saved. Reload the latest classification before trying again.',
    undefined,
    true,
  );

// Public URL only. Never put credentials in EXPO_PUBLIC_* variables.
export async function requestJson<T>(
  path: string,
  schema: { parse(value: unknown): T },
  signal?: AbortSignal,
  baseUrl = process.env.EXPO_PUBLIC_API_URL,
  options?:
    | {
        method: 'POST' | 'PUT';
        body: unknown;
        resourceLabel?: string;
        timeoutMs?: number;
        readOnly?: true;
      }
    | { method: 'DELETE' },
): Promise<T> {
  if (!baseUrl)
    throw new Error(
      'The demo connection is not configured. Set EXPO_PUBLIC_API_URL and restart Expo.',
    );
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal?.aborted) abort();
  signal?.addEventListener('abort', abort, { once: true });
  const timer = setTimeout(
    abort,
    options && 'timeoutMs' in options ? (options.timeoutMs ?? 10000) : 10000,
  );
  const postBody = options?.method !== 'DELETE' ? options : undefined;
  const write = postBody?.readOnly ? undefined : postBody;
  try {
    let response: Response;
    try {
      response = await fetch(baseUrl.replace(/\/$/, '') + path, {
        headers: {
          Accept: 'application/json',
          ...(postBody ? { 'Content-Type': 'application/json' } : {}),
        },
        ...(options ? { method: options.method } : {}),
        ...(postBody ? { body: JSON.stringify(postBody.body) } : {}),
        signal: controller.signal,
      });
    } catch {
      if (write) throw unconfirmed(write.resourceLabel);
      throw new Error(
        'Cannot connect to the demo backend. Check your Wi-Fi connection and try again.',
      );
    }
    if (!response.ok) {
      let code = response.status === 503 ? 'BANK_DATA_UNAVAILABLE' : 'REQUEST_FAILED';
      try {
        const parsed = ErrorSchema.safeParse(await response.json());
        if (parsed.success && safeMessages[parsed.data.error.code]) code = parsed.data.error.code;
      } catch {
        /* Error bodies are optional and never displayed verbatim. */
      }
      if (write && response.status >= 500 && response.status !== 503)
        throw unconfirmed(write.resourceLabel);
      throw new ApiError(
        code,
        safeMessages[code] ??
          (write
            ? 'Could not save the budget. Your inputs are still here. Please try again.'
            : 'Could not load your account data. Please try again.'),
        response.status,
      );
    }
    try {
      return schema.parse(response.status === 204 ? undefined : await response.json());
    } catch {
      if (write) throw unconfirmed(write.resourceLabel);
      throw new Error('The backend returned an unexpected response. Please try again.');
    }
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}
