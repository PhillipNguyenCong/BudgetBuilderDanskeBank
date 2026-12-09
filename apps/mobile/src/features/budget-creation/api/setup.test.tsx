import { userProfileExample } from '@budget-builder/contracts';
import { spendingSummary } from '../../../tests/spendingFixtures';
import { loadAccountSelection } from '../../account-selection/api';
import { loadBudgetSetup } from './setup';

jest.mock('../../account-selection/api', () => ({ loadAccountSelection: jest.fn() }));

const lookup = jest.mocked(loadAccountSelection);

function selection() {
  const { account, quality } = spendingSummary();
  return { user: userProfileExample, accounts: { items: [account], quality }, usedAccountIds: [] };
}

beforeEach(() => lookup.mockReset());

it('FR-01: loads an available DKK account, its data quality and the request signal', async () => {
  const data = selection();
  const account = data.accounts.items[0]!;
  const signal = new AbortController().signal;
  lookup.mockResolvedValue(data);

  await expect(loadBudgetSetup(account.id, signal)).resolves.toEqual({
    account,
    quality: data.accounts.quality,
  });
  expect(lookup).toHaveBeenCalledWith(signal);
});

it('FR-01: requires an account selection before making a request', async () => {
  await expect(loadBudgetSetup(' ')).rejects.toThrow('Select an account');
  expect(lookup).not.toHaveBeenCalled();
});

it('FR-01: rejects unavailable, already linked and unsupported currency accounts', async () => {
  const data = selection();
  const account = data.accounts.items[0]!;
  lookup.mockResolvedValueOnce(data);
  await expect(loadBudgetSetup('missing')).rejects.toThrow('This account is not available');

  lookup.mockResolvedValueOnce({ ...data, usedAccountIds: [account.id] });
  await expect(loadBudgetSetup(account.id)).rejects.toThrow('This account already has a budget');

  lookup.mockResolvedValueOnce({
    ...data,
    accounts: { ...data.accounts, items: [{ ...account, currency: 'EUR' }] },
  });
  await expect(loadBudgetSetup(account.id)).rejects.toThrow('Only DKK accounts are supported');
});
