import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

test('NFR-07: merchant evaluation reports repeatable held-out metrics without raw examples', () => {
  const command = fileURLToPath(
    new URL('../../../../scripts/evaluate-merchant-model.mts', import.meta.url),
  );
  const result = spawnSync(process.execPath, ['--import', 'tsx', command], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  const report = JSON.parse(result.stdout);
  assert.equal(report.split, 'leave-one-merchant-group-out');
  assert.equal(report.examples, report.merchants);
  assert.equal(report.lookup.misallocatedOere, 0);
  assert.equal(report.modelVersion, 'merchant-text-amount-nb-v2');
  assert.equal(report.examples, 24);
  assert.equal(report.candidate.misallocatedOere, 0);
  assert.equal(report.hybrid.misallocatedOere, 0);
  assert.equal(report.hybrid.reviewedCount, 8);
  assert.ok(report.hybrid.reviewRate < report.lookup.reviewRate);
  assert.doesNotMatch(result.stdout, /Netto|Matas|Dagligvarer/);
});
