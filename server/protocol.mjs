const MESSAGE_TYPES = new Set([
  'bar', 'bar_fix', 'bar_new', 'bar_no', 'bar_place',
  'boom', 'boss_fx', 'box_deny', 'box_expire', 'box_move', 'box_req', 'box_roll', 'box_state', 'box_take', 'box_taken',
  'brl_boom', 'brl_hit', 'br_x', 'chat', 'create', 'dawn', 'dbg_ack', 'dbg_note', 'dbg_tp', 'door_open',
  'finale_info', 'finale_req', 'finale_say', 'finale_start', 'finale_win', 'game_over',
  'heli_escape', 'hurt', 'intro_skip', 'join', 'leave', 'mini_info', 'nade',
  'pap_deny', 'pap_req', 'pap_start', 'pap_taken', 'p_down', 'ping', 'p_shot', 'p_state', 'pts',
  'pu_collect', 'pu_pickup', 'pu_spawn', 'restart', 'revive', 'revive_req', 'round_end', 'round_start',
  'splash', 'start', 'sync', 't_doors', 't_gong', 't_gong_fx', 't_power', 't_power_req', 't_refund', 't_state', 't_wreck',
  'tn_rk', 'tn_rm', 'tn_sync', 'tn_win',
  'v_boom', 'v_break', 'v_burn', 'v_dent', 'v_deny', 'v_dmg', 'v_fuel', 'v_horn', 'v_hp', 'v_leave',
  'v_refund', 'v_req', 'v_respawn', 'v_seats', 'v_service', 'v_spawn', 'v_spawn_req', 'v_state',
  'xf_call', 'xf_go', 'xf_req', 'z_crawl', 'z_dead', 'z_hit', 'z_reloc', 'z_spawn', 'z_tick',
]);

const HOST_ONLY_TYPES = new Set([
  'bar', 'bar_new', 'bar_no', 'boom', 'boss_fx', 'box_deny', 'box_expire', 'box_move', 'box_roll', 'box_state', 'box_taken',
  'brl_boom', 'dawn', 'dbg_note', 'dbg_tp', 'finale_info', 'finale_say', 'finale_start', 'finale_win', 'game_over',
  'heli_escape', 'hurt', 'intro_skip', 'mini_info', 'pap_deny', 'pap_start', 'pts', 'pu_collect', 'pu_spawn',
  'restart', 'revive', 'round_end', 'round_start', 'start', 'sync', 't_gong_fx', 't_power', 't_refund', 't_wreck',
  'tn_rk', 'tn_rm', 'tn_sync', 'tn_win', 'v_boom', 'v_break', 'v_burn', 'v_deny', 'v_fuel', 'v_hp',
  'v_refund', 'v_respawn', 'v_seats', 'v_spawn', 'xf_call', 'xf_go', 'z_crawl', 'z_dead', 'z_reloc', 'z_spawn', 'z_tick',
]);

const CLIENT_ONLY_TYPES = new Set([
  'bar_fix', 'bar_place', 'box_req', 'box_take', 'brl_hit', 'br_x', 'dbg_ack', 'finale_req',
  'pap_req', 'pu_pickup', 'revive_req', 'splash', 't_doors', 't_gong', 't_power_req',
  'v_dmg', 'v_leave', 'v_req', 'v_service', 'v_spawn_req', 'xf_req', 'z_hit',
]);

const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value) &&
  (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
const number = (value) => typeof value === 'number' && Number.isFinite(value);
const integer = (value) => Number.isInteger(value) && value >= 0 && value <= 1e9;
const string = (max = 64) => (value) => typeof value === 'string' && value.length > 0 && value.length <= max;
const boolean = (value) => typeof value === 'boolean';
const flag = (value) => boolean(value) || number(value);
const vector = (value) => isRecord(value) && number(value.x) && number(value.y) && number(value.z);
const array = (max, validator) => (value) => Array.isArray(value) && value.length <= max && value.every(validator);

function fields(required, optionalFields = {}) {
  return (message) => {
    for (const [key, validator] of Object.entries(required)) {
      if (!Object.hasOwn(message, key) || !validator(message[key])) return false;
    }
    for (const [key, validator] of Object.entries(optionalFields)) {
      if (message[key] !== undefined && message[key] !== null && !validator(message[key])) return false;
    }
    return true;
  };
}

const empty = fields({});
const id = fields({ id: integer });

const SCHEMAS = {
  create: fields({ name: string(64) }, { slot: integer, v: string(128), map: string(32), code: string(16) }),
  join: fields({ name: string(64), code: string(16) }, { slot: integer, v: string(128) }),
  leave: empty,
  chat: fields({ text: string(512) }),
  ping: fields({ t0: number }),
  p_down: empty,
  pap_taken: empty,
  finale_req: empty,
  box_take: empty,
  p_state: fields({
    x: number, y: number, z: number, yaw: number, pitch: number, hp: number,
    downed: boolean, dead: boolean, pts: number, kills: number, hs: number,
    downs: number, revs: number, ping: number, w: string(32), pap: number,
    att: array(16, string(32)), nvg: flag, rl: flag, ads: flag, cr: flag,
    vt: number, fh: flag, bo: number, rvl: number,
  }, {
    mc: number, rv: integer, vh: integer, lx: number, ly: number, lz: number, lyw: number,
  }),
  p_shot: fields({ origin: vector, end: vector, w: string(32) }, { tc: number, sil: flag, nt: flag }),
  nade: fields({ o: vector, v: vector }, { k: string(16), pap: number, dm: number, tr: integer }),
  z_hit: fields({ zid: integer, head: boolean, dmg: number, mult: number, pt: vector }, { mel: flag, rg: flag }),
  br_x: fields({ fa: string(32), to: string(32), x: number, z: number }),
  box_req: fields({ owned: array(16, string(32)) }),
  pap_req: fields({ w: string(32), lv: integer }),
  splash: fields({ pt: vector, r: number, dmg: number }, { c: number }),
  pu_pickup: id,
  revive_req: id,
  bar_fix: id,
  bar_place: fields({ x: number, z: number, yaw: number, region: integer }),
  brl_hit: id,
  door_open: id,
  v_spawn_req: fields({ type: string(32), x: number, z: number, yaw: number }, { var: integer }),
  v_req: fields({ id: integer, seat: integer }),
  v_leave: id,
  v_dmg: fields({ id: integer, amt: number }, { src: string(32) }),
  v_service: fields({ id: integer, paid: number }),
  v_state: fields({
    id: integer, x: number, y: number, z: number, yaw: number, spd: number, st: number, ln: number,
  }, { fu: number, pt: number, sy: number, vl: number, br: flag, th: number, gr: number }),
  v_dent: fields({ id: integer, x: number, z: number, dx: number, dz: number, a: number, r: number }),
  v_horn: id,
  t_state: fields({ id: integer, s: number, v: number }, { d: flag, k: string(64), sw: flag }),
  t_doors: id,
  t_gong: id,
  t_power_req: fields({ paid: number }),
  xf_req: fields({ stop: string(32) }),
  dbg_ack: fields({ ok: boolean }, { reason: string(120) }),
};

function validPayload(value, depth = 0) {
  if (value === null || value === undefined) return true;
  if (depth > 10) return false;
  if (typeof value === 'string') return value.length <= 2048;
  if (typeof value === 'number') return Number.isFinite(value) && Math.abs(value) <= 1e12;
  if (typeof value === 'boolean') return true;
  if (Array.isArray(value)) return value.length <= 2048 && value.every((item) => validPayload(item, depth + 1));
  if (!isRecord(value)) return false;
  const entries = Object.entries(value);
  if (entries.length > 100) return false;
  return entries.every(([key, item]) =>
    key !== '__proto__' && key !== 'prototype' && key !== 'constructor' && validPayload(item, depth + 1));
}

export function validateMessage(message, { isHost = false, joined = false } = {}) {
  if (!isRecord(message) || typeof message.t !== 'string' || !MESSAGE_TYPES.has(message.t)) return false;
  if (Object.hasOwn(message, 'from') || !validPayload(message)) return false;
  if (!['create', 'join', 'leave'].includes(message.t) && !joined) return false;
  if (HOST_ONLY_TYPES.has(message.t) && !isHost) return false;
  if (CLIENT_ONLY_TYPES.has(message.t) && isHost) return false;
  const schema = SCHEMAS[message.t];
  return !schema || schema(message);
}

export { MESSAGE_TYPES, HOST_ONLY_TYPES, CLIENT_ONLY_TYPES };
