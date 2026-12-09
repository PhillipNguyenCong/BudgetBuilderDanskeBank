import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { DemoTimelineSchema } from '@budget-builder/contracts';
import { ApiError, requestJson } from '../../../lib/api';
import { DemoSettings } from './DemoSettings';

jest.mock('../../../lib/api', () => ({
  ...jest.requireActual('../../../lib/api'),
  requestJson: jest.fn(),
}));

const request = jest.mocked(requestJson);
const initial = { date: '2026-12-01', delayed: false, canAdvance: true };

beforeEach(() => request.mockReset());

it('loads the demo timeline and prevents advancing past the final day', async () => {
  request.mockResolvedValueOnce(initial).mockResolvedValueOnce({
    date: '2026-12-31',
    delayed: false,
    canAdvance: false,
  });
  await render(<DemoSettings />);
  expect(await screen.findByText('Demo date 2026-12-01')).toBeVisible();

  await fireEvent.press(screen.getByRole('button', { name: 'Next day' }));
  expect(await screen.findByText('Demo date 2026-12-31')).toBeVisible();
  expect(screen.getByRole('button', { name: 'Next day' })).toBeDisabled();
  expect(request).toHaveBeenLastCalledWith(
    '/api/v1/demo/timeline',
    DemoTimelineSchema,
    undefined,
    undefined,
    { method: 'POST', body: { action: 'next' }, resourceLabel: 'demo timeline' },
  );
});

it('shows delayed data, then hides controls when the reset outcome is uncertain', async () => {
  request
    .mockResolvedValueOnce(initial)
    .mockResolvedValueOnce({ ...initial, delayed: true })
    .mockRejectedValueOnce(new Error('Connection lost'));
  await render(<DemoSettings />);

  await fireEvent.press(
    await screen.findByRole('button', { name: 'Simulate delayed account data' }),
  );
  expect(await screen.findByText('Account data stops on 30 November.')).toBeVisible();
  expect(screen.getByRole('button', { name: 'Restore current account data' })).toBeVisible();
  await fireEvent.press(screen.getByRole('button', { name: 'Reset demo date' }));
  expect(await screen.findByText(/Could not confirm the change/)).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Reset demo date' })).toBeNull();
  expect(request.mock.lastCall?.[4]).toMatchObject({ body: { action: 'reset' } });
});

it.each([
  [new ApiError('NOT_FOUND', 'Missing', 404), /requires the built-in synthetic account/],
  [new Error('Offline'), /Could not load the demo date/],
])('explains why the timeline is unavailable after %s', async (failure, message) => {
  request.mockRejectedValueOnce(failure);
  await render(<DemoSettings />);
  expect(await screen.findByText(message)).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Next day' })).toBeNull();
});

it('aborts the initial timeline request when the screen closes', async () => {
  let reject!: (error: Error) => void;
  request.mockReturnValueOnce(new Promise((_, rejectRequest) => (reject = rejectRequest)));
  const view = await render(<DemoSettings />);
  expect(screen.getByText('Loading demo date…')).toBeVisible();

  const signal = request.mock.lastCall?.[2];
  await view.unmount();
  expect(signal?.aborted).toBe(true);
  await act(() => reject(new Error('Aborted')));
});
