import { existsSync, globSync, mkdirSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
function tests(path) {
  return readdirSync(path, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? tests(`${path}/${e.name}`)
      : e.name.endsWith('.test.ts')
        ? [`${path}/${e.name}`]
        : [],
  );
}
process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const sourceRoots = ['packages/contracts/src', 'packages/budget-core/src', 'apps/backend/src'];
const files = sourceRoots.flatMap(tests);
const coverage = process.argv.includes('--coverage');
const report = 'coverage/node/lcov.info';
const coverageExcludes = [
  '**/*.test.ts',
  '**/*.d.ts',
  // This module only declares the provider interface and emits no executable code.
  'apps/backend/src/infrastructure/banking/bank-data-provider.ts',
];
const coverageArgs = coverage
  ? [
      '--experimental-test-coverage',
      '--test-coverage-lines=100',
      '--test-coverage-branches=100',
      '--test-coverage-functions=100',
      ...sourceRoots.map((root) => `--test-coverage-include=${root}/**/*.ts`),
      ...coverageExcludes.map((pattern) => `--test-coverage-exclude=${pattern}`),
      '--test-reporter=spec',
      '--test-reporter-destination=stdout',
      '--test-reporter=lcov',
      `--test-reporter-destination=${report}`,
    ]
  : [];
if (coverage) {
  mkdirSync('coverage/node', { recursive: true });
  rmSync(report, { force: true });
}
const result = spawnSync(
  process.execPath,
  ['--import', 'tsx', '--test', '--test-concurrency=1', ...coverageArgs, ...files],
  {
    stdio: 'inherit',
    env: {
      ...process.env,
      ...(coverage && { TSX_TSCONFIG_PATH: 'scripts/tsconfig.coverage.json' }),
      NODE_ENV: 'test',
      BUDGET_STORAGE: 'memory',
      BANK_DATA_FILE: '',
      DATABASE_URL: '',
      VERCEL: '',
    },
  },
);
let status = result.status ?? 1;
if (coverage && existsSync(report)) {
  // Node only reports loaded modules. Check the source inventory as well.
  const covered = new Set(
    [...readFileSync(report, 'utf8').matchAll(/^SF:(.+)$/gm)].map(([, file]) =>
      relative(process.cwd(), file),
    ),
  );
  const missing = sourceRoots
    .flatMap((root) => globSync(`${root}/**/*.ts`, { exclude: coverageExcludes }))
    .filter((file) => !covered.has(file));
  if (missing.length) {
    console.error(`Source files missing from Node coverage:\n${missing.join('\n')}`);
    status = 1;
  }
} else if (coverage) {
  console.error('Node coverage report was not generated.');
  status = 1;
}
process.exit(status);
