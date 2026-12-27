import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { once } from 'node:events';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'zombie-prod-'));
const dist = path.join(temporary, 'dist');
fs.mkdirSync(dist);
fs.writeFileSync(path.join(dist, 'index.html'), 'game-index');
fs.mkdirSync(path.join(temporary, 'dist-secret'));
fs.writeFileSync(path.join(temporary, 'dist-secret', 'secret.txt'), 'do-not-serve');
process.env.DIST_DIR = dist;
process.env.DATA_DIR = path.join(temporary, 'data');
process.env.AUTH_SECRET = 'test-only-secret-with-32-characters';
process.env.ALLOW_EPHEMERAL_ACCOUNTS = '1';
delete process.env.DATABASE_URL;
delete process.env.NEON_DATABASE_URL;

const { createProductionServer } = await import('../server/prod.mjs');
const { ensurePersistentAccountStorage } = await import('../server/accounts.mjs');
const server = createProductionServer();
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const port = server.address().port;
const base = `http://127.0.0.1:${port}`;

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  fs.rmSync(temporary, { recursive: true, force: true });
});

function rawRequest(requestPath) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path: requestPath, method: 'GET' }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => { body += chunk; });
      res.on('end', () => resolve({ status: res.statusCode, body }));
    });
    req.on('error', reject);
    req.end();
  });
}

test('production server serves the SPA and static files', async () => {
  const index = await fetch(`${base}/`);
  assert.equal(index.status, 200);
  assert.equal(await index.text(), 'game-index');
  const fallback = await fetch(`${base}/missing-route`);
  assert.equal(fallback.status, 200);
  assert.equal(await fallback.text(), 'game-index');
});

test('malformed URL encoding returns 400 and does not crash the server', async () => {
  const malformed = await rawRequest('/%E0%A4%A');
  assert.equal(malformed.status, 400);
  const nullByte = await rawRequest('/%00');
  assert.equal(nullByte.status, 400);
  const alive = await fetch(`${base}/`);
  assert.equal(alive.status, 200);
});

test('static paths cannot escape DIST_DIR or abuse a shared path prefix', async () => {
  const traversal = await rawRequest('/..%2fdist-secret%2fsecret.txt');
  assert.equal(traversal.status, 403);
  assert.doesNotMatch(traversal.body, /do-not-serve/);
  const alive = await fetch(`${base}/`);
  assert.equal(alive.status, 200);
});

test('persistence preflight rejects a missing database', async () => {
  assert.equal(await ensurePersistentAccountStorage(), false);
});

test('production refuses to start with ephemeral accounts unless explicitly allowed', () => {
  const env = { ...process.env, PORT: '0', HOST: '127.0.0.1' };
  delete env.DATABASE_URL;
  delete env.NEON_DATABASE_URL;
  delete env.ALLOW_EPHEMERAL_ACCOUNTS;
  const result = spawnSync(process.execPath, ['server/prod.mjs'], { cwd: ROOT, env, encoding: 'utf8', timeout: 5000 });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /DATABASE_URL is required in production/);
});
