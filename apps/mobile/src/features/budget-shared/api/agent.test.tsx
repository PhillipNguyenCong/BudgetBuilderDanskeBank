import { readAgentStream } from './agent';
const ids = { threadId: 'one', runId: 'two' };
const snapshot = {
  kind: 'category',
  source: 'LOCAL_AGENT',
  budgetId: 'saved',
  transactionId: 'one',
  snapshotVersion: 'a'.repeat(64),
  potId: 'food',
};
const steps = [
  { type: 'RUN_STARTED', ...ids },
  { type: 'STEP_STARTED', stepName: 'Categorizing purchases' },
  { type: 'STEP_FINISHED', stepName: 'Categorizing purchases' },
  { type: 'STATE_SNAPSHOT', snapshot },
];
function reader(events: unknown[]) {
  const text = events.map((event) => 'data: ' + JSON.stringify(event) + '\r\n\r\n').join('');
  const chunks = text.match(/[^]{1,13}/g) ?? [];
  return {
    async read() {
      const chunk = chunks.shift();
      return chunk
        ? { done: false, value: Uint8Array.from([...chunk].map((c) => c.charCodeAt(0))) }
        : { done: true };
    },
  };
}
it('US-04: handles fragmented AG-UI events and only accepts a finished run', async () => {
  const step = jest.fn();
  await expect(
    readAgentStream(reader([...steps, { type: 'RUN_FINISHED', ...ids }]), step),
  ).resolves.toEqual(snapshot);
  expect(step).toHaveBeenCalledWith('Categorizing purchases');
  await expect(readAgentStream(reader(steps), step)).rejects.toThrow();
  await expect(
    readAgentStream(reader([...steps, { type: 'RUN_FINISHED', ...ids, runId: 'different' }]), step),
  ).rejects.toThrow();
});
