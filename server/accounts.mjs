// Hybrid server-side account API (/api/account/*) with Neon Serverless PostgreSQL + JSON local fallback.
// Works in dev/preview (vite.config.js middleware) and production (server/prod.mjs on Render).
// - When DATABASE_URL (or NEON_DATABASE_URL) is set: persists full accounts (stats, per-map stats,
//   history, customization, settings, keybinds, trophies) in Neon PostgreSQL (`zombie_accounts`).
//   AUTH_SECRET is deterministically derived from DATABASE_URL if not explicitly set, so sessions
//   survive 100% of Render restarts without forcing a re-login.
// - Otherwise: stores in DATA_DIR/accounts.json (defaults to .data/accounts.json).
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { neon } from '@neondatabase/serverless';

const DATA_DIR = path.resolve(process.env.DATA_DIR || '.data');
const DB_FILE = path.join(DATA_DIR, 'accounts.json');
const SECRET_FILE = path.join(DATA_DIR, 'auth.secret');
const MAX_BODY = 64 * 1024;
const TOKEN_TTL_MS = 7 * 24 * 3600 * 1000;
const MIN_PASSWORD_LENGTH = 12;
const MAX_PASSWORD_LENGTH = 128;
const scrypt = promisify(crypto.scrypt);

const NEON_URL = (process.env.DATABASE_URL || process.env.NEON_DATABASE_URL || '').trim();
let sql = null;
let neonReadyPromise = null;
let neonFailed = false;

if (NEON_URL) {
  try {
    sql = neon(NEON_URL);
    console.log('[accounts] Storage configured: Neon PostgreSQL (DATABASE_URL)');
  } catch (err) {
    console.warn('[accounts] Invalid DATABASE_URL, falling back to JSON:', err.message);
    sql = null;
    neonFailed = true;
  }
} else {
  console.log('[accounts] Storage configured: local JSON (.data/accounts.json) — set DATABASE_URL for permanent Neon PostgreSQL storage');
}

function useNeon() {
  return Boolean(sql && !neonFailed);
}

function activeStorage() {
  return useNeon() ? 'neon' : 'json';
}

const AUTH_RATE_LIMITS = {
  register: { max: 5, windowMs: 15 * 60 * 1000 },
  login: { max: 10, windowMs: 15 * 60 * 1000 },
  password: { max: 5, windowMs: 15 * 60 * 1000 },
};
const authRateBuckets = new Map();

function authRetryAfter(req, route) {
  const limit = AUTH_RATE_LIMITS[route];
  if (!limit) return 0;
  const forwarded = process.env.TRUST_PROXY === '1' ? req.headers['x-forwarded-for'] : null;
  const address = (typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : '') || req.socket.remoteAddress || 'unknown';
  const key = `${route}:${address}`;
  const now = Date.now();
  let bucket = authRateBuckets.get(key);
  if (!bucket || now - bucket.startedAt >= limit.windowMs) {
    bucket = { startedAt: now, count: 0 };
    authRateBuckets.set(key, bucket);
  }
  bucket.count++;
  if (authRateBuckets.size > 4096) {
    for (const [bucketKey, value] of authRateBuckets) {
      const config = AUTH_RATE_LIMITS[bucketKey.split(':')[0]];
      if (!config || now - value.startedAt >= config.windowMs) authRateBuckets.delete(bucketKey);
    }
  }
  if (bucket.count <= limit.max) return 0;
  return Math.max(1, Math.ceil((bucket.startedAt + limit.windowMs - now) / 1000));
}

async function ensureNeonSchema() {
  if (!useNeon()) return false;
  if (!neonReadyPromise) {
    neonReadyPromise = (async () => {
      await sql`
        CREATE TABLE IF NOT EXISTS zombie_accounts (
          key TEXT PRIMARY KEY,
          username TEXT NOT NULL,
          salt TEXT NOT NULL,
          hash TEXT NOT NULL,
          token_version INTEGER NOT NULL DEFAULT 0,
          char_pref INTEGER NOT NULL DEFAULT 0,
          stats JSONB NOT NULL DEFAULT '{}'::jsonb,
          history JSONB NOT NULL DEFAULT '[]'::jsonb,
          profile JSONB NOT NULL DEFAULT '{}'::jsonb,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `;
      // Seamless migration if table was created by an earlier release without `profile`
      await sql`
        ALTER TABLE zombie_accounts
        ADD COLUMN IF NOT EXISTS profile JSONB NOT NULL DEFAULT '{}'::jsonb
      `;
      await sql`
        ALTER TABLE zombie_accounts
        ADD COLUMN IF NOT EXISTS token_version INTEGER NOT NULL DEFAULT 0
      `;
      await sql`
        CREATE INDEX IF NOT EXISTS idx_zombie_accounts_xp
        ON zombie_accounts (((stats->>'xp')::bigint) DESC)
      `;
      return true;
    })().catch((err) => {
      console.warn('[accounts] Neon schema init failed:', err.message);
      neonFailed = true;
      neonReadyPromise = null;
      return false;
    });
  }
  return neonReadyPromise;
}

export async function ensurePersistentAccountStorage() {
  return Boolean(NEON_URL) && (await ensureNeonSchema());
}

function ensureDir() {
  try { fs.mkdirSync(DATA_DIR, { recursive: true }); } catch {}
}

function loadSecret() {
  if (process.env.AUTH_SECRET && process.env.AUTH_SECRET.trim().length >= 16) {
    return process.env.AUTH_SECRET.trim();
  }
  // Stable deterministic secret when Neon DATABASE_URL is configured: sessions never expire on Render restart!
  if (NEON_URL) {
    return crypto.createHmac('sha256', 'zombie-survival-session-key-v1').update(NEON_URL).digest('hex');
  }
  ensureDir();
  try {
    if (fs.existsSync(SECRET_FILE)) {
      const s = fs.readFileSync(SECRET_FILE, 'utf8').trim();
      if (s.length >= 32) return s;
    }
  } catch {}
  const fresh = crypto.randomBytes(32).toString('hex');
  try { fs.writeFileSync(SECRET_FILE, fresh, { mode: 0o600 }); } catch {}
  return fresh;
}

const AUTH_SECRET = loadSecret();

let store = { users: {} };
try {
  if (fs.existsSync(DB_FILE)) {
    const raw = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
    if (raw && typeof raw.users === 'object') store = raw;
  }
} catch (err) {
  console.warn('[accounts] Failed to load JSON DB, starting fresh:', err.message);
}

function saveJsonStore() {
  ensureDir();
  const tmp = DB_FILE + '.tmp';
  try {
    fs.writeFileSync(tmp, JSON.stringify(store, null, 2), 'utf8');
    fs.renameSync(tmp, DB_FILE);
  } catch (err) {
    console.warn('[accounts] Failed to persist JSON DB:', err.message);
  }
}

const clampInt = (v, min = 0, max = 1e9) => {
  const n = Math.floor(Number(v) || 0);
  return Math.max(min, Math.min(max, n));
};

function sanitizeUsername(raw) {
  const name = String(raw || '').trim().replace(/\s+/g, ' ');
  if (name.length < 3 || name.length > 16) return null;
  if (!/^[a-zA-Z0-9À-ÿ _-]+$/.test(name)) return null;
  return name;
}

const validPassword = (password) => typeof password === 'string' &&
  password.length >= MIN_PASSWORD_LENGTH && password.length <= MAX_PASSWORD_LENGTH;
const userKey = (name) => name.toLowerCase();

function defaultStats() {
  return {
    xp: 0,
    kills: 0,
    headshots: 0,
    revives: 0,
    games: 0,
    victories: 0,
    bestRound: 0,
    bestPoints: 0,
    timePlayed: 0,
  };
}

function sanitizeStats(raw) {
  const s = defaultStats();
  if (!raw || typeof raw !== 'object') return s;
  s.xp = clampInt(raw.xp, 0, 5e7);
  s.kills = clampInt(raw.kills, 0, 1e7);
  s.headshots = clampInt(raw.headshots, 0, s.kills);
  s.revives = clampInt(raw.revives, 0, 1e6);
  s.games = clampInt(raw.games, 0, 1e6);
  s.victories = clampInt(raw.victories, 0, s.games);
  s.bestRound = clampInt(raw.bestRound, 0, 999);
  s.bestPoints = clampInt(raw.bestPoints, 0, 1e9);
  s.timePlayed = clampInt(raw.timePlayed, 0, 1e8);
  return s;
}

function defaultMapStats() {
  return {
    strasbourg: { bestRound: 0, kills: 0, games: 0, victories: 0 },
  };
}

function sanitizeMapStats(raw) {
  const out = defaultMapStats();
  if (!raw || typeof raw !== 'object') return out;
  const m = raw.strasbourg;
  if (m && typeof m === 'object') {
    out.strasbourg = {
      bestRound: clampInt(m.bestRound, 0, 999),
      kills: clampInt(m.kills, 0, 1e7),
      games: clampInt(m.games, 0, 1e6),
      victories: clampInt(m.victories, 0, 1e6),
    };
    out.strasbourg.victories = Math.min(out.strasbourg.victories, out.strasbourg.games);
  }
  return out;
}

const ALLOWED_EMBLEMS = new Set(['auto', '🪖', '🎖', '⚔', '🛡', '🔥', '💀', '👑', '🏰', '⛪', '☢', '⚡', '🦅']);

function sanitizePlainObj(raw, maxKeys = 40) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const out = {};
  let n = 0;
  for (const [k, v] of Object.entries(raw)) {
    if (n++ >= maxKeys) break;
    const key = String(k).slice(0, 32);
    if (typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v))) out[key] = v;
    else if (typeof v === 'string') out[key] = v.slice(0, 48);
  }
  return out;
}

const ALLOWED_CAMOS = new Set(['standard', 'desert', 'carbon', 'cobalt', 'crimson', 'gold', 'emerald']);

function sanitizeAchievements(raw) {
  if (!Array.isArray(raw)) return [];
  const out = new Set();
  for (const id of raw.slice(0, 40)) {
    const s = String(id || '').replace(/[^a-z0-9_]/g, '').slice(0, 24);
    if (s) out.add(s);
  }
  return [...out];
}

function sanitizeExtraProfile(raw) {
  const p = raw && typeof raw === 'object' ? raw : {};
  const bio = String(p.bio || '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, 80);
  const emblem = ALLOWED_EMBLEMS.has(p.emblem) ? p.emblem : 'auto';
  const favMap = 'strasbourg';
  const weaponCamo = ALLOWED_CAMOS.has(p.weaponCamo) ? p.weaponCamo : 'standard';
  const achievements = sanitizeAchievements(p.achievements);
  const trophies = clampInt(p.trophies, 0, 1e5);
  const mapStats = sanitizeMapStats(p.mapStats);
  const settings = sanitizePlainObj(p.settings, 40);
  const keybinds = sanitizePlainObj(p.keybinds, 40);
  const prefsUpdatedAt = clampInt(p.prefsUpdatedAt, 0, 9e15);
  return { bio, emblem, favMap, weaponCamo, achievements, trophies, mapStats, settings, keybinds, prefsUpdatedAt };
}

function sanitizeHistory(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const m of raw.slice(0, 16)) {
    if (!m || typeof m !== 'object') continue;
    out.push({
      id: String(m.id || '').slice(0, 32),
      date: String(m.date || '').slice(0, 24),
      mode: m.mode === 'coop' ? 'coop' : 'solo',
      map: 'strasbourg',
      round: clampInt(m.round, 0, 999),
      kills: clampInt(m.kills, 0, 1e5),
      headshots: clampInt(m.headshots, 0, 1e5),
      points: clampInt(m.points, 0, 1e8),
      xpGained: clampInt(m.xpGained, 0, 1e6),
      victory: Boolean(m.victory),
      duration: clampInt(m.duration, 0, 86400),
    });
  }
  return out.slice(0, 12);
}

// Monotonic merge so hybrid offline/local progress is never lost on sync or server restart
function mergeProfile(base, incoming) {
  const a = sanitizeStats(base?.stats);
  const b = sanitizeStats(incoming?.stats);
  const stats = {
    xp: Math.max(a.xp, b.xp),
    kills: Math.max(a.kills, b.kills),
    headshots: Math.max(a.headshots, b.headshots),
    revives: Math.max(a.revives, b.revives),
    games: Math.max(a.games, b.games),
    victories: Math.max(a.victories, b.victories),
    bestRound: Math.max(a.bestRound, b.bestRound),
    bestPoints: Math.max(a.bestPoints, b.bestPoints),
    timePlayed: Math.max(a.timePlayed, b.timePlayed),
  };
  stats.headshots = Math.min(stats.headshots, stats.kills);
  stats.victories = Math.min(stats.victories, stats.games);

  const histMap = new Map();
  for (const item of [...sanitizeHistory(base?.history), ...sanitizeHistory(incoming?.history)]) {
    const k = item.id || `${item.date}-${item.round}-${item.kills}`;
    if (!histMap.has(k)) histMap.set(k, item);
  }
  const history = [...histMap.values()]
    .sort((x, y) => String(y.date).localeCompare(String(x.date)))
    .slice(0, 12);

  const pa = sanitizeExtraProfile(base?.profile);
  const pb = sanitizeExtraProfile(incoming?.profile);
  const mapStats = defaultMapStats();
  mapStats.strasbourg = {
    bestRound: Math.max(pa.mapStats.strasbourg.bestRound, pb.mapStats.strasbourg.bestRound),
    kills: Math.max(pa.mapStats.strasbourg.kills, pb.mapStats.strasbourg.kills),
    games: Math.max(pa.mapStats.strasbourg.games, pb.mapStats.strasbourg.games),
    victories: Math.max(pa.mapStats.strasbourg.victories, pb.mapStats.strasbourg.victories),
  };
  mapStats.strasbourg.victories = Math.min(mapStats.strasbourg.victories, mapStats.strasbourg.games);

  // Keep the newer customization/settings payload by timestamp
  const useIncomingPrefs = pb.prefsUpdatedAt >= pa.prefsUpdatedAt && (incoming?.profile != null);
  const profile = {
    bio: useIncomingPrefs ? pb.bio : (pa.bio || pb.bio),
    emblem: useIncomingPrefs ? pb.emblem : (pa.emblem !== 'auto' ? pa.emblem : pb.emblem),
    favMap: useIncomingPrefs ? pb.favMap : pa.favMap,
    weaponCamo: useIncomingPrefs ? pb.weaponCamo : (pa.weaponCamo || pb.weaponCamo),
    achievements: [...new Set([...pa.achievements, ...pb.achievements])],
    trophies: Math.max(pa.trophies, pb.trophies),
    mapStats,
    settings: useIncomingPrefs ? (pb.settings || pa.settings) : (pa.settings || pb.settings),
    keybinds: useIncomingPrefs ? (pb.keybinds || pa.keybinds) : (pa.keybinds || pb.keybinds),
    prefsUpdatedAt: Math.max(pa.prefsUpdatedAt, pb.prefsUpdatedAt),
  };

  const charPref = incoming?.charPref != null ? clampInt(incoming.charPref, 0, 16) : clampInt(base?.charPref, 0, 16);
  return { stats, history, charPref, profile };
}

function rowToUser(row) {
  if (!row) return null;
  const stats = typeof row.stats === 'string' ? JSON.parse(row.stats) : row.stats;
  const history = typeof row.history === 'string' ? JSON.parse(row.history) : row.history;
  const profile = typeof row.profile === 'string' ? JSON.parse(row.profile) : row.profile;
  return {
    username: row.username,
    salt: row.salt,
    hash: row.hash,
    tokenVersion: clampInt(row.token_version, 0, 1e9),
    charPref: clampInt(row.char_pref, 0, 16),
    stats: sanitizeStats(stats),
    history: sanitizeHistory(history),
    profile: sanitizeExtraProfile(profile),
    createdAt: row.created_at ? new Date(row.created_at).toISOString() : new Date().toISOString(),
    updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : new Date().toISOString(),
  };
}

async function getUser(key) {
  if (await ensureNeonSchema()) {
    try {
      const rows = await sql`
        SELECT username, salt, hash, token_version, char_pref, stats, history, profile, created_at, updated_at
        FROM zombie_accounts
        WHERE key = ${key}
        LIMIT 1
      `;
      return rows.length ? rowToUser(rows[0]) : null;
    } catch (err) {
      console.warn('[accounts] Neon read error:', err.message);
    }
  }
  const u = store.users[key];
  if (!u) return null;
  return { ...u, profile: sanitizeExtraProfile(u.profile) };
}

async function putUser(key, user) {
  const cleanProfile = sanitizeExtraProfile(user.profile);
  const cleanUser = { ...user, tokenVersion: clampInt(user.tokenVersion, 0, 1e9), profile: cleanProfile };
  if (await ensureNeonSchema()) {
    try {
      await sql`
        INSERT INTO zombie_accounts (key, username, salt, hash, token_version, char_pref, stats, history, profile, created_at, updated_at)
        VALUES (
          ${key},
          ${cleanUser.username},
          ${cleanUser.salt},
          ${cleanUser.hash},
          ${cleanUser.tokenVersion},
          ${clampInt(cleanUser.charPref, 0, 16)},
          ${JSON.stringify(sanitizeStats(cleanUser.stats))}::jsonb,
          ${JSON.stringify(sanitizeHistory(cleanUser.history))}::jsonb,
          ${JSON.stringify(cleanProfile)}::jsonb,
          ${cleanUser.createdAt}::timestamptz,
          ${cleanUser.updatedAt}::timestamptz
        )
        ON CONFLICT (key) DO UPDATE SET
          username = EXCLUDED.username,
          salt = EXCLUDED.salt,
          hash = EXCLUDED.hash,
          token_version = EXCLUDED.token_version,
          char_pref = EXCLUDED.char_pref,
          stats = EXCLUDED.stats,
          history = EXCLUDED.history,
          profile = EXCLUDED.profile,
          updated_at = EXCLUDED.updated_at
      `;
      return;
    } catch (err) {
      console.warn('[accounts] Neon write error, mirroring locally:', err.message);
    }
  }
  store.users[key] = cleanUser;
  saveJsonStore();
}

const LB_SORTS = {
  xp: { key: 'xp', sql: "COALESCE((stats->>'xp')::bigint, 0) DESC, COALESCE((stats->>'bestRound')::int, 0) DESC" },
  bestRound: { key: 'bestRound', sql: "COALESCE((stats->>'bestRound')::int, 0) DESC, COALESCE((stats->>'kills')::int, 0) DESC" },
  kills: { key: 'kills', sql: "COALESCE((stats->>'kills')::int, 0) DESC, COALESCE((stats->>'xp')::bigint, 0) DESC" },
  victories: { key: 'victories', sql: "COALESCE((stats->>'victories')::int, 0) DESC, COALESCE((stats->>'bestRound')::int, 0) DESC" },
};

async function getLeaderboard(limit = 15, sortKey = 'xp') {
  const cap = clampInt(limit, 1, 50);
  const sort = LB_SORTS[sortKey] ? sortKey : 'xp';
  if (await ensureNeonSchema()) {
    try {
      const rows = sort === 'bestRound'
        ? await sql`SELECT username, stats, profile FROM zombie_accounts ORDER BY COALESCE((stats->>'bestRound')::int, 0) DESC, COALESCE((stats->>'kills')::int, 0) DESC LIMIT ${cap}`
        : sort === 'kills'
          ? await sql`SELECT username, stats, profile FROM zombie_accounts ORDER BY COALESCE((stats->>'kills')::int, 0) DESC, COALESCE((stats->>'xp')::bigint, 0) DESC LIMIT ${cap}`
          : sort === 'victories'
            ? await sql`SELECT username, stats, profile FROM zombie_accounts ORDER BY COALESCE((stats->>'victories')::int, 0) DESC, COALESCE((stats->>'bestRound')::int, 0) DESC LIMIT ${cap}`
            : await sql`SELECT username, stats, profile FROM zombie_accounts ORDER BY COALESCE((stats->>'xp')::bigint, 0) DESC, COALESCE((stats->>'bestRound')::int, 0) DESC LIMIT ${cap}`;
      return rows.map((r) => {
        const s = sanitizeStats(typeof r.stats === 'string' ? JSON.parse(r.stats) : r.stats);
        const p = sanitizeExtraProfile(typeof r.profile === 'string' ? JSON.parse(r.profile) : r.profile);
        return {
          username: r.username,
          emblem: p.emblem,
          bio: p.bio,
          trophies: p.trophies,
          xp: s.xp,
          kills: s.kills,
          headshots: s.headshots,
          bestRound: s.bestRound,
          bestPoints: s.bestPoints,
          victories: s.victories,
          games: s.games,
        };
      });
    } catch (err) {
      console.warn('[accounts] Neon leaderboard error:', err.message);
    }
  }
  return Object.values(store.users)
    .map((u) => {
      const s = sanitizeStats(u.stats);
      const p = sanitizeExtraProfile(u.profile);
      return {
        username: u.username,
        emblem: p.emblem,
        bio: p.bio,
        trophies: p.trophies,
        xp: s.xp,
        kills: s.kills,
        headshots: s.headshots,
        bestRound: s.bestRound,
        bestPoints: s.bestPoints,
        victories: s.victories,
        games: s.games,
      };
    })
    .sort((a, b) => (b[sort] - a[sort]) || (b.xp - a.xp) || (b.bestRound - a.bestRound))
    .slice(0, cap);
}

async function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const derived = await scrypt(password, salt, 32);
  return { salt, hash: derived.toString('hex') };
}

async function verifyPassword(password, salt, hash) {
  if (typeof salt !== 'string' || typeof hash !== 'string' || !/^[a-f0-9]{64}$/.test(hash)) return false;
  const derived = await scrypt(password, salt, 32);
  const expected = Buffer.from(hash, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function signToken(key, tokenVersion = 0) {
  const payload = Buffer.from(JSON.stringify({ u: key, v: tokenVersion, exp: Date.now() + TOKEN_TTL_MS })).toString('base64url');
  const sig = crypto.createHmac('sha256', AUTH_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expected = crypto.createHmac('sha256', AUTH_SECRET).update(payload).digest('base64url');
  const a = Buffer.from(sig), b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (typeof data?.u !== 'string' || !Number.isInteger(data.v) || data.v < 0 || !Number.isFinite(data.exp) || data.exp <= Date.now()) return null;
    return { key: data.u, version: data.v };
  } catch {
    return null;
  }
}

async function authenticatedUser(req) {
  const session = verifyToken(getBearer(req));
  if (!session) return null;
  const user = await getUser(session.key);
  if (!user || clampInt(user.tokenVersion, 0, 1e9) !== session.version) return null;
  return user;
}

function publicUser(u) {
  return {
    username: u.username,
    createdAt: u.createdAt,
    updatedAt: u.updatedAt,
    charPref: u.charPref || 0,
    stats: u.stats,
    history: u.history || [],
    profile: sanitizeExtraProfile(u.profile),
  };
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) { reject(new Error('Payload too large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
      catch { reject(new Error('Invalid JSON')); }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, obj, headers = {}) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    ...headers,
  });
  res.end(body);
}

function getBearer(req) {
  const auth = req.headers.authorization || '';
  return auth.startsWith('Bearer ') ? auth.slice(7).trim() : null;
}

// Handles /api/account/* requests. Returns true if handled, false otherwise.
export function handleAccountRequest(req, res) {
  const url = new URL(req.url, 'http://localhost');
  if (!url.pathname.startsWith('/api/account/')) return false;

  const route = url.pathname.slice('/api/account/'.length);
  const retryAfter = authRetryAfter(req, route);
  if (retryAfter) {
    sendJson(res, 429, { error: 'Trop de tentatives. Réessayez plus tard.' }, { 'Retry-After': String(retryAfter) });
    return true;
  }

  (async () => {
    try {
      if (route === 'health' && req.method === 'GET') {
        await ensureNeonSchema();
        const st = activeStorage();
        return sendJson(res, 200, {
          ok: true,
          storage: st,
          persistent: st === 'neon',
          sessionStable: Boolean(process.env.AUTH_SECRET || NEON_URL),
        });
      }

      if (route === 'leaderboard' && req.method === 'GET') {
        const sort = url.searchParams.get('sort') || 'xp';
        const players = await getLeaderboard(15, sort);
        return sendJson(res, 200, { storage: activeStorage(), sort: LB_SORTS[sort] ? sort : 'xp', players });
      }

      if (route === 'register' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const username = sanitizeUsername(body.username);
        const password = String(body.password || '');
        if (!username) return sendJson(res, 400, { error: 'Pseudo invalide (3 à 16 caractères : lettres, chiffres, espaces, - ou _).' });
        if (!validPassword(password)) return sendJson(res, 400, { error: 'Le mot de passe doit contenir entre 12 et 128 caractères.' });
        const key = userKey(username);
        if (await getUser(key)) return sendJson(res, 409, { error: 'Ce pseudo est déjà utilisé.' });

        const { salt, hash } = await hashPassword(password);
        const merged = mergeProfile({ stats: defaultStats(), history: [], charPref: 0, profile: {} }, body.profile || {});
        const now = new Date().toISOString();
        const user = {
          username,
          salt,
          hash,
          tokenVersion: 0,
          createdAt: now,
          updatedAt: now,
          ...merged,
        };
        await putUser(key, user);
        return sendJson(res, 201, { token: signToken(key, user.tokenVersion), user: publicUser(user), storage: activeStorage() });
      }

      if (route === 'login' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const username = sanitizeUsername(body.username);
        const password = String(body.password || '');
        if (!username || !password || password.length > MAX_PASSWORD_LENGTH) return sendJson(res, 400, { error: 'Veuillez renseigner un pseudo et un mot de passe.' });
        const key = userKey(username);
        let user = await getUser(key);
        if (!user) {
          // Hybrid recovery: if client holds a local mirror for this account (e.g. after ephemeral Render restart)
          if (body.restoreIfMissing && body.profile) {
            if (!validPassword(password)) return sendJson(res, 400, { error: 'Le mot de passe doit contenir entre 12 et 128 caractères.' });
            const { salt, hash } = await hashPassword(password);
            const merged = mergeProfile({ stats: defaultStats(), history: [], charPref: 0, profile: {} }, body.profile);
            const now = new Date().toISOString();
            user = { username, salt, hash, tokenVersion: 0, createdAt: now, updatedAt: now, ...merged };
            await putUser(key, user);
            return sendJson(res, 200, { token: signToken(key, user.tokenVersion), user: publicUser(user), restored: true, storage: activeStorage() });
          }
          return sendJson(res, 401, { error: 'Compte introuvable ou mot de passe incorrect.' });
        }
        if (!(await verifyPassword(password, user.salt, user.hash))) {
          return sendJson(res, 401, { error: 'Compte introuvable ou mot de passe incorrect.' });
        }
        // Merge any newer offline/local progress if provided
        if (body.profile) {
          const merged = mergeProfile(user, body.profile);
          user.stats = merged.stats;
          user.history = merged.history;
          user.charPref = merged.charPref;
          user.profile = merged.profile;
          user.updatedAt = new Date().toISOString();
          await putUser(key, user);
        }
        return sendJson(res, 200, { token: signToken(key, clampInt(user.tokenVersion, 0, 1e9)), user: publicUser(user), storage: activeStorage() });
      }

      if (route === 'me' && req.method === 'GET') {
        const user = await authenticatedUser(req);
        if (!user) return sendJson(res, 401, { error: 'Session expirée.' });
        return sendJson(res, 200, { user: publicUser(user), storage: activeStorage() });
      }

      if (route === 'sync' && req.method === 'POST') {
        const user = await authenticatedUser(req);
        if (!user) return sendJson(res, 401, { error: 'Session expirée.' });
        const body = await readJsonBody(req);
        const merged = mergeProfile(user, body);
        user.stats = merged.stats;
        user.history = merged.history;
        user.charPref = merged.charPref;
        user.profile = merged.profile;
        user.updatedAt = new Date().toISOString();
        await putUser(userKey(user.username), user);
        return sendJson(res, 200, { user: publicUser(user), storage: activeStorage() });
      }

      if (route === 'password' && req.method === 'POST') {
        const user = await authenticatedUser(req);
        if (!user) return sendJson(res, 401, { error: 'Session expirée.' });
        const body = await readJsonBody(req);
        const current = String(body.currentPassword || '');
        const nextPw = String(body.newPassword || '');
        if (!(await verifyPassword(current, user.salt, user.hash))) {
          return sendJson(res, 403, { error: 'Mot de passe actuel incorrect.' });
        }
        if (!validPassword(nextPw)) {
          return sendJson(res, 400, { error: 'Le nouveau mot de passe doit contenir entre 12 et 128 caractères.' });
        }
        const { salt, hash } = await hashPassword(nextPw);
        user.salt = salt;
        user.hash = hash;
        user.tokenVersion = clampInt(user.tokenVersion, 0, 1e9 - 1) + 1;
        user.updatedAt = new Date().toISOString();
        await putUser(userKey(user.username), user);
        return sendJson(res, 200, { ok: true, token: signToken(userKey(user.username), user.tokenVersion), storage: activeStorage() });
      }

      return sendJson(res, 404, { error: 'Endpoint inconnu.' });
    } catch {
      return sendJson(res, 400, { error: 'Requête invalide.' });
    }
  })();

  return true;
}
