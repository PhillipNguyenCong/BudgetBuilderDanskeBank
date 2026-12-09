import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const entry = fileURLToPath(new URL('./openapi.ts', import.meta.url));
const repository = fileURLToPath(new URL('../../../', import.meta.url));

test('NFR-07: generated API artifacts match the published contracts and detect drift', (t) => {
  const workspace = mkdtempSync(join(tmpdir(), 'budget-openapi-'));
  t.after(() => rmSync(workspace, { recursive: true, force: true }));
  mkdirSync(join(workspace, 'docs/examples'), { recursive: true });

  const run = (...args: string[]) =>
    spawnSync(process.execPath, ['--import', require.resolve('tsx'), entry, ...args], {
      cwd: workspace,
      encoding: 'utf8',
      timeout: 5000,
      env: {
        ...process.env,
        ...(process.env.TSX_TSCONFIG_PATH && {
          TSX_TSCONFIG_PATH: resolve(process.env.TSX_TSCONFIG_PATH),
        }),
      },
    });

  const generated = run();
  assert.equal(generated.status, 0, generated.stderr);
  for (const artifact of [
    'docs/openapi.json',
    'docs/examples/user-profile-response.json',
    'docs/examples/create-budget.json',
    'docs/examples/budget-response.json',
  ]) {
    assert.equal(
      readFileSync(join(workspace, artifact), 'utf8'),
      readFileSync(join(repository, artifact), 'utf8'),
    );
  }

  const verified = run('--check');
  assert.equal(verified.status, 0, verified.stderr);

  writeFileSync(join(workspace, 'docs/openapi.json'), '{}\n');
  const stale = run('--check');
  assert.equal(stale.status, 1);
  assert.match(stale.stderr, /Generated API artifact is stale: docs\/openapi\.json/);
  assert.equal(readFileSync(join(workspace, 'docs/openapi.json'), 'utf8'), '{}\n');
});
