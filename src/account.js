// Système de compte hybride (Neon PostgreSQL /api/account/* + double miroir localStorage),
// suivi de carrière multi-cartes, personnalisation du profil, synchro des réglages/touches
// et sauvegarde portable (.json + code ZS1:).
import { CONFIG, ACHIEVEMENTS, WEAPON_CAMOS } from './config.js';
import { CHARACTERS, charStatsOf, isCharUnlocked } from './characters.js';

const STORAGE_KEY = 'zombie_account_v1';
const BACKUP_KEY = 'zombie_account_backup_v2';
const EMBLEMS = ['auto', '🪖', '🎖', '⚔', '🛡', '🔥', '💀', '👑', '🏰', '⛪', '☢', '⚡', '🦅'];
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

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

function defaultMapStats() {
  return {
    strasbourg: { bestRound: 0, kills: 0, games: 0, victories: 0 },
  };
}

function defaultProfile() {
  return {
    bio: '',
    emblem: 'auto',
    favMap: 'strasbourg',
    weaponCamo: 'standard',
    achievements: [],
    trophies: 0,
    mapStats: defaultMapStats(),
    settings: null,
    keybinds: null,
    prefsUpdatedAt: 0,
  };
}

function cleanStats(raw) {
  const s = defaultStats();
  if (!raw || typeof raw !== 'object') return s;
  for (const k of Object.keys(s)) s[k] = Math.max(0, Math.floor(Number(raw[k]) || 0));
  s.headshots = Math.min(s.headshots, s.kills);
  s.victories = Math.min(s.victories, s.games);
  return s;
}

function cleanMapStats(raw) {
  const out = defaultMapStats();
  if (!raw || typeof raw !== 'object') return out;
  const m = raw.strasbourg;
  if (m && typeof m === 'object') {
    out.strasbourg = {
      bestRound: Math.max(0, Math.floor(Number(m.bestRound) || 0)),
      kills: Math.max(0, Math.floor(Number(m.kills) || 0)),
      games: Math.max(0, Math.floor(Number(m.games) || 0)),
      victories: Math.max(0, Math.floor(Number(m.victories) || 0)),
    };
    out.strasbourg.victories = Math.min(out.strasbourg.victories, out.strasbourg.games);
  }
  return out;
}

function cleanAchievements(raw) {
  if (!Array.isArray(raw)) return [];
  const out = new Set();
  for (const id of raw.slice(0, 40)) {
    const s = String(id || '').replace(/[^a-z0-9_]/g, '').slice(0, 24);
    if (s) out.add(s);
  }
  return [...out];
}

const VALID_CAMOS = new Set(WEAPON_CAMOS.map((c) => c.id));

function cleanProfile(raw) {
  const base = defaultProfile();
  if (!raw || typeof raw !== 'object') return base;
  return {
    bio: String(raw.bio || '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, 80),
    emblem: EMBLEMS.includes(raw.emblem) ? raw.emblem : 'auto',
    favMap: 'strasbourg',
    weaponCamo: VALID_CAMOS.has(raw.weaponCamo) ? raw.weaponCamo : 'standard',
    achievements: cleanAchievements(raw.achievements),
    trophies: Math.max(0, Math.floor(Number(raw.trophies) || 0)),
    mapStats: cleanMapStats(raw.mapStats),
    settings: raw.settings && typeof raw.settings === 'object' ? { ...raw.settings } : null,
    keybinds: raw.keybinds && typeof raw.keybinds === 'object' ? { ...raw.keybinds } : null,
    prefsUpdatedAt: Math.max(0, Math.floor(Number(raw.prefsUpdatedAt) || 0)),
  };
}

function readLocalJson(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function readLocalTrophies() {
  const o = readLocalJson('zombie_trophy');
  return Math.max(0, Math.floor(Number(o?.n) || 0));
}

export function xpNeededForLevel(lv) {
  const A = CONFIG.account;
  return Math.round(A.xpBase * Math.pow(Math.max(1, lv), A.xpPow));
}

export function totalXpForLevel(targetLevel) {
  let sum = 0;
  const maxLv = Math.min(CONFIG.account.maxLevel, Math.max(1, targetLevel | 0));
  for (let lv = 1; lv < maxLv; lv++) sum += xpNeededForLevel(lv);
  return sum;
}

export function levelInfo(totalXp) {
  const A = CONFIG.account;
  let xp = Math.max(0, Math.floor(totalXp || 0));
  let level = 1;
  while (level < A.maxLevel) {
    const req = xpNeededForLevel(level);
    if (xp < req) break;
    xp -= req;
    level++;
  }
  const isMax = level >= A.maxLevel;
  const reqXp = isMax ? xpNeededForLevel(A.maxLevel) : xpNeededForLevel(level);
  const curXp = isMax ? reqXp : xp;
  const pct = isMax ? 100 : Math.min(100, Math.round((curXp / Math.max(1, reqXp)) * 100));

  let rank = A.ranks[0];
  let nextRank = null;
  for (let i = 0; i < A.ranks.length; i++) {
    if (A.ranks[i].level <= level) {
      rank = A.ranks[i];
      nextRank = A.ranks[i + 1] || null;
    }
  }
  return { level, rank, nextRank, curXp, reqXp, pct, isMax, totalXp: Math.max(0, Math.floor(totalXp || 0)) };
}

function fmtDuration(sec) {
  const s = Math.max(0, Math.floor(sec || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`;
  if (m > 0) return `${m} min ${String(s % 60).padStart(2, '0')}s`;
  return `${s}s`;
}

function fmtTimeShort(iso) {
  if (!iso) return '—';
  try {
    const d = new Date(iso);
    return d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '—';
  }
}

function mergeLocalAndServer(local, remote) {
  const a = cleanStats(local?.stats);
  const b = cleanStats(remote?.stats);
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

  const map = new Map();
  for (const m of [...(local?.history || []), ...(remote?.history || [])]) {
    if (!m || typeof m !== 'object') continue;
    const k = m.id || `${m.date}-${m.round}-${m.kills}`;
    if (!map.has(k)) map.set(k, m);
  }
  const history = [...map.values()]
    .sort((x, y) => String(y.date || '').localeCompare(String(x.date || '')))
    .slice(0, 12);

  const pa = cleanProfile(local?.profile);
  const pb = cleanProfile(remote?.profile);
  const mapStats = defaultMapStats();
  mapStats.strasbourg = {
    bestRound: Math.max(pa.mapStats.strasbourg.bestRound, pb.mapStats.strasbourg.bestRound),
    kills: Math.max(pa.mapStats.strasbourg.kills, pb.mapStats.strasbourg.kills),
    games: Math.max(pa.mapStats.strasbourg.games, pb.mapStats.strasbourg.games),
    victories: Math.max(pa.mapStats.strasbourg.victories, pb.mapStats.strasbourg.victories),
  };
  mapStats.strasbourg.victories = Math.min(mapStats.strasbourg.victories, mapStats.strasbourg.games);
  const useRemotePrefs = pb.prefsUpdatedAt > pa.prefsUpdatedAt;
  const profile = {
    bio: useRemotePrefs ? pb.bio : (pa.bio || pb.bio),
    emblem: useRemotePrefs ? pb.emblem : (pa.emblem !== 'auto' ? pa.emblem : pb.emblem),
    favMap: useRemotePrefs ? pb.favMap : pa.favMap,
    weaponCamo: useRemotePrefs ? pb.weaponCamo : (pa.weaponCamo || pb.weaponCamo),
    achievements: [...new Set([...pa.achievements, ...pb.achievements])],
    trophies: Math.max(pa.trophies, pb.trophies, readLocalTrophies()),
    mapStats,
    settings: useRemotePrefs ? (pb.settings || pa.settings) : (pa.settings || pb.settings),
    keybinds: useRemotePrefs ? (pb.keybinds || pa.keybinds) : (pa.keybinds || pb.keybinds),
    prefsUpdatedAt: Math.max(pa.prefsUpdatedAt, pb.prefsUpdatedAt),
  };

  return { stats, history, profile };
}

export function installAccount(game, { hud, sfx, onProfileChange, onLevelChange }) {
  const A = CONFIG.account;
  const state = {
    mode: 'guest', // 'guest' | 'account'
    username: null,
    token: null,
    stats: defaultStats(),
    history: [],
    profile: defaultProfile(),
    syncStatus: 'local', // 'synced' | 'syncing' | 'local' | 'reauth'
    storage: 'local', // 'neon' | 'json' | 'local'
    serverPersistent: null, // true (Neon) | false (ephemeral JSON) | null (unknown)
    lastSync: null,
  };

  let session = {
    active: false,
    finished: false,
    xpGained: 0,
    startLevel: 1,
    startTime: 0,
    lastRoundAwarded: 0,
  };

  let modalOpen = false;
  let activeTab = 'profile'; // 'profile' | 'leaderboard' | 'auth'
  let leaderboardData = { loading: false, storage: null, sort: 'xp', players: [], err: null };
  let authMsg = null; // { kind: 'ok'|'err'|'info', text }
  let saveTimer = null;
  let syncTimer = null;
  let dirtySync = false;

  const unlockedBetween = (prevLv, nextLv) => CHARACTERS.filter((ch, idx) => {
    const req = charStatsOf(idx).unlockLevel || 1;
    return req > prevLv && req <= nextLv;
  });

  function snapshotPrefsIntoProfile(bumpTs = false) {
    const curSettings = readLocalJson('zombie_settings');
    const curKeys = readLocalJson('zombie_keybinds');
    if (curSettings) state.profile.settings = curSettings;
    if (curKeys) state.profile.keybinds = curKeys;
    state.profile.trophies = Math.max(state.profile.trophies || 0, readLocalTrophies());
    state.profile.favMap = 'strasbourg';
    if (bumpTs) state.profile.prefsUpdatedAt = Date.now();
  }

  function applySyncedPrefsToLocal(profile) {
    if (!profile) return;
    if (profile.trophies > readLocalTrophies()) {
      try { localStorage.setItem('zombie_trophy', JSON.stringify({ n: profile.trophies })); } catch {}
    }
    if (profile.settings && typeof profile.settings === 'object') {
      const localS = readLocalJson('zombie_settings');
      if (!localS || (profile.prefsUpdatedAt && profile.prefsUpdatedAt > (state.profile.prefsUpdatedAt || 0))) {
        try { localStorage.setItem('zombie_settings', JSON.stringify(profile.settings)); } catch {}
      }
    }
    if (profile.keybinds && typeof profile.keybinds === 'object') {
      const localK = readLocalJson('zombie_keybinds');
      if (!localK || (profile.prefsUpdatedAt && profile.prefsUpdatedAt > (state.profile.prefsUpdatedAt || 0))) {
        try { localStorage.setItem('zombie_keybinds', JSON.stringify(profile.keybinds)); } catch {}
      }
    }
  }

  // ------------------------------------------------ Double persistance locale
  function loadLocal() {
    const raw = readLocalJson(STORAGE_KEY) || readLocalJson(BACKUP_KEY);
    if (raw && typeof raw === 'object') {
      state.mode = raw.mode === 'account' && raw.username ? 'account' : 'guest';
      state.username = raw.username || null;
      state.token = raw.token || null;
      state.stats = cleanStats(raw.stats);
      state.history = Array.isArray(raw.history) ? raw.history.slice(0, 12) : [];
      state.profile = cleanProfile(raw.profile);
      state.lastSync = raw.lastSync || null;
      state.syncStatus = 'local';
    }
    snapshotPrefsIntoProfile(false);
  }

  function buildPayloadObject() {
    snapshotPrefsIntoProfile(false);
    return {
      stats: state.stats,
      history: state.history,
      charPref: game.charPref || 0,
      profile: state.profile,
    };
  }

  function saveLocal() {
    const snap = JSON.stringify({
      v: 2,
      mode: state.mode,
      username: state.username,
      token: state.token,
      stats: state.stats,
      history: state.history,
      profile: state.profile,
      charPref: game.charPref || 0,
      lastSync: state.lastSync,
    });
    try { localStorage.setItem(STORAGE_KEY, snap); } catch {}
    try { localStorage.setItem(BACKUP_KEY, snap); } catch {}
  }

  function scheduleSave(withSync = false) {
    dirtySync = true;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveLocal, 350);
    if (withSync && state.mode === 'account' && state.token) {
      clearTimeout(syncTimer);
      syncTimer = setTimeout(() => { account.syncNow(true); }, 2000);
    }
  }

  // Flush garanti lors de la fermeture/masquage d'onglet (keepalive survit à la fermeture)
  function flushOnExit() {
    saveLocal();
    if (dirtySync && state.mode === 'account' && state.token && state.syncStatus !== 'reauth') {
      dirtySync = false;
      try {
        fetch('/api/account/sync', {
          method: 'POST',
          keepalive: true,
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${state.token}`,
          },
          body: JSON.stringify(buildPayloadObject()),
        }).catch(() => {});
      } catch {}
    }
  }

  // ------------------------------------------------ Requêtes API hybride
  async function api(path, body = null, method = 'POST') {
    const headers = {};
    if (body != null) headers['Content-Type'] = 'application/json';
    if (state.token) headers.Authorization = `Bearer ${state.token}`;
    const res = await fetch(`/api/account/${path}`, {
      method,
      headers,
      body: body != null ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (data?.storage) {
      state.storage = data.storage;
      state.serverPersistent = data.storage === 'neon';
    }
    return { ok: res.ok, status: res.status, data };
  }

  function applyServerUser(user, token = null) {
    if (token) state.token = token;
    state.mode = 'account';
    state.username = user.username;
    const prevPrefsTs = state.profile.prefsUpdatedAt || 0;
    const merged = mergeLocalAndServer(state, user);
    if (merged.profile.prefsUpdatedAt > prevPrefsTs) applySyncedPrefsToLocal(merged.profile);
    state.stats = merged.stats;
    state.history = merged.history;
    state.profile = merged.profile;
    state.syncStatus = 'synced';
    state.lastSync = new Date().toISOString();
    dirtySync = false;
    saveLocal();
    onProfileChange?.({ username: state.username, charPref: user.charPref, profile: state.profile });
    onLevelChange?.(levelInfo(state.stats.xp).level);
    renderAll();
  }

  function currentEmblem(info) {
    return state.profile.emblem && state.profile.emblem !== 'auto' ? state.profile.emblem : info.rank.icon;
  }

  // ------------------------------------------------ Gain d'XP & niveaux
  function grantXp(amount, label = null) {
    const add = Math.max(0, Math.floor(amount || 0));
    if (!add) return;
    const before = levelInfo(state.stats.xp);
    state.stats.xp += add;
    if (session.active) session.xpGained += add;
    const after = levelInfo(state.stats.xp);

    if (after.level > before.level) {
      onLevelChange?.(after.level);
      if (game.started && !game.over) {
        const newly = unlockedBetween(before.level, after.level);
        sfx.powerup?.();
        const extra = newly.length
          ? ` · 🔓 ${newly.map((c) => c.name).join(', ')} DÉBLOQUÉ${newly.length > 1 ? 'S' : ''} !`
          : '';
        hud.announce(`NIVEAU ${after.level} !`, `${after.rank.icon} ${after.rank.name.toUpperCase()}${extra}`, newly.length ? 4400 : 3400);
        const newAtts = Object.values(CONFIG.attachments?.defs || {})
          .filter((d) => (d.unlockLevel ?? 1) > before.level && (d.unlockLevel ?? 1) <= after.level)
          .map((d) => d.short || d.name);
        if (newAtts.length) {
          const shown = newAtts.slice(0, 3).join(', ') + (newAtts.length > 3 ? ` (+${newAtts.length - 3})` : '');
          hud.toast(`🔧 Atelier [T] débloqué : ${shown}`, 3400);
        }
      }
      scheduleSave(true);
    } else {
      if (label && game.started && !game.over) hud.toast(`+${add} XP · ${label}`, 2200);
      scheduleSave(false);
    }
    renderTitleStrip();
  }

  // ------------------------------------------------ API publique sur game.account
  const account = game.account = {
    get state() { return state; },
    get open() { return modalOpen; },
    levelInfo: () => levelInfo(state.stats.xp),
    xpForLevel: (lv) => totalXpForLevel(lv),
    isCharUnlocked: (idx) => isCharUnlocked(idx, levelInfo(state.stats.xp).level, !!game.unlockAllChars),
    unlockedCharsCount: () => {
      const lv = levelInfo(state.stats.xp).level;
      return CHARACTERS.filter((_, i) => isCharUnlocked(i, lv, !!game.unlockAllChars)).length;
    },
    nextUnlockChar: () => {
      const lv = levelInfo(state.stats.xp).level;
      for (let i = 0; i < CHARACTERS.length; i++) {
        if (!isCharUnlocked(i, lv, !!game.unlockAllChars)) {
          const st = charStatsOf(i);
          const needXp = Math.max(0, totalXpForLevel(st.unlockLevel) - state.stats.xp);
          return { index: i, ch: CHARACTERS[i], stats: st, needXp };
        }
      }
      return null;
    },

    onSettingsChanged() {
      snapshotPrefsIntoProfile(true);
      scheduleSave(true);
    },

    beginSession() {
      const info = levelInfo(state.stats.xp);
      session = {
        active: true,
        finished: false,
        xpGained: 0,
        startLevel: info.level,
        startTime: Date.now(),
        lastRoundAwarded: 0,
      };
    },

    get stats() { return state.stats; },
    getCamo() { return state.profile.weaponCamo || 'standard'; },
    setCamo(camoId) {
      if (!VALID_CAMOS.has(camoId)) return;
      state.profile.weaponCamo = camoId;
      state.profile.prefsUpdatedAt = Date.now();
      scheduleSave(true);
    },
    unlockAchievement(id) {
      if (!id) return false;
      const set = new Set(state.profile.achievements || []);
      if (set.has(id)) return false;
      set.add(id);
      state.profile.achievements = [...set];
      checkAchievements();
      scheduleSave(true);
      return true;
    },

    onKill({ count = 1, head = false, boss = false } = {}) {
      if (!session.active) account.beginSession();
      const n = Math.max(1, count | 0);
      state.stats.kills += n;
      const ms = state.profile.mapStats.strasbourg;
      if (ms) ms.kills += n;
      if (head) state.stats.headshots += 1;
      const xp = boss
        ? A.xp.bossKill
        : n * A.xp.kill + (head ? A.xp.headshotBonus : 0);
      grantXp(xp, boss ? 'Boss éliminé' : null);
      checkAchievements();
    },

    onRoundReached(roundNum) {
      const r = roundNum | 0;
      if (r <= 0) return;
      if (!session.active) account.beginSession();
      if (r > state.stats.bestRound) state.stats.bestRound = r;
      const ms = state.profile.mapStats.strasbourg;
      if (ms && r > ms.bestRound) ms.bestRound = r;
      const cleared = r - 1;
      if (cleared > 0 && cleared > session.lastRoundAwarded) {
        session.lastRoundAwarded = cleared;
        const xp = A.xp.roundBase + A.xp.roundStep * cleared;
        grantXp(xp, `Manche ${cleared} terminée`);
      }
      checkAchievements();
      scheduleSave(true);
    },

    onRevive() {
      if (!session.active) account.beginSession();
      state.stats.revives += 1;
      grantXp(A.xp.revive, 'Réanimation');
      checkAchievements();
      scheduleSave(true);
    },

    finishMatch({ victory = false, round = 0, kills = 0, headshots = 0, revives = 0, points = 0, duration = 0, multiplayer = false } = {}) {
      if (session.finished) return account.matchSummaryHtml();
      if (!session.active) account.beginSession();
      session.finished = true;

      const mapKey = 'strasbourg';
      const ms = state.profile.mapStats.strasbourg;
      if (victory) {
        state.stats.victories += 1;
        if (ms) ms.victories += 1;
        grantXp(A.xp.victory);
      }
      state.stats.games += 1;
      if (ms) {
        ms.games += 1;
        ms.bestRound = Math.max(ms.bestRound, round | 0);
      }
      state.stats.bestRound = Math.max(state.stats.bestRound, round | 0);
      state.stats.bestPoints = Math.max(state.stats.bestPoints, points | 0);
      checkAchievements();
      const dur = duration > 0 ? Math.floor(duration) : Math.max(1, Math.floor((Date.now() - session.startTime) / 1000));
      state.stats.timePlayed += dur;

      const entry = {
        id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        date: new Date().toISOString(),
        mode: multiplayer ? 'coop' : 'solo',
        map: mapKey,
        round: round | 0,
        kills: kills | 0,
        headshots: headshots | 0,
        points: points | 0,
        xpGained: session.xpGained | 0,
        victory: Boolean(victory),
        duration: dur,
      };
      state.history = [entry, ...state.history].slice(0, 12);
      snapshotPrefsIntoProfile(false);
      saveLocal();
      if (state.mode === 'account' && state.token) account.syncNow(true);
      renderAll();
      return account.matchSummaryHtml();
    },

    matchSummaryHtml() {
      const info = levelInfo(state.stats.xp);
      const lvUp = info.level > session.startLevel
        ? ` <span style="color:#4ade80;font-weight:bold">▲ NIVEAU ${info.level} !</span>`
        : '';
      const newly = unlockedBetween(session.startLevel, info.level);
      const unlockLine = newly.length
        ? `<span style="color:#ffd24a;font-weight:bold">🔓 Débloqué${newly.length > 1 ? 's' : ''} : ${newly.map((c) => esc(c.name)).join(', ')} !</span>`
        : '';
      return `<div class="acc-end-pill">`
        + `<span class="acc-end-xp">+${session.xpGained.toLocaleString('fr-FR')} XP</span>`
        + `<span>${currentEmblem(info)} Niv. ${info.level} · <b style="color:${info.rank.color}">${esc(info.rank.name)}</b>${lvUp}</span>`
        + unlockLine
        + `<div class="acc-end-bar"><i style="width:${info.pct}%"></i></div>`
        + `</div>`;
    },

    updateCustomization({ bio, emblem }) {
      if (typeof bio === 'string') state.profile.bio = bio.replace(/[\r\n\t]+/g, ' ').trim().slice(0, 80);
      if (EMBLEMS.includes(emblem)) state.profile.emblem = emblem;
      snapshotPrefsIntoProfile(true);
      saveLocal();
      authMsg = { kind: 'ok', text: 'Profil personnalisé et sauvegardé !' };
      if (state.mode === 'account' && state.token) account.syncNow(true);
      renderAll();
    },

    async register(username, password) {
      authMsg = { kind: 'info', text: 'Création du compte…' };
      renderModal();
      try {
        const res = await api('register', {
          username,
          password,
          profile: buildPayloadObject(),
        });
        if (!res.ok) {
          authMsg = { kind: 'err', text: res.data?.error || 'Impossible de créer le compte.' };
          renderModal();
          return false;
        }
        applyServerUser(res.data.user, res.data.token);
        authMsg = {
          kind: 'ok',
          text: state.storage === 'neon'
            ? `Compte « ${state.username} » sauvegardé sur Neon PostgreSQL !`
            : `Compte « ${state.username} » créé et progression importée !`,
        };
        activeTab = 'profile';
        renderAll();
        return true;
      } catch {
        authMsg = { kind: 'err', text: 'Serveur inaccessible : votre progression reste sauvegardée localement.' };
        renderModal();
        return false;
      }
    },

    async login(username, password) {
      authMsg = { kind: 'info', text: 'Connexion en cours…' };
      renderModal();
      try {
        const sameLocal = state.username && state.username.toLowerCase() === String(username || '').trim().toLowerCase();
        const res = await api('login', {
          username,
          password,
          restoreIfMissing: Boolean(sameLocal),
          profile: sameLocal ? buildPayloadObject() : undefined,
        });
        if (!res.ok) {
          authMsg = { kind: 'err', text: res.data?.error || 'Connexion refusée.' };
          renderModal();
          return false;
        }
        if (!sameLocal) {
          state.stats = cleanStats(res.data.user.stats);
          state.history = Array.isArray(res.data.user.history) ? res.data.user.history.slice(0, 12) : [];
          state.profile = cleanProfile(res.data.user.profile);
          applySyncedPrefsToLocal(state.profile);
        }
        applyServerUser(res.data.user, res.data.token);
        authMsg = {
          kind: 'ok',
          text: res.data.restored
            ? 'Profil local restauré et re-synchronisé sur le serveur !'
            : `Bon retour, ${state.username} ! (${state.storage === 'neon' ? 'Neon DB' : 'Serveur'})`,
        };
        activeTab = 'profile';
        renderAll();
        return true;
      } catch {
        authMsg = { kind: 'err', text: 'Serveur inaccessible pour le moment.' };
        renderModal();
        return false;
      }
    },

    async changePassword(currentPassword, newPassword) {
      authMsg = { kind: 'info', text: 'Mise à jour du mot de passe…' };
      renderModal();
      try {
        const res = await api('password', { currentPassword, newPassword });
        if (!res.ok) {
          authMsg = { kind: 'err', text: res.data?.error || 'Impossible de changer le mot de passe.' };
          renderModal();
          return false;
        }
        if (res.data?.token) state.token = res.data.token;
        saveLocal();
        authMsg = { kind: 'ok', text: 'Mot de passe mis à jour avec succès !' };
        renderModal();
        return true;
      } catch {
        authMsg = { kind: 'err', text: 'Serveur inaccessible.' };
        renderModal();
        return false;
      }
    },

    async syncNow(silent = false) {
      if (state.mode !== 'account' || !state.token) {
        saveLocal();
        state.syncStatus = 'local';
        if (!silent) { authMsg = { kind: 'info', text: 'Progression sauvegardée localement sur cet appareil.' }; renderModal(); }
        return false;
      }
      state.syncStatus = 'syncing';
      renderTitleStrip();
      try {
        const res = await api('sync', buildPayloadObject());
        if (res.status === 401) {
          state.syncStatus = 'reauth';
          saveLocal();
          if (!silent) authMsg = { kind: 'err', text: 'Session expirée après redémarrage serveur. Reconnectez-vous ci-dessous pour ré-envoyer votre sauvegarde locale.' };
          renderAll();
          return false;
        }
        if (!res.ok) {
          state.syncStatus = 'local';
          renderAll();
          return false;
        }
        applyServerUser(res.data.user);
        if (!silent) {
          authMsg = {
            kind: 'ok',
            text: state.storage === 'neon'
              ? 'Profil complet synchronisé dans Neon PostgreSQL !'
              : 'Profil synchronisé avec le serveur.',
          };
          renderModal();
        }
        return true;
      } catch {
        state.syncStatus = 'local';
        renderAll();
        return false;
      }
    },

    logout() {
      state.mode = 'guest';
      state.token = null;
      state.syncStatus = 'local';
      saveLocal();
      authMsg = { kind: 'info', text: 'Déconnecté : votre progression locale reste conservée en mode Invité.' };
      activeTab = 'auth';
      onLevelChange?.(levelInfo(state.stats.xp).level);
      renderAll();
    },

    exportBackupObject() {
      snapshotPrefsIntoProfile(false);
      return {
        v: 2,
        exportedAt: new Date().toISOString(),
        username: state.username || game.playerName || 'Joueur',
        stats: state.stats,
        history: state.history,
        profile: state.profile,
        charPref: game.charPref || 0,
      };
    },

    exportBackup() {
      return 'ZS1:' + btoa(unescape(encodeURIComponent(JSON.stringify(account.exportBackupObject()))));
    },

    downloadBackupFile() {
      const obj = account.exportBackupObject();
      const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const safeName = String(obj.username || 'survivant').replace(/[^a-zA-Z0-9_-]/g, '_');
      a.href = url;
      a.download = `zombie-survival-${safeName}-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      authMsg = { kind: 'ok', text: 'Fichier de sauvegarde .json téléchargé !' };
      renderModal();
    },

    importBackupObject(parsed) {
      if (!parsed || typeof parsed !== 'object' || !parsed.stats) {
        authMsg = { kind: 'err', text: 'Fichier de sauvegarde invalide.' };
        renderModal();
        return false;
      }
      const merged = mergeLocalAndServer(state, parsed);
      state.stats = merged.stats;
      state.history = merged.history;
      state.profile = merged.profile;
      applySyncedPrefsToLocal(state.profile);
      saveLocal();
      if (state.mode === 'account' && state.token) account.syncNow(true);
      authMsg = { kind: 'ok', text: 'Sauvegarde complète importée et fusionnée avec succès !' };
      onProfileChange?.({ username: state.username, charPref: parsed.charPref, profile: state.profile });
      onLevelChange?.(levelInfo(state.stats.xp).level);
      renderAll();
      return true;
    },

    importBackup(code) {
      const s = String(code || '').trim();
      if (s.startsWith('{')) {
        try { return account.importBackupObject(JSON.parse(s)); }
        catch { authMsg = { kind: 'err', text: 'JSON invalide.' }; renderModal(); return false; }
      }
      if (!s.startsWith('ZS1:')) {
        authMsg = { kind: 'err', text: 'Code invalide (doit commencer par ZS1: ou être un fichier .json).' };
        renderModal();
        return false;
      }
      try {
        const parsed = JSON.parse(decodeURIComponent(escape(atob(s.slice(4)))));
        return account.importBackupObject(parsed);
      } catch {
        authMsg = { kind: 'err', text: 'Impossible de lire ce code de sauvegarde.' };
        renderModal();
        return false;
      }
    },

    openModal(tab = 'profile') {
      modalOpen = true;
      activeTab = tab;
      authMsg = null;
      const modal = document.getElementById('accountModal');
      if (modal) modal.classList.remove('hidden');
      if (tab === 'leaderboard') fetchLeaderboard();
      else renderModal();
    },

    closeModal() {
      if (!modalOpen) return;
      modalOpen = false;
      const modal = document.getElementById('accountModal');
      if (modal) modal.classList.add('hidden');
    },
  };

  function checkAchievements() {
    const owned = new Set(state.profile.achievements || []);
    let added = 0;
    for (const a of ACHIEVEMENTS) {
      if (owned.has(a.id)) continue;
      if (a.check(state.stats, owned)) {
        owned.add(a.id);
        added++;
        hud?.toast?.(`🏆 Succès débloqué : ${a.icon} ${a.name}`, 3200);
        sfx?.perk?.();
      }
    }
    if (added > 0) {
      state.profile.achievements = [...owned];
      state.profile.trophies = Math.max(state.profile.trophies || 0, owned.size);
    }
  }

  async function fetchLeaderboard(sortOverride = null) {
    const sort = sortOverride || leaderboardData.sort || 'xp';
    leaderboardData = { ...leaderboardData, sort, loading: true, err: null };
    renderModal();
    try {
      const res = await api(`leaderboard?sort=${encodeURIComponent(sort)}`, null, 'GET');
      if (!res.ok) {
        leaderboardData = { loading: false, storage: null, sort, players: [], err: 'Classement indisponible.' };
      } else {
        leaderboardData = { loading: false, storage: res.data?.storage || 'json', sort: res.data?.sort || sort, players: res.data?.players || [], err: null };
      }
    } catch {
      leaderboardData = { loading: false, storage: null, sort, players: [], err: 'Serveur inaccessible.' };
    }
    renderModal();
  }

  // ------------------------------------------------ Rendu UI (Hub + Modale)
  function syncBadgeHtml() {
    if (state.mode === 'account' && state.syncStatus === 'synced') {
      return state.storage === 'neon'
        ? '<span class="acc-sync ok" style="border-color:rgba(34,211,238,0.65);color:#67e8f9;background:rgba(8,51,68,0.65)">⚡ Neon DB</span>'
        : '<span class="acc-sync ok">☁ Serveur</span>';
    }
    if (state.mode === 'account' && state.syncStatus === 'syncing') return '<span class="acc-sync">↻ Synchro…</span>';
    if (state.mode === 'account' && state.syncStatus === 'reauth') return '<span class="acc-sync warn">⚠ Reconnexion</span>';
    return '<span class="acc-sync local">💾 Local</span>';
  }

  function renderTitleStrip() {
    const info = levelInfo(state.stats.xp);
    const name = state.mode === 'account' && state.username ? state.username : `${game.playerName || 'Joueur'} (Invité)`;
    const iconEl = document.getElementById('accStripIcon');
    const nameEl = document.getElementById('accStripName');
    const rankEl = document.getElementById('accStripRank');
    const xpEl = document.getElementById('accStripXp');
    const fillEl = document.getElementById('accStripFill');
    const syncEl = document.getElementById('accStripSync');
    if (iconEl) iconEl.textContent = currentEmblem(info);
    if (nameEl) nameEl.textContent = name;
    if (rankEl) {
      rankEl.textContent = `NIV. ${info.level} · ${info.rank.name.toUpperCase()}`;
      rankEl.style.color = info.rank.color;
    }
    if (xpEl) xpEl.textContent = info.isMax ? `${info.totalXp.toLocaleString('fr-FR')} XP (MAX)` : `${info.curXp.toLocaleString('fr-FR')} / ${info.reqXp.toLocaleString('fr-FR')} XP`;
    if (fillEl) fillEl.style.width = `${info.pct}%`;
    if (syncEl) syncEl.innerHTML = syncBadgeHtml();
  }

  function renderModal() {
    const modal = document.getElementById('accountModal');
    if (!modal || !modalOpen) return;
    const info = levelInfo(state.stats.xp);
    const st = state.stats;
    const ms = state.profile.mapStats || defaultMapStats();
    const hsRate = st.kills > 0 ? Math.round((st.headshots / st.kills) * 100) : 0;
    const displayName = state.mode === 'account' && state.username ? state.username : (game.playerName || 'Joueur');
    const modeTag = state.mode === 'account' ? 'COMPTE ENREGISTRÉ' : 'MODE INVITÉ';

    const msgHtml = authMsg
      ? `<div class="acc-msg ${authMsg.kind}">${esc(authMsg.text)}</div>`
      : '';

    const storageBannerHtml = state.serverPersistent === true
      ? `<div class="acc-msg ok" style="border-color:rgba(34,211,238,0.45);background:rgba(8,51,68,0.45);color:#a5f3fc">⚡ <b>Base Neon PostgreSQL active</b> — vos comptes, stats, réglages et classements sont permanents (zéro perte au redémarrage du serveur).</div>`
      : state.serverPersistent === false
        ? `<div class="acc-msg info" style="border-color:rgba(251,191,36,0.45);background:rgba(120,53,15,0.35);color:#fde68a">⚠ <b>Stockage serveur temporaire (JSON)</b> — réservé à un test local jetable. En production, <code>DATABASE_URL</code> (Neon PostgreSQL) est obligatoire pour éviter toute perte au redémarrage. Vos données restent copiées en local et exportables en <code>.json</code>.</div>`
        : '';

    const histHtml = state.history.length
      ? `<table class="acc-hist-table">
          <thead><tr><th>DATE</th><th>CARTE</th><th>MODE</th><th>MANCHE</th><th>ÉLIM.</th><th>XP</th><th>ISSUE</th></tr></thead>
          <tbody>
            ${state.history.slice(0, 8).map((m) => {
              const d = m.date ? m.date.slice(5, 16).replace('T', ' ') : '—';
              const mapLabel = '⛪ Strasbourg';
              const resBadge = m.victory
                ? '<span class="acc-res win">VICTOIRE</span>'
                : '<span class="acc-res loss">ÉLIMINÉ</span>';
              return `<tr>
                <td>${esc(d)}</td>
                <td>${mapLabel}</td>
                <td>${m.mode === 'coop' ? 'Co-op' : 'Solo'}</td>
                <td><b>${m.round}</b></td>
                <td>${m.kills}</td>
                <td class="acc-xp-col">+${m.xpGained}</td>
                <td>${resBadge}</td>
              </tr>`;
            }).join('')}
          </tbody>
        </table>`
      : `<div class="acc-empty">Aucune partie enregistrée pour l'instant. Lancez une partie pour commencer votre carrière !</div>`;

    const unlockedCount = account.unlockedCharsCount();
    const charsLadderHtml = CHARACTERS.map((ch, idx) => {
      const cs = charStatsOf(idx);
      const ok = isCharUnlocked(idx, info.level, !!game.unlockAllChars);
      return `<div class="acc-char-pill ${ok ? 'ok' : 'locked'}" style="--cc:${ch.accent}" title="${esc(cs.trait)}">`
        + `<b>${ok ? '✓' : '🔒'} ${esc(ch.name)}</b>`
        + `<small>${ok ? `⚡ ${cs.power}` : `Niv. ${cs.unlockLevel}`}</small>`
        + `</div>`;
    }).join('');

    const emblemButtons = EMBLEMS.map((em) => {
      const active = state.profile.emblem === em;
      const label = em === 'auto' ? `${info.rank.icon} Auto` : em;
      return `<button type="button" class="btn acc-btn-sub" data-emblem="${em}" style="padding:4px 8px;font-size:13px;${active ? 'border-color:#22d3ee;background:rgba(8,51,68,0.75);color:#fff' : ''}">${label}</button>`;
    }).join('');

    const profileTabHtml = `
      <div class="acc-xp-hero">
        <div class="acc-xp-top">
          <div>
            <span class="acc-rank-pill" style="color:${info.rank.color};border-color:${info.rank.color}55">${currentEmblem(info)} NIVEAU ${info.level} · ${esc(info.rank.name.toUpperCase())}</span>
            ${state.profile.bio ? `<div style="margin-top:5px;font-size:12px;color:#cbd5e1;font-style:italic">« ${esc(state.profile.bio)} »</div>` : ''}
            ${info.nextRank ? `<small class="acc-next-rank">Prochain grade : ${info.nextRank.icon} ${esc(info.nextRank.name)} (Niv. ${info.nextRank.level})</small>` : '<small class="acc-next-rank">Grade maximal atteint !</small>'}
          </div>
          <div class="acc-xp-nums">
            <b>${info.totalXp.toLocaleString('fr-FR')} XP total</b>
            <span>${info.isMax ? 'NIVEAU MAX' : `${info.curXp.toLocaleString('fr-FR')} / ${info.reqXp.toLocaleString('fr-FR')} XP (${info.pct}%)`}</span>
          </div>
        </div>
        <div class="acc-xp-bar-lg"><i style="width:${info.pct}%"></i></div>
      </div>

      <div class="acc-section">
        <div class="acc-sec-title">🗺 RECORDS — STRASBOURG</div>
        <div style="display:grid;grid-template-columns:1fr;gap:10px">
          <div class="acc-stat" style="text-align:left;padding:10px 12px">
            <span style="color:#ffd24a;font-weight:bold">⛪ STRASBOURG — GRANDE ÎLE</span>
            <div style="margin-top:6px;font-size:12px;color:#e2e8f0;display:flex;justify-content:space-between">
              <span>Manche max : <b>${ms.strasbourg.bestRound}</b></span>
              <span>Élim. : <b>${ms.strasbourg.kills.toLocaleString('fr-FR')}</b></span>
              <span>Victoires : <b style="color:#4ade80">${ms.strasbourg.victories}</b></span>
            </div>
          </div>
        </div>
      </div>

      <div class="acc-section">
        <div class="acc-sec-title">👥 SURVIVANTS DÉBLOQUÉS (${unlockedCount} / ${CHARACTERS.length})</div>
        <div class="acc-chars-strip">${charsLadderHtml}</div>
      </div>

      <div class="acc-section">
        <div class="acc-sec-title">🏆 SUCCÈS &amp; TROPHÉES (${(state.profile.achievements || []).length} / ${ACHIEVEMENTS.length})</div>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:6px">
          ${ACHIEVEMENTS.map((a) => {
            const ok = (state.profile.achievements || []).includes(a.id) || a.check(st, new Set(state.profile.achievements || []));
            return `<div class="acc-stat" style="text-align:left;padding:7px 9px;opacity:${ok ? 1 : 0.55};border-color:${ok ? 'rgba(255,210,74,0.55)' : 'rgba(148,163,184,0.2)'}">
              <span style="font-size:12px;color:${ok ? '#ffd24a' : '#cbd5e1'};font-weight:700">${a.icon} ${esc(a.name)}${ok ? ' ✓' : ''}</span>
              <div style="font-size:10px;color:#94a3b8;margin-top:2px">${esc(a.desc)}</div>
            </div>`;
          }).join('')}
        </div>
      </div>

      <div class="acc-stats-grid">
        <div class="acc-stat"><span>MEILLEURE MANCHE</span><b>${st.bestRound}</b></div>
        <div class="acc-stat"><span>ZOMBIES ÉLIMINÉS</span><b>${st.kills.toLocaleString('fr-FR')}</b></div>
        <div class="acc-stat"><span>TIRS À LA TÊTE</span><b>${st.headshots.toLocaleString('fr-FR')} <small>(${hsRate}%)</small></b></div>
        <div class="acc-stat"><span>RÉANIMATIONS</span><b>${st.revives}</b></div>
        <div class="acc-stat"><span>PARTIES JOUÉES</span><b>${st.games}</b></div>
        <div class="acc-stat"><span>VICTOIRES · TROPHÉES</span><b style="color:#4ade80">${st.victories} · 🏆 ${state.profile.trophies || 0}</b></div>
        <div class="acc-stat"><span>TEMPS SURVÉCU</span><b>${fmtDuration(st.timePlayed)}</b></div>
        <div class="acc-stat"><span>RECORD DE POINTS</span><b style="color:#ffd24a">${st.bestPoints.toLocaleString('fr-FR')}</b></div>
      </div>

      <form class="acc-form-card" id="formAccCustomize" style="margin-top:12px">
        <div class="acc-sec-title">🎨 PERSONNALISER MON PROFIL</div>
        <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px">${emblemButtons}</div>
        <div class="acc-backup-row">
          <input type="text" id="accBioInput" maxlength="80" placeholder="Votre devise / bio (affichée dans le profil et le classement)…" value="${esc(state.profile.bio)}" />
          <button type="submit" class="btn acc-btn-primary">ENREGISTRER</button>
        </div>
      </form>

      <div class="acc-section" style="margin-top:12px">
        <div class="acc-sec-title">📜 DERNIÈRES PARTIES</div>
        ${histHtml}
      </div>
    `;

    const backupCardHtml = `
      <div class="acc-form-card">
        <div class="acc-sec-title">💾 SAUVEGARDE COMPLÈTE (.JSON &amp; CODE PORTABLE)</div>
        <p class="acc-form-note">Inclut votre XP, vos records par carte, vos réglages, vos touches et votre personnalisation. Utile pour sauvegarder sur disque ou transférer sur un autre PC.</p>
        <div class="acc-backup-row" style="margin-bottom:8px">
          <button type="button" class="btn acc-btn-primary" id="btnAccDownloadJson">⬇ TÉLÉCHARGER (.JSON)</button>
          <button type="button" class="btn acc-btn-sub" id="btnAccUploadJson">⬆ RESTAURER UN FICHIER (.JSON)</button>
          <input type="file" id="accFileInput" accept=".json,application/json" style="display:none" />
        </div>
        <div class="acc-backup-row">
          <button type="button" class="btn acc-btn-sub" id="btnAccExport">COPIER CODE ZS1</button>
          <input type="text" id="accImportInput" placeholder="Coller un code ZS1:…" autocomplete="off" />
          <button type="button" class="btn acc-btn-sub" id="btnAccImport">IMPORTER</button>
        </div>
      </div>
    `;

    const authTabHtml = state.mode === 'account'
      ? `
        ${storageBannerHtml}
        <div class="acc-connected-card">
          <div>
            <div class="acc-conn-title">Connecté en tant que <b style="color:#ffd24a">${esc(state.username)}</b></div>
            <div class="acc-conn-sub">Synchro auto à chaque manche, fin de partie, changement d'options et fermeture d'onglet · Dernière synchro : <b>${fmtTimeShort(state.lastSync)}</b></div>
          </div>
          <div class="acc-conn-actions">
            <button type="button" class="btn acc-btn-primary" id="btnAccSync">☁ SYNCHRONISER</button>
            <button type="button" class="btn acc-btn-danger" id="btnAccLogout">DÉCONNEXION</button>
          </div>
        </div>
        ${state.syncStatus === 'reauth' ? `
          <form class="acc-form-card" id="formAccReauth">
            <div class="acc-sec-title">🔄 RESYNCHRONISER APRÈS REDÉMARRAGE SERVEUR</div>
            <p class="acc-form-note">Votre progression locale complète (${st.xp.toLocaleString('fr-FR')} XP · Niv. ${info.level} + réglages) est intacte ! Saisissez votre mot de passe pour la ré-envoyer immédiatement sur le serveur.</p>
            <div class="acc-field"><label>Mot de passe</label><input type="password" id="accReauthPass" minlength="4" maxlength="128" required autocomplete="current-password" /></div>
            <button type="submit" class="btn acc-btn-primary">RECONNECTER &amp; RESTAURER</button>
          </form>
        ` : ''}
        ${backupCardHtml}
        <form class="acc-form-card" id="formAccPassword">
          <div class="acc-sec-title">🔒 CHANGER DE MOT DE PASSE</div>
          <div class="acc-backup-row">
            <input type="password" id="accOldPass" minlength="4" maxlength="128" required placeholder="Mot de passe actuel" autocomplete="current-password" />
            <input type="password" id="accNewPass" minlength="12" maxlength="128" required placeholder="Nouveau mot de passe (12+ car.)" autocomplete="new-password" />
            <button type="submit" class="btn acc-btn-sub">MODIFIER</button>
          </div>
        </form>
      `
      : `
        ${storageBannerHtml}
        <div class="acc-auth-grid">
          <form class="acc-form-card" id="formAccLogin">
            <div class="acc-sec-title">🔑 SE CONNECTER</div>
            <p class="acc-form-note">Retrouvez votre compte, votre niveau, vos réglages et vos statistiques de carrière.</p>
            <div class="acc-field"><label for="accLoginUser">Pseudo</label><input type="text" id="accLoginUser" maxlength="16" required autocomplete="username" placeholder="Ex: Survivor67" /></div>
            <div class="acc-field"><label for="accLoginPass">Mot de passe</label><input type="password" id="accLoginPass" minlength="4" maxlength="128" required autocomplete="current-password" placeholder="••••" /></div>
            <button type="submit" class="btn acc-btn-primary">CONNEXION</button>
          </form>

          <form class="acc-form-card" id="formAccRegister">
            <div class="acc-sec-title">✨ CRÉER UN COMPTE</div>
            <p class="acc-form-note">Votre progression actuelle (${st.xp.toLocaleString('fr-FR')} XP · Niv. ${info.level}) et vos réglages seront importés automatiquement.</p>
            <div class="acc-field"><label for="accRegUser">Pseudo (3–16 car.)</label><input type="text" id="accRegUser" minlength="3" maxlength="16" required autocomplete="username" value="${esc(game.playerName || '')}" /></div>
            <div class="acc-field"><label for="accRegPass">Mot de passe (12+ car.)</label><input type="password" id="accRegPass" minlength="12" maxlength="128" required autocomplete="new-password" placeholder="Minimum 12 caractères" /></div>
            <button type="submit" class="btn acc-btn-go">CRÉER &amp; LIER MON PROFIL</button>
          </form>
        </div>
        ${backupCardHtml}
      `;

    const lbRows = leaderboardData.players.map((pl, idx) => {
      const lv = levelInfo(pl.xp);
      const medal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`;
      const em = pl.emblem && pl.emblem !== 'auto' ? pl.emblem : lv.rank.icon;
      const isMe = state.username && pl.username.toLowerCase() === state.username.toLowerCase();
      return `<tr${isMe ? ' style="background:rgba(34,211,238,0.12)"' : ''}${pl.bio ? ` title="${esc(pl.bio)}"` : ''}>
        <td><b>${medal}</b></td>
        <td><b style="color:${isMe ? '#67e8f9' : '#f8fafc'}">${em} ${esc(pl.username)}</b></td>
        <td><span style="color:${lv.rank.color}">Niv. ${lv.level}</span></td>
        <td><b>${pl.bestRound}</b></td>
        <td>${pl.kills.toLocaleString('fr-FR')}</td>
        <td class="acc-xp-col">${pl.xp.toLocaleString('fr-FR')} XP</td>
      </tr>`;
    }).join('');
    const lbSource = leaderboardData.storage === 'neon' ? '⚡ Base Neon PostgreSQL' : '☁ Serveur actif';
    const lbSort = leaderboardData.sort || 'xp';
    const lbFilterBtns = [
      ['xp', 'XP'],
      ['bestRound', 'MANCHE MAX'],
      ['kills', 'ÉLIM.'],
      ['victories', 'VICTOIRES'],
    ].map(([k, lbl]) => `<button type="button" class="btn acc-btn-sub" data-lb-sort="${k}" style="padding:3px 9px;font-size:10px;border-color:${lbSort === k ? '#ffd24a' : 'rgba(148,163,184,0.35)'};color:${lbSort === k ? '#ffd24a' : '#cbd5e1'}">${lbl}</button>`).join('');
    const leaderboardTabHtml = `
      <div class="acc-section">
        <div class="acc-sec-title" style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
          <span>🏆 CLASSEMENT DES SURVIVANTS (${lbSource})</span>
          <div style="display:flex;gap:5px;align-items:center;flex-wrap:wrap">
            ${lbFilterBtns}
            <button type="button" class="btn acc-btn-sub" id="btnAccLbRefresh" style="padding:4px 10px;font-size:11px">↻</button>
          </div>
        </div>
        ${leaderboardData.loading
          ? '<div class="acc-empty">Chargement du classement…</div>'
          : leaderboardData.err
            ? `<div class="acc-empty">${esc(leaderboardData.err)}</div>`
            : lbRows
              ? `<table class="acc-hist-table">
                  <thead><tr><th>RANG</th><th>SURVIVANT</th><th>NIVEAU</th><th>RECORD</th><th>ÉLIM.</th><th>XP</th></tr></thead>
                  <tbody>${lbRows}</tbody>
                </table>`
              : '<div class="acc-empty">Aucun survivant classé pour l\'instant. Créez un compte pour entrer dans le classement !</div>'}
      </div>
    `;

    modal.innerHTML = `
      <div class="acc-dialog">
        <div class="acc-header">
          <div class="acc-head-left">
            <div class="acc-emblem" style="border-color:${info.rank.color}88">${currentEmblem(info)}</div>
            <div>
              <div class="acc-head-name">${esc(displayName)} <span class="acc-mode-tag">${modeTag}</span> ${syncBadgeHtml()}</div>
              <div class="acc-head-sub">Niv. ${info.level} · ${esc(info.rank.name)} · Carrière Strasbourg</div>
            </div>
          </div>
          <button type="button" class="acc-close" id="btnAccClose" title="Fermer (Échap)">✕</button>
        </div>

        <div class="acc-tabs">
          <button type="button" class="acc-tab ${activeTab === 'profile' ? 'active' : ''}" data-acc-tab="profile">📊 PROFIL &amp; CARRIÈRE</button>
          <button type="button" class="acc-tab ${activeTab === 'leaderboard' ? 'active' : ''}" data-acc-tab="leaderboard">🏆 CLASSEMENT</button>
          <button type="button" class="acc-tab ${activeTab === 'auth' ? 'active' : ''}" data-acc-tab="auth">🔐 COMPTE &amp; SAUVEGARDE</button>
        </div>

        <div class="acc-body">
          ${msgHtml}
          ${activeTab === 'profile' ? profileTabHtml : activeTab === 'leaderboard' ? leaderboardTabHtml : authTabHtml}
        </div>
      </div>
    `;

    // Événements internes de la modale
    modal.querySelector('#btnAccClose')?.addEventListener('click', () => account.closeModal());
    modal.querySelectorAll('[data-acc-tab]').forEach((b) => {
      b.addEventListener('click', () => {
        activeTab = b.dataset.accTab;
        authMsg = null;
        if (activeTab === 'leaderboard') fetchLeaderboard();
        else renderModal();
      });
    });
    modal.querySelector('#btnAccLbRefresh')?.addEventListener('click', () => fetchLeaderboard());
    modal.querySelectorAll('[data-lb-sort]').forEach((b) => {
      b.addEventListener('click', () => fetchLeaderboard(b.dataset.lbSort));
    });

    // Personnalisation du profil (emblème + bio)
    modal.querySelectorAll('[data-emblem]').forEach((b) => {
      b.addEventListener('click', () => {
        const bioVal = modal.querySelector('#accBioInput')?.value ?? state.profile.bio;
        account.updateCustomization({ bio: bioVal, emblem: b.dataset.emblem });
      });
    });
    modal.querySelector('#formAccCustomize')?.addEventListener('submit', (e) => {
      e.preventDefault();
      account.updateCustomization({ bio: modal.querySelector('#accBioInput')?.value || '', emblem: state.profile.emblem });
    });

    modal.querySelector('#formAccLogin')?.addEventListener('submit', (e) => {
      e.preventDefault();
      account.login(modal.querySelector('#accLoginUser').value, modal.querySelector('#accLoginPass').value);
    });
    modal.querySelector('#formAccRegister')?.addEventListener('submit', (e) => {
      e.preventDefault();
      account.register(modal.querySelector('#accRegUser').value, modal.querySelector('#accRegPass').value);
    });
    modal.querySelector('#formAccReauth')?.addEventListener('submit', (e) => {
      e.preventDefault();
      account.login(state.username, modal.querySelector('#accReauthPass').value);
    });
    modal.querySelector('#formAccPassword')?.addEventListener('submit', (e) => {
      e.preventDefault();
      account.changePassword(modal.querySelector('#accOldPass').value, modal.querySelector('#accNewPass').value);
    });
    modal.querySelector('#btnAccSync')?.addEventListener('click', () => account.syncNow(false));
    modal.querySelector('#btnAccLogout')?.addEventListener('click', () => account.logout());
    modal.querySelector('#btnAccDownloadJson')?.addEventListener('click', () => account.downloadBackupFile());
    const fileInp = modal.querySelector('#accFileInput');
    modal.querySelector('#btnAccUploadJson')?.addEventListener('click', () => fileInp?.click());
    fileInp?.addEventListener('change', async () => {
      const f = fileInp.files?.[0];
      if (!f) return;
      try {
        const text = await f.text();
        account.importBackup(text);
      } catch {
        authMsg = { kind: 'err', text: 'Impossible de lire ce fichier.' };
        renderModal();
      }
    });
    modal.querySelector('#btnAccExport')?.addEventListener('click', async () => {
      const code = account.exportBackup();
      let copied = false;
      try {
        await navigator.clipboard.writeText(code);
        copied = true;
        authMsg = { kind: 'ok', text: 'Code de sauvegarde copié dans le presse-papiers !' };
      } catch {
        authMsg = { kind: 'info', text: 'Code affiché dans le champ ci-dessous : copiez-le manuellement.' };
      }
      renderModal();
      if (!copied) {
        const inp = modal.querySelector('#accImportInput');
        if (inp) { inp.value = code; inp.select(); }
      }
    });
    modal.querySelector('#btnAccImport')?.addEventListener('click', () => {
      const val = modal.querySelector('#accImportInput')?.value || '';
      account.importBackup(val);
    });
  }

  function renderAll() {
    renderTitleStrip();
    renderModal();
  }

  // ------------------------------------------------ Initialisation & listeners DOM
  loadLocal();

  document.getElementById('btnOpenAccount')?.addEventListener('click', (e) => {
    e.stopPropagation();
    account.openModal('profile');
  });
  document.getElementById('btnOpenAuth')?.addEventListener('click', (e) => {
    e.stopPropagation();
    account.openModal('auth');
  });
  const modalEl = document.getElementById('accountModal');
  if (modalEl) {
    modalEl.addEventListener('click', (e) => {
      e.stopPropagation();
      if (e.target === modalEl) account.closeModal();
    });
    modalEl.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') e.stopPropagation();
    });
  }

  // Auto-save & flush réseau à la fermeture ou au masquage d'onglet + intervalle de sécurité 45 s
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) flushOnExit();
  });
  window.addEventListener('pagehide', flushOnExit);
  setInterval(() => {
    if (dirtySync && state.mode === 'account' && state.token && state.syncStatus === 'synced') {
      account.syncNow(true);
    }
  }, 45000);

  renderAll();
  onLevelChange?.(levelInfo(state.stats.xp).level);

  // Sonde silencieuse de l'état de persistance serveur (/api/account/health)
  api('health', null, 'GET').then((res) => {
    if (res.ok && res.data) {
      state.storage = res.data.storage || state.storage;
      state.serverPersistent = Boolean(res.data.persistent);
      renderAll();
    }
  }).catch(() => {});

  // Vérification silencieuse de la session serveur au chargement (mode hybride)
  if (state.mode === 'account' && state.token) {
    onProfileChange?.({ username: state.username, profile: state.profile });
    api('me', null, 'GET').then((res) => {
      if (res.ok && res.data?.user) {
        const localXp = state.stats.xp;
        applyServerUser(res.data.user);
        // Si le client avait accumulé plus d'XP hors-ligne que le serveur, on pousse aussitôt
        if (localXp > (res.data.user.stats?.xp || 0)) account.syncNow(true);
      } else if (res.status === 401) {
        state.syncStatus = 'reauth';
        renderAll();
      }
    }).catch(() => {
      state.syncStatus = 'local';
      renderAll();
    });
  }

  return account;
}
