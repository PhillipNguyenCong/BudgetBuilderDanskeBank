import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createDatabase } from './client.js';

test('missing database configuration fails with a safe message', () => {
  assert.throws(() => createDatabase(undefined), { message: 'DATABASE_URL is required.' });
  assert.throws(() => createDatabase(''), { message: 'DATABASE_URL is required.' });
});

test('malformed database configuration is rejected without echoing it', () => {
  const secret = 'not-a-postgres-url-with-secret';
  assert.throws(() => createDatabase(secret), {
    message: 'DATABASE_URL must be a valid PostgreSQL connection string.',
  });
});

test('URL validation rejects unsupported protocols and missing connection fields', () => {
  for (const url of [
    'https://demo@localhost/test',
    'postgres:///test',
    'postgres://localhost/test',
    'postgres://demo@localhost/',
  ]) {
    assert.throws(() => createDatabase(url), {
      message: 'DATABASE_URL must be a valid PostgreSQL connection string.',
    });
  }
});

test('valid PostgreSQL URLs initialize a client without connecting to the database', () => {
  const url = 'postgresql://demo:synthetic@localhost/test';
  assert.equal(typeof createDatabase(url).execute, 'function');
  assert.equal(typeof createDatabase(url, new AbortController().signal).execute, 'function');
});
