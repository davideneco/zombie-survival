import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';
import WebSocket from 'ws';
import { attachMultiplayer } from '../server/rooms.mjs';

function inbox(ws) {
  const messages = [];
  const waiters = [];
  ws.on('message', (raw) => {
    const message = JSON.parse(raw.toString());
    const waiter = waiters.shift();
    if (waiter) waiter(message);
    else messages.push(message);
  });
  return () => {
    if (messages.length) return Promise.resolve(messages.shift());
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Timed out waiting for WebSocket message')), 2000);
      waiters.push((message) => { clearTimeout(timer); resolve(message); });
    });
  };
}

test('relay drops unauthorized and malformed messages without dropping valid traffic', async (t) => {
  const server = http.createServer();
  attachMultiplayer(server);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const url = `ws://127.0.0.1:${server.address().port}/mp`;
  const host = new WebSocket(url);
  const client = new WebSocket(url);
  const hostNext = inbox(host);
  const clientNext = inbox(client);
  t.after(async () => {
    host.terminate();
    client.terminate();
    await new Promise((resolve) => server.close(resolve));
  });
  await Promise.all([once(host, 'open'), once(client, 'open')]);

  host.send(JSON.stringify({ t: 'create', name: 'Host', slot: 0 }));
  const hosted = await hostNext();
  assert.equal(hosted.t, 'joined');
  const code = hosted.code;

  client.send(JSON.stringify({ t: 'join', name: 'Client', code, slot: 1 }));
  assert.equal((await clientNext()).t, 'joined');
  assert.equal((await hostNext()).t, 'peer');

  client.send(JSON.stringify({ t: 'round_start', r: 99 }));
  client.send(JSON.stringify({ t: 'p_state', x: 1, y: 0, z: 2, yaw: 0, pitch: 0, hp: 100, downed: false, dead: false, pts: 500, kills: 0, hs: 0, downs: 0, revs: 0, ping: 20, w: 'pistol', pap: 0, att: [], nvg: 0, rl: 0, ads: 0, cr: 0, vt: 0, fh: 0, bo: 0, rvl: 0 }));
  const state = await hostNext();
  assert.equal(state.t, 'p_state');
  assert.equal(state.r, undefined);

  client.send(JSON.stringify({ t: 'p_shot', origin: null, end: null, w: 'rifle' }));
  client.send(JSON.stringify({ t: 'chat', text: 'still connected' }));
  assert.equal((await hostNext()).t, 'chat');
  assert.equal((await clientNext()).t, 'chat');

  host.send(JSON.stringify({ t: 'round_start', r: 2, toSpawn: 7 }));
  assert.equal((await clientNext()).t, 'round_start');

  client.send(JSON.stringify({ t: 'hurt', amount: 1000 }));
  host.send(JSON.stringify({ t: 'nade', o: { x: 0, y: 1, z: 0 }, v: { x: 1, y: 0, z: 0 } }));
  assert.equal((await clientNext()).t, 'nade');
});
