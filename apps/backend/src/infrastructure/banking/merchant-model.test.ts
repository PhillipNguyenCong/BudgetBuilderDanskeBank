import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { AccountService } from '../../features/accounts/service.js';
import { JsonBankDataProvider } from './json-bank-data-provider.js';
import { loadMerchantRelease } from './merchant-model.js';

test('US-04: backend loads a passing exported model and rejects a failed evaluation', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'merchant-release-'));
  const modelPath = join(directory, 'release.json');
  try {
    const script = fileURLToPath(
      new URL('../../../../../scripts/evaluate-merchant-model.mts', import.meta.url),
    );
    const run = spawnSync(
      process.execPath,
      ['--import', 'tsx', script, '--export-model', modelPath],
      {
        encoding: 'utf8',
      },
    );
    assert.equal(run.status, 0, run.stderr);
    const release = JSON.parse(readFileSync(modelPath, 'utf8'));
    const loaded = loadMerchantRelease(modelPath);
    assert.match(loaded.version, /^[a-f0-9]{64}$/);
    assert.equal(
      loaded.predict({ merchant: 'Test Market', text: 'Test Market Dagligvarer', oere: 4200 }),
      'GROCERIES',
    );
    const bank = new JsonBankDataProvider({
      ownerId: 'owner',
      load: async () => ({
        meta: {
          generatedAt: '2026-09-01T10:00:00Z',
          period: { from: '2026-07-01', to: '2026-08-31' },
        },
        account: { id: 'demo-account', currency: 'DKK' },
        transactions: {
          items: ['2026-07-05', '2026-08-25'].map((bookedOn) => ({
            id: bookedOn,
            bookedOn,
            direction: 'DEBIT',
            status: 'BOOKED',
            originalTransactionText: 'Test Market Dagligvarer',
            counterpartyName: 'Test Market',
            amount: { value: -42, currency: 'DKK' },
          })),
        },
      }),
    });
    const lookup = await new AccountService(bank).billSuggestions('owner', 'demo-account');
    const hybrid = await new AccountService(bank, loaded).billSuggestions('owner', 'demo-account');
    assert.equal(lookup.spendingHistory?.requiresReview, true);
    assert.equal(hybrid.spendingHistory?.groceriesOere, 4200);
    assert.equal(hybrid.spendingHistory?.reviewCount, 0);
    const knownPath = join(directory, 'known.json');
    const knownRun = spawnSync(
      process.execPath,
      [
        '--import',
        'tsx',
        script,
        fileURLToPath(new URL('../../../../../merchant-examples.json', import.meta.url)),
        '--known-merchants-only',
        '--export-model',
        knownPath,
      ],
      { encoding: 'utf8' },
    );
    assert.equal(knownRun.status, 0, knownRun.stderr);
    const known = loadMerchantRelease(knownPath);
    assert.equal(
      known.predict({ merchant: 'Proshop', text: 'CARD PROSHOP 873', oere: 7400 }),
      'FUN',
    );
    assert.equal(
      known.predict({ merchant: 'Unseen Merchant', text: 'CARD PROSHOP 873', oere: 7400 }),
      null,
    );
    writeFileSync(modelPath, JSON.stringify({ ...release, improved: false }));
    assert.throws(() => loadMerchantRelease(modelPath), /passing evaluation/);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
