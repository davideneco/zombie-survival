import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MESSAGE_TYPES, validateMessage } from '../server/protocol.mjs';

const playerState = () => ({
  t: 'p_state', x: 1, y: 0, z: 2, yaw: 0, pitch: 0, hp: 100,
  downed: false, dead: false, pts: 500, kills: 0, hs: 0, downs: 0,
  revs: 0, ping: 20, w: 'pistol', pap: 0, att: [], nvg: 0, rl: 0,
  ads: 0, cr: 0, vt: 0, fh: 0, bo: 0, rvl: 0, mc: 0, rv: null,
});

test('lobby and legitimate player messages are accepted', () => {
  assert.equal(validateMessage({ t: 'create', name: 'Alice', slot: 0, v: 'v1', map: 'strasbourg' }), true);
  assert.equal(validateMessage({ t: 'join', name: 'Bob', code: 'ABCD', slot: 1 }), true);
  assert.equal(validateMessage(playerState(), { joined: true }), true);
  assert.equal(validateMessage(playerState(), { isHost: true, joined: true }), true);
  assert.equal(validateMessage({ t: 'chat', text: 'Bonjour' }, { joined: true }), true);
});

test('messages are rejected before joining and unknown or server-only types are rejected', () => {
  assert.equal(validateMessage(playerState()), false);
  assert.equal(validateMessage({ t: 'unknown' }, { joined: true }), false);
  assert.equal(validateMessage({ t: 'joined', id: 2 }, { joined: true }), false);
  assert.equal(validateMessage({ t: 'peer', id: 2 }, { joined: true }), false);
});

test('host-only events cannot be sent by clients and client requests cannot be spoofed by the host', () => {
  assert.equal(validateMessage({ t: 'round_start', r: 2 }, { joined: true }), false);
  assert.equal(validateMessage({ t: 'round_start', r: 2 }, { isHost: true, joined: true }), true);
  assert.equal(validateMessage({ t: 'sync' }, { joined: true }), false);
  assert.equal(validateMessage({ t: 'hurt', amount: 10 }, { joined: true }), false);
  assert.equal(validateMessage({ t: 'heli_escape', k: 1 }, { joined: true }), false);
  assert.equal(validateMessage({ t: 'heli_escape', k: 1 }, { isHost: true, joined: true }), true);
  assert.equal(validateMessage({ t: 'z_hit', zid: 1, head: false, dmg: 10, mult: 1, pt: { x: 0, y: 0, z: 0 } }, { isHost: true, joined: true }), false);
});

test('malformed gameplay payloads are rejected', () => {
  assert.equal(validateMessage({ t: 'p_shot', origin: null, end: null, w: 'rifle' }, { joined: true }), false);
  assert.equal(validateMessage({ t: 'p_shot', origin: { x: 0, y: 0, z: 0 }, end: { x: 1, y: 1 }, w: 'rifle' }, { joined: true }), false);
  assert.equal(validateMessage({ ...playerState(), x: '<img src=x>' }, { joined: true }), false);
  assert.equal(validateMessage({ ...playerState(), att: '<img src=x>' }, { joined: true }), false);
  assert.equal(validateMessage({ t: 'door_open', id: '<img src=x>' }, { joined: true }), false);
  assert.equal(validateMessage({ t: 'nade', o: { x: 0, y: 0, z: 0 }, v: { x: NaN, y: 0, z: 0 } }, { joined: true }), false);
});

test('sender identity and dangerous object keys cannot be injected', () => {
  assert.equal(validateMessage({ t: 'chat', text: 'hello', from: 99 }, { joined: true }), false);
  const polluted = JSON.parse('{"t":"chat","text":"hello","__proto__":{"polluted":true}}');
  assert.equal(validateMessage(polluted, { joined: true }), false);
  assert.equal(validateMessage({ t: 'chat', text: 'hello', nested: { constructor: true } }, { joined: true }), false);
});

test('valid bidirectional events remain available to hosts and clients', () => {
  const shot = { t: 'p_shot', origin: { x: 0, y: 1, z: 0 }, end: { x: 1, y: 1, z: 0 }, w: 'rifle', tc: 0xffdd88 };
  const state = { t: 'v_state', id: 1, x: 0, y: 0, z: 0, yaw: 0, spd: 0, st: 0, ln: 0, fu: 50 };
  assert.equal(validateMessage(shot, { joined: true }), true);
  assert.equal(validateMessage(shot, { isHost: true, joined: true }), true);
  assert.equal(validateMessage(state, { joined: true }), true);
  assert.equal(validateMessage(state, { isHost: true, joined: true }), true);
  assert.equal(validateMessage({ t: 'door_open', id: 2 }, { joined: true }), true);
});

test('every literal message type used by the game is in the relay allowlist', () => {
  const root = fileURLToPath(new URL('../src/', import.meta.url));
  const files = [];
  const walk = (directory) => {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const file = path.join(directory, entry.name);
      if (entry.isDirectory()) walk(file);
      else if (file.endsWith('.js')) files.push(file);
    }
  };
  walk(root);
  for (const file of files) {
    const source = fs.readFileSync(file, 'utf8');
    for (const match of source.matchAll(/\bt:\s*['"]([a-z][a-z0-9_]*)['"]/g)) {
      assert.equal(MESSAGE_TYPES.has(match[1]), true, `${path.relative(root, file)} uses unregistered type ${match[1]}`);
    }
  }
});
