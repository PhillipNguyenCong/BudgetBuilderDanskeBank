import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const entry = fileURLToPath(new URL('./server.ts', import.meta.url));

test('startup rejects invalid ports and hostnames', () => {
  for (const [port, host, expected] of [
    ['0', '127.0.0.1', /PORT must be an integer/],
    ['65536', '127.0.0.1', /PORT must be an integer/],
    ['3000.5', '127.0.0.1', /PORT must be an integer/],
    [undefined, '192.0.2.1', /HOST must be a loopback address/],
  ] as const) {
    const env: NodeJS.ProcessEnv = { ...process.env, HOST: host };
    if (port === undefined) delete env.PORT;
    else env.PORT = port;
    const result = spawnSync(process.execPath, ['--import', 'tsx', entry], {
      encoding: 'utf8',
      env,
      timeout: 5000,
    });
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stderr, expected);
  }
});

test('serves health on loopback and exits cleanly on SIGTERM', { timeout: 10000 }, async (t) => {
  const host = '127.0.0.1';
  const portProbe = createServer().listen(0, host);
  await once(portProbe, 'listening');
  const address = portProbe.address();
  await new Promise<void>((resolve, reject) =>
    portProbe.close((error) => (error ? reject(error) : resolve())),
  );
  assert.ok(address && typeof address !== 'string');

  const origin = `http://${host}:${address.port}`;
  const env: NodeJS.ProcessEnv = { ...process.env, PORT: String(address.port) };
  delete env.HOST;
  const server = spawn(process.execPath, ['--import', 'tsx', entry], {
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const closed = once(server, 'close');
  t.after(async () => {
    server.kill('SIGKILL');
    await closed;
  });
  let diagnostics = '';
  server.stderr.setEncoding('utf8').on('data', (data: string) => (diagnostics += data));
  const ready = (async () => {
    let stdout = '';
    for await (const chunk of server.stdout
      .setEncoding('utf8')
      .iterator({ destroyOnReturn: false })) {
      stdout += chunk;
      if (stdout.includes(`Backend listening at ${origin}`)) return true;
    }
    return false;
  })();
  assert.ok(await ready, diagnostics);
  const response = await fetch(`${origin}/health`, { signal: AbortSignal.timeout(3000) });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: 'ok', service: 'budget-builder-backend' });

  server.kill('SIGTERM');
  assert.deepEqual(await closed, [0, null], diagnostics);
});
