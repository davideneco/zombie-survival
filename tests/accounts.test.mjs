import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { once } from 'node:events';

const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'zombie-accounts-'));
process.env.DATA_DIR = path.join(temporary, 'data');
process.env.DIST_DIR = path.join(temporary, 'dist');
process.env.AUTH_SECRET = 'test-only-secret-with-32-characters';
process.env.ALLOW_EPHEMERAL_ACCOUNTS = '1';
delete process.env.DATABASE_URL;
delete process.env.NEON_DATABASE_URL;
fs.mkdirSync(process.env.DIST_DIR);
fs.writeFileSync(path.join(process.env.DIST_DIR, 'index.html'), 'game-index');

const { createProductionServer } = await import('../server/prod.mjs');
const server = createProductionServer();
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const base = `http://127.0.0.1:${server.address().port}/api/account`;

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  fs.rmSync(temporary, { recursive: true, force: true });
});

async function api(route, { method = 'GET', token, body } = {}) {
  const response = await fetch(`${base}/${route}`, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, data: await response.json(), retryAfter: response.headers.get('retry-after') };
}

test('account password, session revocation, sync and rate-limit lifecycle', async () => {
  const weak = await api('register', { method: 'POST', body: { username: 'Alice', password: 'short' } });
  assert.equal(weak.status, 400);

  const registered = await api('register', { method: 'POST', body: { username: 'Alice', password: 'correct-horse-1' } });
  assert.equal(registered.status, 201);
  const oldToken = registered.data.token;
  assert.ok(oldToken);
  assert.equal((await api('me', { token: oldToken })).status, 200);

  const weakChange = await api('password', { method: 'POST', token: oldToken, body: { currentPassword: 'correct-horse-1', newPassword: 'short' } });
  assert.equal(weakChange.status, 400);
  const changed = await api('password', { method: 'POST', token: oldToken, body: { currentPassword: 'correct-horse-1', newPassword: 'new-correct-horse-2' } });
  assert.equal(changed.status, 200);
  const newToken = changed.data.token;
  assert.ok(newToken);
  assert.notEqual(newToken, oldToken);

  assert.equal((await api('me', { token: oldToken })).status, 401);
  assert.equal((await api('me', { token: newToken })).status, 200);
  assert.equal((await api('login', { method: 'POST', body: { username: 'Alice', password: 'correct-horse-1' } })).status, 401);
  assert.equal((await api('login', { method: 'POST', body: { username: 'Alice', password: 'new-correct-horse-2' } })).status, 200);

  const synced = await api('sync', { method: 'POST', token: newToken, body: { stats: { xp: 42 } } });
  assert.equal(synced.status, 200);
  assert.equal(synced.data.user.stats.xp, 42);

  let loginLimited = false;
  for (let i = 0; i < 12; i++) {
    const attempt = await api('login', { method: 'POST', body: { username: 'Nobody', password: 'wrong-password' } });
    if (attempt.status === 429) {
      loginLimited = true;
      assert.ok(Number(attempt.retryAfter) > 0);
      break;
    }
  }
  assert.equal(loginLimited, true);

  let registerLimited = false;
  for (let i = 0; i < 6; i++) {
    const attempt = await api('register', { method: 'POST', body: { username: `User${i}`, password: 'short' } });
    if (attempt.status === 429) {
      registerLimited = true;
      break;
    }
  }
  assert.equal(registerLimited, true);
  assert.equal((await api('me', { token: newToken })).status, 200);

  const stored = JSON.parse(fs.readFileSync(path.join(process.env.DATA_DIR, 'accounts.json'), 'utf8'));
  assert.equal(stored.users.alice.tokenVersion, 1);
  assert.equal(stored.users.alice.stats.xp, 42);
});
