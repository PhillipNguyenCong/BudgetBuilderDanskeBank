import {
  AgentEventSchema,
  IdSchema,
  type AgentStep,
  type BudgetSuggestion,
  type CategorySuggestion,
} from '@budget-builder/contracts';

export async function readAgentStream(
  reader: { read: () => Promise<{ done: boolean; value?: Uint8Array }> },
  onStep: (step: AgentStep) => void,
) {
  let pending = '';
  let run: { threadId: string; runId: string } | undefined;
  let snapshot: BudgetSuggestion | CategorySuggestion | undefined;
  let step: AgentStep | undefined;
  const decoder = new TextDecoder();
  for (;;) {
    const chunk = await reader.read();
    if (chunk.done) throw new Error('Analysis interrupted');
    pending += decoder.decode(chunk.value, { stream: true });
    if (pending.length > 4_000_000) throw new Error('Analysis too large');
    let end;
    while ((end = pending.indexOf('\n')) !== -1) {
      const line = pending.slice(0, end).trimEnd();
      pending = pending.slice(end + 1);
      if (!line || line.startsWith(':')) continue;
      if (!line.startsWith('data:')) throw new Error('Unexpected stream');
      const event = AgentEventSchema.parse(JSON.parse(line.slice(5)));
      if (event.type === 'RUN_STARTED' && !run) {
        run = event;
        continue;
      }
      if (!run) throw new Error('Missing start');
      if (event.type === 'STEP_STARTED' && !step && !snapshot) {
        step = event.stepName;
        onStep(step);
        continue;
      }
      if (event.type === 'STEP_FINISHED' && step === event.stepName) {
        step = undefined;
        continue;
      }
      if (event.type === 'STATE_SNAPSHOT' && !step && !snapshot) {
        snapshot = event.snapshot;
        continue;
      }
      if (
        event.type === 'RUN_FINISHED' &&
        snapshot &&
        event.runId === run.runId &&
        event.threadId === run.threadId
      )
        return snapshot;
      throw new Error('Invalid analysis');
    }
  }
}

async function run(
  path: string,
  body: object,
  signal: AbortSignal,
  onStep: (step: AgentStep) => void,
) {
  const base = process.env.EXPO_PUBLIC_API_URL;
  if (!base || signal.aborted) throw new Error('Analysis unavailable');
  const controller = new AbortController();
  const cancel = () => controller.abort();
  signal.addEventListener('abort', cancel, { once: true });
  const timer = setTimeout(cancel, 45000);
  try {
    const { fetch } = await import('expo/fetch');
    const response = await fetch(base.replace(/\/$/, '') + '/api/v1/' + path, {
      method: 'POST',
      headers: { Accept: 'text/event-stream', 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!response.ok || !response.body) throw new Error('Analysis unavailable');
    const reader = response.body.getReader();
    try {
      return await readAgentStream(reader, onStep);
    } finally {
      reader.releaseLock();
    }
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', cancel);
    cancel();
  }
}
export async function suggestBudget(
  id: string,
  signal: AbortSignal,
  onStep: (step: AgentStep) => void,
) {
  const result = await run(
    'accounts/' + encodeURIComponent(IdSchema.parse(id)) + '/budget-suggestions',
    {},
    signal,
    onStep,
  );
  if (result.kind !== 'budget' || result.evidence.accountId !== id)
    throw new Error('Account changed');
  return result;
}
export async function suggestCategory(
  id: string,
  transactionId: string,
  month: string,
  expectedSnapshotVersion: string,
  signal: AbortSignal,
) {
  const result = await run(
    'budgets/' + encodeURIComponent(IdSchema.parse(id)) + '/category-suggestions',
    { transactionId, month, expectedSnapshotVersion },
    signal,
    () => {},
  );
  if (
    result.kind !== 'category' ||
    result.budgetId !== id ||
    result.transactionId !== transactionId ||
    result.snapshotVersion !== expectedSnapshotVersion
  )
    throw new Error('Transaction changed');
  return result;
}
