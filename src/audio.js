// Sons synthétisés avec WebAudio : aucun fichier audio nécessaire.
// Tous les sons sont programmés à l'avance sur l'horloge audio (option `at`, en secondes) : pas de setTimeout.
import { Music } from './music.js';
import { rnd, clamp, satCurve, noiseBuffer, reverbBuffer } from './dsp.js';
import { CONFIG } from './config.js';
import { buildCity, buildStation } from './audioAmbience.js';

// Un coup de feu = quatre couches + l'écho de la rue :
//   claque (bruit aigu : l'onde de choc), corps (bruit qui s'assombrit : l'explosion de la poudre),
//   grave (sinus qui chute : le coup dans la poitrine), mordant (dent de scie saturée : l'agressivité)
// cf/bf/tf/gf = fréquence de départ (Hz), cd/bd/td/gd = durée (s), cv/bv/tv/gv = volume,
// rv = part envoyée à la réverbération, ec/ed = volume et retard (s) de l'écho renvoyé par les façades
const GUNS = {
  // pistolets
  m1911:   { cf: 2600, cd: 0.045, cv: 0.75, bf: 1900, bd: 0.16, bv: 0.6,  tf: 190, td: 0.12, tv: 0.55, gf: 300, gd: 0.07, gv: 0.3,  rv: 0.4,  ec: 0.12, ed: 0.17 },
  arex:    { cf: 3600, cd: 0.04,  cv: 0.7,  bf: 2800, bd: 0.11, bv: 0.5,  tf: 250, td: 0.09, tv: 0.4,  gf: 420, gd: 0.05, gv: 0.22, rv: 0.3,  ec: 0.08, ed: 0.15 },
  deagle:  { cf: 2200, cd: 0.06,  cv: 0.9,  bf: 1500, bd: 0.28, bv: 0.85, tf: 120, td: 0.22, tv: 0.8,  gf: 220, gd: 0.12, gv: 0.4,  rv: 0.65, ec: 0.3,  ed: 0.2 },
  magnum:  { cf: 2000, cd: 0.06,  cv: 0.9,  bf: 1300, bd: 0.3,  bv: 0.9,  tf: 105, td: 0.25, tv: 0.85, gf: 200, gd: 0.14, gv: 0.45, rv: 0.7,  ec: 0.35, ed: 0.22 },
  // fusils d'assaut
  rifle:   { cf: 4200, cd: 0.04,  cv: 0.75, bf: 2200, bd: 0.12, bv: 0.55, tf: 150, td: 0.1,  tv: 0.5,  gf: 330, gd: 0.06, gv: 0.3,  rv: 0.3,  ec: 0.14, ed: 0.18 },
  ak47:    { cf: 3000, cd: 0.05,  cv: 0.85, bf: 1700, bd: 0.16, bv: 0.7,  tf: 125, td: 0.13, tv: 0.65, gf: 260, gd: 0.08, gv: 0.4,  rv: 0.35, ec: 0.18, ed: 0.2 },
  famas:   { cf: 4800, cd: 0.035, cv: 0.7,  bf: 2600, bd: 0.1,  bv: 0.5,  tf: 170, td: 0.08, tv: 0.45, gf: 360, gd: 0.05, gv: 0.25, rv: 0.25, ec: 0.1,  ed: 0.16 },
  scar:    { cf: 2800, cd: 0.05,  cv: 0.85, bf: 1500, bd: 0.2,  bv: 0.75, tf: 110, td: 0.16, tv: 0.7,  gf: 240, gd: 0.09, gv: 0.4,  rv: 0.4,  ec: 0.22, ed: 0.2 },
  // pistolets-mitrailleurs
  smg:     { cf: 3800, cd: 0.035, cv: 0.55, bf: 2400, bd: 0.09, bv: 0.4,  tf: 200, td: 0.07, tv: 0.35, gf: 350, gd: 0.04, gv: 0.2,  rv: 0.2,  ec: 0.06, ed: 0.14 },
  mp5:     { cf: 4400, cd: 0.03,  cv: 0.55, bf: 2900, bd: 0.08, bv: 0.38, tf: 230, td: 0.06, tv: 0.3,  gf: 400, gd: 0.04, gv: 0.18, rv: 0.2,  ec: 0.06, ed: 0.14 },
  p90:     { cf: 5800, cd: 0.025, cv: 0.55, bf: 3600, bd: 0.07, bv: 0.32, tf: 280, td: 0.05, tv: 0.28, gf: 520, gd: 0.03, gv: 0.15, rv: 0.2,  ec: 0.05, ed: 0.13 },
  // mitrailleuses
  lmg:     { cf: 2800, cd: 0.05,  cv: 0.8,  bf: 1500, bd: 0.18, bv: 0.7,  tf: 120, td: 0.14, tv: 0.65, gf: 240, gd: 0.08, gv: 0.38, rv: 0.3,  ec: 0.16, ed: 0.2 },
  m249:    { cf: 3600, cd: 0.04,  cv: 0.75, bf: 2000, bd: 0.14, bv: 0.6,  tf: 140, td: 0.11, tv: 0.55, gf: 300, gd: 0.06, gv: 0.3,  rv: 0.28, ec: 0.14, ed: 0.18 },
  mg42:    { cf: 4000, cd: 0.04,  cv: 0.8,  bf: 2200, bd: 0.1,  bv: 0.55, tf: 150, td: 0.08, tv: 0.45, gf: 330, gd: 0.05, gv: 0.3,  rv: 0.15, ec: 0.08, ed: 0.16 },
  pkm:     { cf: 2600, cd: 0.05,  cv: 0.85, bf: 1400, bd: 0.18, bv: 0.75, tf: 115, td: 0.15, tv: 0.7,  gf: 230, gd: 0.09, gv: 0.4,  rv: 0.3,  ec: 0.18, ed: 0.2 },
  // fusils de précision : gros boum, longue queue
  sniper:  { cf: 3000, cd: 0.08,  cv: 1,    bf: 1200, bd: 0.4,  bv: 0.9,  tf: 85,  td: 0.35, tv: 0.9,  gf: 160, gd: 0.18, gv: 0.45, rv: 0.9,  ec: 0.45, ed: 0.26 },
  svd:     { cf: 3200, cd: 0.07,  cv: 0.95, bf: 1300, bd: 0.34, bv: 0.85, tf: 95,  td: 0.28, tv: 0.85, gf: 180, gd: 0.15, gv: 0.42, rv: 0.8,  ec: 0.4,  ed: 0.24 },
  barrett: { cf: 2400, cd: 0.09,  cv: 1,    bf: 900,  bd: 0.55, bv: 1,    tf: 62,  td: 0.5,  tv: 1,    gf: 120, gd: 0.25, gv: 0.5,  rv: 1,    ec: 0.55, ed: 0.3 },
  // armes de la zone de l'Homme de Fer : saiga (sec et fort), arbalète (presque silencieuse), M79 (« bloop » grave)
  saiga:    { cf: 3300, cd: 0.07,  cv: 0.95, bf: 2200, bd: 0.36, bv: 0.95, tf: 110, td: 0.3,  tv: 0.9,  gf: 190, gd: 0.18, gv: 0.45, rv: 0.75, ec: 0.35, ed: 0.2 },
  crossbow: { cf: 1800, cd: 0.03,  cv: 0.35, bf: 600,  bd: 0.08, bv: 0.25, tf: 160, td: 0.12, tv: 0.45, gf: 90,  gd: 0.06, gv: 0.08, rv: 0.05, ec: 0,    ed: 0 },
  m79:      { cf: 900,  cd: 0.04,  cv: 0.4,  bf: 500,  bd: 0.12, bv: 0.5,  tf: 70,  td: 0.18, tv: 0.9,  gf: 120, gd: 0.06, gv: 0.1,  rv: 0.2,  ec: 0.1,  ed: 0.18 },
};
// Morceau personnalisé : déposer un de ces fichiers dans public/music/ (voir le LISEZMOI de ce dossier)
const TRACK_DEFINITIONS = [
  {
    name: 'Jeaux Davide',
    urls: [
      'music/jeaux_davide.ogg',
      '/music/jeaux_davide.ogg',
      'music/jeaux_davide.mp3',
      '/music/jeaux_davide.mp3',
      'music/jeaux_davide.wav',
      '/music/jeaux_davide.wav',
      '/music/jeaux davide.wav',
    ],
  },
  {
    name: 'Midnight Lurch',
    urls: [
      'music/midnight_lurch.ogg',
      '/music/midnight_lurch.ogg',
      'music/midnight_lurch.mp3',
      '/music/midnight_lurch.mp3',
      'music/midnight_lurch.wav',
      '/music/midnight_lurch.wav',
      '/music/Midnight Lurch.wav',
    ],
  },
  {
    name: 'Thème',
    urls: [
      'music/theme.ogg',
      '/music/theme.ogg',
      'music/theme.mp3',
      '/music/theme.mp3',
      'music/theme.m4a',
      '/music/theme.m4a',
      'music/theme.wav',
      '/music/theme.wav',
    ],
  },
];
const CUSTOM_TRACKS = TRACK_DEFINITIONS[2].urls;
// Armes sans profil propre
const GUN_FALLBACK = { pistol: 'm1911', ar: 'rifle', smg: 'mp5', mg: 'm249', sniper: 'sniper' };

export class Sfx {
  constructor() {
    this.ctx = null;
    this.noiseBuf = null;
    this.master = null;
    this.music = null;
    this.volume = 1;
    this.musicVolume = 0.5;
    this.mood = { intensity: 0.3, muffled: false };
    this.onTrackChange = null;
    this._userInteracted = false;
    this._loadStarted = false;

    // Démarre le contexte et le téléchargement/décodage des morceaux dès le chargement de la page
    // (le navigateur le laisse en 'suspended' sans erreur jusqu'au premier clic où le son se libère instantanément)
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        const c = this.ctx = new AudioCtx();
        this._build(c);
        this._loadTracks().catch((err) => {
          console.warn('[AUDIO] Échec préchargement morceaux, lancement du rock synthétisé :', err);
          this.music?.start();
        });
        document.addEventListener('visibilitychange', () => {
          if (document.hidden) c.suspend(); else if (this._userInteracted) c.resume();
        });
      }
    } catch (e) {
      console.warn('[AUDIO] Pré-initialisation AudioContext différée :', e);
    }
  }

  setVolume(v) {
    this.volume = v;
    if (this.master) this.master.gain.value = v;
  }

  setMusicVolume(v) {
    this.musicVolume = v;
    this.music?.setVolume(v);
  }

  nextTrack() { return this.music?.nextTrack(); }
  prevTrack() { return this.music?.prevTrack(); }
  selectTrack(index) { return this.music?.playTrackIndex(index); }
  playTrackNamed(name) { return this.music?.playTrackNamed(name); }
  getTracks() { return this.music?.playlist || []; }
  getCurrentTrack() { return this.music?.getCurrentTrack() || { name: 'Aucun', index: 0, total: 0, isCustom: false }; }

  // L'ambiance musicale suit le jeu : intensité 0..1 (manche, finale), étouffée uniquement en pause
  setMood(intensity, muffled) {
    const m = this.mood;
    if (m.intensity !== intensity) { m.intensity = intensity; this.music?.setIntensity(intensity); }
    if (m.muffled !== muffled) { m.muffled = muffled; this.music?.setMuffled(muffled); }
  }

  // À appeler après une interaction utilisateur (clic, touche).
  init() {
    this._userInteracted = true;
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    const c = this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (c.state === 'suspended') {
      c.resume().catch(() => {});
    }
    this._build(c);
    if (!this._loadStarted) {
      this._loadTracks().catch((err) => {
        console.warn('[AUDIO] Échec chargement morceaux, lancement du rock synthétisé :', err);
        this.music?.start();
      });
    }
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { c.suspend(); this.music?.setTabHidden?.(true); }
      else { c.resume(); this.music?.setTabHidden?.(false); }
    });
  }

  async _loadTracks() {
    if (this._loadStarted) return;
    this._loadStarted = true;
    const loaded = [];

    // Détection légère par HEAD (évite de décoder 11 Mo d'OGG en ~200 Mo de PCM float32 dans la RAM)
    const probeCandidate = async (entry) => {
      for (const url of entry.urls) {
        try {
          let res = await fetch(url, { method: 'HEAD' });
          if (res.status === 405 || res.status === 501) {
            res = await fetch(url, { headers: { Range: 'bytes=0-31' } });
          }
          const ct = res.headers.get('content-type') || '';
          if (!res.ok || /text\/html/i.test(ct)) continue;
          console.log(`[AUDIO] Morceau en streaming prêt : ${entry.name} depuis ${url}`);
          return { name: entry.name, url };
        } catch { /* format non trouvé ou inaccessible : on passe au suivant */ }
      }
      return null;
    };

    for (const entry of TRACK_DEFINITIONS) {
      const track = await probeCandidate(entry);
      if (track) {
        loaded.push(track);
        if (loaded.length === 1) {
          this.music.setPlaylist([track], true);
        } else {
          this.music.addTrack(track);
        }
      }
    }

    if (loaded.length === 0) {
      console.log('[AUDIO] Aucun morceau personnalisé trouvé, lancement du rock synthétisé.');
      this.music.start();
      return false;
    }
    return true;
  }

  async _loadTrack() {
    return this._loadTracks();
  }

  // Chaîne audio : sons -> bus -> compresseur -> volume général ; réverbération partagée ; musique sur le même bus
  _build(c) {
    this.master = c.createGain();
    this.master.gain.value = this.volume;
    this.master.connect(c.destination);
    const limiter = c.createDynamicsCompressor(); // empêche tout écrêtage quand tout part en même temps
    limiter.threshold.value = -3;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.001;
    limiter.release.value = 0.08;
    limiter.connect(this.master);
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 12;
    comp.ratio.value = 5;
    comp.attack.value = 0.003;
    comp.release.value = 0.2;
    comp.connect(limiter);
    this.bus = c.createGain();
    this.bus.gain.value = 0.6;
    this.bus.connect(comp);
    this.noiseBuf = noiseBuffer(c, 2);
    const verb = c.createConvolver();
    verb.buffer = reverbBuffer(c);
    const verbOut = c.createGain();
    verbOut.gain.value = 0.55;
    this.verbIn = c.createGain();
    this.verbIn.connect(verb).connect(verbOut).connect(this.bus);
    this.dist = c.createWaveShaper(); // pour les sons « mordants »
    this.dist.curve = satCurve(4);
    this.dist.connect(this.bus);
    this.music = new Music(c, this.bus, { noise: this.noiseBuf, reverb: this.verbIn, master: this.master });
    this.music.setVolume(this.musicVolume);
    this.music.setIntensity(this.mood.intensity);
    this.music.setMuffled(this.mood.muffled);
    this.music.onTrackChange = (info) => {
      this.onTrackChange?.(info);
    };
  }

  // ------------------------------------------------------------ Briques de base
  _route(g, o) {
    g.connect(o.dist ? this.dist : o.out || this.bus);
    if (o.send) {
      const s = this.ctx.createGain();
      s.gain.value = o.send;
      g.connect(s).connect(this.verbIn);
    }
  }

  _env(g, t, atk, peak, dur) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + atk);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  }

  // o : at (retard, s), f1 (fréquence finale du filtre), q, atk (attaque, s), send (réverbération), out (sortie), dist
  _noise(dur, vol, freq, type = 'lowpass', o = {}) {
    if (vol < 0.002) return;
    const c = this.ctx;
    const t = c.currentTime + (o.at || 0);
    const src = c.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true; // les sons de plus de 2 s (Pack-a-Punch) bouclent le bruit
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    if (o.f1) f.frequency.exponentialRampToValueAtTime(o.f1, t + dur);
    f.Q.value = o.q ?? 0.7;
    const g = c.createGain();
    this._env(g, t, o.atk ?? 0.002, vol, dur);
    src.connect(f).connect(g);
    this._route(g, o);
    src.start(t, Math.random() * 1.5);
    src.stop(t + dur + 0.02);
  }

  _tone(type, f0, f1, dur, vol, o = {}) {
    if (vol < 0.002) return;
    const c = this.ctx;
    const t = c.currentTime + (o.at || 0);
    const osc = c.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, t);
    osc.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = c.createGain();
    this._env(g, t, o.atk ?? 0.002, vol, dur);
    osc.connect(g);
    this._route(g, o);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  // Petit « clac » métallique (chargeur, culasse, douille)
  _clack(at, v = 1, f = 2200) {
    this._noise(0.025, 0.4 * v, f, 'bandpass', { at, q: 1.5, atk: 0.001 });
    this._tone('square', f * 0.45, f * 0.2, 0.03, 0.12 * v, { at });
  }

  // ------------------------------------------------------------ Armes
  // id : arme (config) ; v : volume (coéquipier loin = faible) ; dist : distance en mètres ; silenced : silencieux monté
  gun(id, v = 1, dist = 0, silenced = false) {
    if (!this.ctx || v < 0.03) return;
    if (id === 'raygun') return this.ray(v);
    if (silenced) {
      const r = rnd(0.94, 1.06), j = v * rnd(0.9, 1);
      const out = this._far(dist);
      const o = { out };
      // Souffle subsonique sec + claquement mécanique de culasse, sans écho de rue
      this._noise(0.06, 0.38 * j, 2200 * r, 'bandpass', { ...o, q: 1.3, atk: 0.0005, send: 0.08 });
      this._noise(0.04, 0.24 * j, 5200 * r, 'highpass', { ...o, atk: 0.0004, send: 0.05 });
      this._tone('sine', 240 * r, 78, 0.065, 0.34 * j, o);
      if (dist < 12) this._clack(0.014, 0.42 * j, 2700 * r);
      return;
    }
    if (id === 'shotgun') return this.shotgun(v, dist);
    const p = GUNS[id] || GUNS[GUN_FALLBACK[id]] || GUNS.rifle;
    const r = rnd(0.95, 1.05);     // chaque coup est un peu différent : sinon on entend la boucle
    const j = v * rnd(0.88, 1);
    const out = this._far(dist);
    const o = { out };
    this._noise(p.cd, p.cv * j, p.cf * r, 'highpass', { ...o, atk: 0.0006, send: p.rv * 0.5 });
    this._noise(p.bd, p.bv * j, p.bf * r, 'lowpass', { ...o, f1: p.bf * 0.2, send: p.rv });
    this._tone('sine', p.tf * r, p.tf * 0.28, p.td, p.tv * j, o);
    this._tone('sawtooth', p.gf * r, p.gf * 0.3, p.gd, p.gv * j, { ...o, dist: !out });
    if (p.ec) this._noise(0.4, p.ec * j, 1500, 'lowpass', { ...o, at: p.ed, f1: 350, send: 0.5, atk: 0.01 }); // écho de la rue
  }

  // Une distance fait perdre les aigus
  _far(dist) {
    if (dist < 8) return null;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = clamp(16000 / (1 + dist / 9), 1400, 16000);
    f.connect(this.bus);
    return f;
  }

  shotgun(v = 1, dist = 0) {
    if (!this.ctx) return;
    const r = rnd(0.95, 1.05), j = v * rnd(0.9, 1);
    const o = { out: this._far(dist) };
    this._noise(0.07, 1.0 * j, 3500 * r, 'highpass', { ...o, atk: 0.0006, send: 0.4 });
    this._noise(0.4, 1.0 * j, 2400 * r, 'lowpass', { ...o, f1: 300, send: 0.8 });
    this._tone('sine', 115 * r, 28, 0.32, 0.9 * j, o);
    this._tone('sawtooth', 190 * r, 50, 0.2, 0.5 * j, { ...o, dist: !o.out });
    this._noise(0.9, 0.3 * j, 800, 'lowpass', { ...o, at: 0.04, f1: 200, send: 1 });
    this._noise(0.5, 0.4 * j, 1400, 'lowpass', { ...o, at: 0.2, f1: 300, send: 0.5, atk: 0.01 }); // écho
    if (dist < 8) { // la pompe : deux claquements
      this._clack(0.42, 1, 1500);
      this._noise(0.12, 0.2, 900, 'bandpass', { at: 0.5 });
      this._clack(0.6, 0.9, 1800);
    }
  }

  ray() { // pistolet à rayons : zap sci-fi
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime;
    const car = c.createOscillator();
    car.type = 'sawtooth';
    car.frequency.setValueAtTime(2000, t);
    car.frequency.exponentialRampToValueAtTime(180, t + 0.3);
    const mod = c.createOscillator(); // modulation de fréquence : le « bzzzoum » électrique
    mod.frequency.setValueAtTime(90, t);
    mod.frequency.exponentialRampToValueAtTime(30, t + 0.3);
    const md = c.createGain();
    md.gain.setValueAtTime(700, t);
    md.gain.exponentialRampToValueAtTime(40, t + 0.3);
    mod.connect(md).connect(car.frequency);
    const g = c.createGain();
    this._env(g, t, 0.002, 0.3, 0.32);
    car.connect(g);
    this._route(g, { send: 0.6, dist: true });
    car.start(t); mod.start(t);
    car.stop(t + 0.34); mod.stop(t + 0.34);
    this._tone('sine', 3000, 700, 0.18, 0.18, { send: 0.4 });
    this._tone('sine', 240, 60, 0.18, 0.5);
    this._noise(0.25, 0.25, 6000, 'highpass', { send: 0.4 });
  }

  reload(cat = 'ar', time = 2) {
    if (!this.ctx) return;
    const T = time;
    if (cat === 'shotgun') { // cartouches une à une, puis la pompe
      const n = 5;
      for (let i = 0; i < n; i++) {
        this._clack(0.1 * T + i * (0.55 * T / n), 0.55, 1700);
        this._tone('sine', 220, 120, 0.05, 0.25, { at: 0.1 * T + i * (0.55 * T / n) });
      }
      this._clack(0.8 * T, 1, 1500);
      this._clack(0.8 * T + 0.17, 0.9, 1800);
    } else if (cat === 'sniper') { // culasse : lever, reculer, avancer, rabattre
      this._clack(0.12 * T, 0.8, 1400);
      this._noise(0.18, 0.15, 1200, 'bandpass', { at: 0.2 * T });
      this._clack(0.4 * T, 1, 2000);
      this._clack(0.72 * T, 0.9, 1800);
      this._clack(0.82 * T, 1, 1300);
    } else if (cat === 'mg') { // capot, bande de munitions, capot
      this._clack(0.08 * T, 1, 900);
      this._tone('sine', 140, 70, 0.1, 0.4, { at: 0.08 * T });
      this._noise(0.4, 0.12, 2400, 'bandpass', { at: 0.4 * T, q: 2 });
      for (let i = 0; i < 4; i++) this._clack(0.4 * T + i * 0.07, 0.4, 3000);
      this._clack(0.85 * T, 1, 1000);
      this._tone('sine', 150, 70, 0.1, 0.4, { at: 0.85 * T });
    } else { // chargeur : sortie, glissement, mise en place, armement
      this._clack(0.12 * T, 0.7, 2400);
      this._noise(0.12, 0.1, 1500, 'bandpass', { at: 0.15 * T });
      this._clack(0.55 * T, 1, 2000);
      this._tone('sine', 200, 90, 0.08, 0.3, { at: 0.55 * T });
      this._noise(0.05, 0.3, 1800, 'bandpass', { at: 0.86 * T, q: 1 });
      this._clack(0.88 * T, 1, 1600);
      this._clack(0.88 * T + 0.07, 0.8, 2400);
    }
  }

  vault() { // enjambement : froissement de tissu, appui de la main, réception
    if (!this.ctx) return;
    this._noise(0.14, 0.22, 1400, 'bandpass', { f1: 500, q: 0.8, atk: 0.03 });
    this._tone('sine', 120, 60, 0.08, 0.3, { at: 0.04 });
    this._tone('sine', 150, 55, 0.1, 0.35, { at: 0.42 });
  }

  grenadePin() { // dégoupillage + libération de la cuillère
    if (!this.ctx) return;
    this._clack(0.01, 0.85, 3400);
    this._tone('triangle', 3200, 2600, 0.08, 0.14, { at: 0.02 });
    this._clack(0.13, 0.65, 2200);
    this._noise(0.12, 0.22, 1100, 'bandpass', { at: 0.14, f1: 2400, q: 0.9, atk: 0.02 });
  }

  grenadeBounce(v = 0.5) { // rebond métallique au sol
    if (!this.ctx || v < 0.05) return;
    const r = rnd(0.9, 1.12);
    this._clack(0, 0.55 * v, 1900 * r);
    this._tone('triangle', 1450 * r, 980 * r, 0.06, 0.12 * v);
  }

  nvgToggle(on = true) { // allumage / extinction des lunettes de vision nocturne (sifflement de tube caractéristique)
    if (!this.ctx) return;
    this._clack(0, 0.75, on ? 2600 : 1800);
    if (on) {
      this._tone('sine', 1400, 6400, 0.38, 0.14, { at: 0.03, atk: 0.04 });
      this._tone('triangle', 420, 920, 0.16, 0.08, { at: 0.02 });
    } else {
      this._tone('sine', 3800, 900, 0.18, 0.09, { at: 0.02 });
    }
  }

  // Couteau : 'swing' (souffle de la lame), 'flesh' (chair : choc mou et humide), 'metal' (armure : deux notes métalliques)
  knife(kind = 'swing', v = 1) {
    if (!this.ctx || v < 0.03) return;
    if (kind === 'swing') {
      this._noise(0.16, 0.38 * v, 900, 'bandpass', { f1: 3200, q: 1.1, atk: 0.04 });
    } else if (kind === 'metal') {
      this._noise(0.05, 0.5 * v, 3500, 'highpass', { atk: 0.001 });
      this._tone('triangle', 2400, 1900, 0.18, 0.2 * v, { send: 0.25 });
      this._tone('triangle', 3700, 3100, 0.12, 0.12 * v, { send: 0.25 });
    } else {
      this._noise(0.09, 0.55 * v, 700, 'lowpass', { f1: 220, q: 0.8 });
      this._tone('sine', 150, 55, 0.12, 0.5 * v);
      this._noise(0.04, 0.2 * v, 3000, 'bandpass', { atk: 0.001, at: 0.01 });
    }
  }

  empty() { // clic à vide
    if (!this.ctx) return;
    this._clack(0, 0.9, 3200);
    this._tone('sine', 400, 180, 0.04, 0.12);
  }

  // ------------------------------------------------------------ Impacts
  hit(head) {
    if (!this.ctx) return;
    if (this._playSample(head ? 'hit_head' : 'hit_body', head ? 0.85 : 0.7)) return;
    if (head) { // tir à la tête : claque sèche + craquement + « tink » aigu qui récompense
      this._noise(0.055, 0.55, rnd(2300, 3100), 'bandpass', { atk: 0.001, q: 1.1 });
      this._noise(0.09, 0.3, rnd(950, 1450), 'bandpass', { f1: 360, q: 0.9, atk: 0.002 });
      this._tone('sine', rnd(1580, 1850), rnd(920, 1080), 0.075, 0.22);
      this._tone('sine', rnd(235, 290), 95, 0.12, 0.45, { send: 0.2 });
    } else { // chair : choc mou varié
      this._noise(0.08, 0.4, rnd(750, 1080), 'bandpass', { q: 0.9 });
      this._tone('sine', rnd(150, 195), 68, 0.1, 0.4);
    }
  }

  kill(head = false) { // le zombie s'effondre : éclaboussure sourde (+ éclatement net si tir à la tête)
    if (!this.ctx) return;
    if (this._playSample(head ? 'kill_head' : 'kill', 0.85)) return;
    if (head) {
      this._noise(0.22, 0.42, rnd(1500, 2100), 'bandpass', { f1: 280, q: 0.9, send: 0.25 });
      this._tone('sine', rnd(140, 175), 36, 0.24, 0.38);
    } else {
      this._noise(0.3, 0.3, rnd(950, 1250), 'bandpass', { f1: 220, q: 0.8, send: 0.2 });
      this._tone('sine', rnd(98, 122), 38, 0.3, 0.35);
    }
  }

  hurt() { // le joueur encaisse
    if (!this.ctx) return;
    this._tone('sine', 95, 40, 0.3, 0.6);
    this._tone('sawtooth', 220, 70, 0.22, 0.25, { dist: true });
    this._noise(0.25, 0.35, 700, 'lowpass', { f1: 200 });
  }

  // ------------------------------------------------------------ Motos
  // Moteur : dents de scie + carré + sous-grave filtrés, à-coups des cylindres (modulation d'amplitude) et bruit du vent.
  // set(rpm 0..1, accélérateur -1..1, vitesse 0..1, volume 0..1) ; stop() l'éteint.
  createEngine(kind) {
    if (!this.ctx) return null;
    const c = this.ctx, isSuv = kind === 'suv', isCar = kind === 'voiture' || isSuv, big = kind === 'grosseMoto' || isCar;
    const out = c.createGain(); out.gain.value = 0;
    const am = c.createGain(); am.gain.value = isSuv ? 0.62 : isCar ? 0.55 : big ? 0.62 : 0.8;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = isSuv ? 620 : isCar ? 750 : 900; lp.Q.value = 2;
    const osc = (type, gain) => { const o = c.createOscillator(), g = c.createGain(); o.type = type; g.gain.value = gain; o.connect(g).connect(lp); o.start(); return o; };
    const o1 = osc('sawtooth', isCar ? 0.6 : 0.5), o2 = osc('square', isCar ? 0.28 : 0.22), sub = osc('sine', isSuv ? 0.85 : big ? 0.7 : 0.4);
    lp.connect(am).connect(out);
    const lfo = c.createOscillator(), lg = c.createGain();
    lfo.frequency.value = 10; lg.gain.value = big ? 0.38 : 0.18; lfo.connect(lg).connect(am.gain); lfo.start();
    const wind = c.createBufferSource(), wf = c.createBiquadFilter(), wg = c.createGain();
    wind.buffer = this.noiseBuf; wind.loop = true; wf.type = 'bandpass'; wf.frequency.value = 700; wf.Q.value = 0.6; wg.gain.value = 0;
    wind.connect(wf).connect(wg).connect(out); wind.start();
    out.connect(this.bus);
    const base = isSuv ? 26 : isCar ? 32 : big ? 34 : 52, span = isSuv ? 70 : isCar ? 85 : big ? 95 : 175;
    return {
      set: (rpm, throttle, ratio, vol) => {
        const t = c.currentTime, f = base + rpm * span;
        o1.frequency.setTargetAtTime(f, t, 0.04); o2.frequency.setTargetAtTime(f * 1.006, t, 0.04); sub.frequency.setTargetAtTime(f * 0.5, t, 0.04);
        lp.frequency.setTargetAtTime((isSuv ? 320 : isCar ? 400 : 500) + rpm * 1800 + Math.max(0, throttle) * 600, t, 0.05);
        lfo.frequency.setTargetAtTime(big ? 5 + rpm * 17 : 12 + rpm * 44, t, 0.05);
        wf.frequency.setTargetAtTime(500 + ratio * 1500, t, 0.1); wg.gain.setTargetAtTime(ratio * 0.3, t, 0.1);
        out.gain.setTargetAtTime(vol * (0.16 + 0.1 * rpm + Math.max(0, throttle) * 0.06), t, 0.05);
      },
      stop: () => {
        const t = c.currentTime;
        out.gain.setTargetAtTime(0, t, 0.06);
        for (const n of [o1, o2, sub, lfo, wind]) n.stop(t + 0.35);
      },
    };
  }
  mount(kind) { // démarreur puis un coup d'accélérateur ; vélo : claquement de selle et cliquetis de roue libre
    if (!this.ctx) return;
    if (kind === 'velo') {
      this._noise(0.07, 0.25, 700, 'lowpass');
      for (let i = 0; i < 6; i++) this._tone('square', 2400 - i * 90, 2000 - i * 90, 0.012, 0.05, { at: 0.12 + i * 0.045 });
      return;
    }
    if (kind === 'voiture' || kind === 'suv') {
      const k = kind === 'suv' ? 0.8 : 1;
      this._noise(0.2, 0.3, 600, 'lowpass');
      this._tone('sawtooth', 35 * k, 65 * k, 0.5, 0.35, { at: 0.1, dist: true });
      this._tone('sawtooth', 65 * k, 140 * k, 0.55, 0.4, { at: 0.45, dist: true });
      this._tone('sawtooth', 140 * k, 50 * k, 0.4, 0.3, { at: 0.85, dist: true });
      return;
    }
    const big = kind === 'grosseMoto';
    this._tone('sawtooth', big ? 45 : 70, big ? 80 : 120, 0.45, 0.25, { dist: true });
    this._noise(0.25, 0.2, 900, 'lowpass', { f1: 300 });
    this._tone('sawtooth', big ? 50 : 80, big ? 140 : 260, 0.4, 0.3, { at: 0.45, dist: true });
    this._tone('sawtooth', big ? 140 : 260, big ? 60 : 100, 0.5, 0.25, { at: 0.85, dist: true });
  }
  horn() { // klaxon à double tonalité
    if (!this.ctx) return;
    this._tone('sawtooth', 430, 430, 0.22, 0.25, { at: 0 });
    this._tone('sawtooth', 510, 510, 0.22, 0.25, { at: 0 });
  }
  beep() { // réserve d'essence : deux petits bips d'alerte
    if (!this.ctx) return;
    this._tone('sine', 1500, 1500, 0.07, 0.12);
    this._tone('sine', 1500, 1500, 0.07, 0.12, { at: 0.13 });
  }
  cough(v = 1) { // moteur qui tousse : raté de gaz
    if (!this.ctx || v < 0.03) return;
    this._noise(0.18, 0.5 * v, 400, 'lowpass', { f1: 120 });
    this._tone('sawtooth', 90, 38, 0.2, 0.22 * v, { dist: true });
  }
  alarm(v = 1) { // moto en feu : deux bips stridents
    if (!this.ctx || v < 0.03) return;
    this._tone('square', 1040, 1040, 0.13, 0.14 * v);
    this._tone('square', 780, 780, 0.13, 0.14 * v, { at: 0.17 });
  }
  down(v = 1) { // un coéquipier est à terre : trois bips d'alarme
    if (!this.ctx || v < 0.03) return;
    for (let i = 0; i < 3; i++) this._tone('square', 960, 760, 0.16, 0.16 * v, { at: i * 0.28 });
  }
  crash(v = 1) { // choc contre un mur : tôle froissée et coup sourd
    if (!this.ctx || v < 0.05) return;
    this._noise(0.35, 0.7 * v, 700, 'lowpass', { f1: 150, send: 0.3 });
    this._tone('sine', 120, 38, 0.3, 0.7 * v);
    this._clack(0.02, 0.8 * v, 900);
    this._noise(0.2, 0.4 * v, 3000, 'bandpass', { at: 0.04, q: 1.2 });
  }

  // ------------------------------------------------------------ Tram (v0.39.0)
  // Moteur de traction : ronronnement grave (dents de scie filtrées) dont la hauteur monte avec la vitesse, sifflement des onduleurs à l'accélération,
  // roulement des roues sur les rails. set(vitesse 0..1, traction 0..1, volume 0..1) ; stop() l'éteint.
  createTramEngine() {
    if (!this.ctx) return null;
    const c = this.ctx;
    const out = c.createGain(); out.gain.value = 0;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 500; lp.Q.value = 1.2;
    const osc = (type, g) => { const o = c.createOscillator(), n = c.createGain(); o.type = type; n.gain.value = g; o.connect(n).connect(lp); o.start(); return o; };
    const o1 = osc('sawtooth', 0.45), o2 = osc('triangle', 0.35), sub = osc('sine', 0.5);
    lp.connect(out);
    const whine = c.createOscillator(), wg = c.createGain(); whine.type = 'sine'; wg.gain.value = 0; whine.connect(wg).connect(out); whine.start();
    const roll = c.createBufferSource(), rf = c.createBiquadFilter(), rg = c.createGain();
    roll.buffer = this.noiseBuf; roll.loop = true; rf.type = 'bandpass'; rf.frequency.value = 300; rf.Q.value = 0.5; rg.gain.value = 0;
    roll.connect(rf).connect(rg).connect(out); roll.start();
    const tick = c.createOscillator(), tg = c.createGain(), tl = c.createGain(); // joints de rails : un tic-tac qui s'accélère
    tick.type = 'square'; tick.frequency.value = 2; tg.gain.value = 0.5; tl.gain.value = 0; tick.connect(tg).connect(tl).connect(rg.gain);
    tick.start();
    out.connect(this.bus);
    return {
      set: (ratio, traction, vol) => {
        const t = c.currentTime, f = 38 + ratio * 70;
        o1.frequency.setTargetAtTime(f, t, 0.08); o2.frequency.setTargetAtTime(f * 2.01, t, 0.08); sub.frequency.setTargetAtTime(f * 0.5, t, 0.08);
        lp.frequency.setTargetAtTime(300 + ratio * 700 + traction * 300, t, 0.1);
        whine.frequency.setTargetAtTime(500 + ratio * 1500, t, 0.1); wg.gain.setTargetAtTime(traction * 0.03 * (0.4 + ratio), t, 0.1);
        rf.frequency.setTargetAtTime(200 + ratio * 900, t, 0.1); rg.gain.setTargetAtTime(ratio * 0.28, t, 0.15);
        tick.frequency.setTargetAtTime(1 + ratio * 14, t, 0.15); tl.gain.setTargetAtTime(ratio * 0.12, t, 0.15);
        out.gain.setTargetAtTime(vol * (0.1 + 0.12 * ratio + traction * 0.05), t, 0.1);
      },
      stop: () => {
        const t = c.currentTime;
        out.gain.setTargetAtTime(0, t, 0.1);
        for (const n of [o1, o2, sub, whine, roll, tick]) n.stop(t + 0.5);
      },
    };
  }
  tramGong(v = 1) { // gong : deux coups de bronze qui sonnent longtemps (partiels inharmoniques)
    if (!this.ctx || v < 0.03) return;
    for (const [at, vv] of [[0, 1], [0.34, 0.8]]) {
      for (const [f, gv, d] of [[196, 0.5, 2.4], [312, 0.38, 1.9], [489, 0.3, 1.4], [706, 0.22, 1.0], [1034, 0.14, 0.7]]) this._tone('sine', f * 1.003, f * 0.995, d, gv * v * vv, { at, atk: 0.004, send: 0.35 });
      this._noise(0.12, 0.5 * v * vv, 1800, 'bandpass', { at, q: 0.8, atk: 0.001 });
    }
  }
  tramChime(open = true, v = 1) { // carillon des portes : deux notes, montantes à l'ouverture, descendantes à la fermeture
    if (!this.ctx || v < 0.03) return;
    const [a, b] = open ? [880, 1175] : [1175, 880];
    this._tone('triangle', a, a, 0.22, 0.22 * v);
    this._tone('triangle', b, b, 0.3, 0.22 * v, { at: 0.2 });
    this._noise(0.35, 0.08 * v, 600, 'lowpass', { at: 0.3 }); // souffle des portes
  }
  tramSwitch(v = 1) { // aiguille qui change de position : claquement métallique sourd, puis un léger écho
    if (!this.ctx || v < 0.03) return;
    this._noise(0.07, 0.3 * v, 1800, 'bandpass', { q: 2 });
    this._tone('square', 190, 90, 0.09, 0.12 * v);
    this._tone('triangle', 520, 380, 0.12, 0.08 * v, { at: 0.1 });
  }
  tramBell(v = 1, n = 2) { // tram warning bell : `n` quick dings (a bright bell: sine partials 1.5x and 2x above, a metallic tick)
    if (!this.ctx || v < 0.03) return;
    const k = v * CONFIG.audio.tram.bell;
    for (let i = 0; i < n; i++) {
      const at = i * 0.27;
      this._tone('sine', 1720, 1700, 0.55, k, { at, atk: 0.002, send: 0.3 });
      this._tone('sine', 2580, 2560, 0.35, k * 0.4, { at, atk: 0.002 });
      this._tone('sine', 3440, 3420, 0.2, k * 0.2, { at, atk: 0.002 });
      this._noise(0.02, k * 0.6, 4200, 'bandpass', { at, q: 2, atk: 0.001 });
    }
  }
  tramDoors(open = true, v = 1) { // tram doors : warning beeps, the leaves slide (hiss), and a thump when they shut
    if (!this.ctx || v < 0.03) return;
    const k = v * CONFIG.audio.tram.doors, n = open ? 3 : 4, gap = open ? 0.17 : 0.12;
    for (let i = 0; i < n; i++) this._tone('square', 1320, 1320, 0.07, k, { at: i * gap });
    const t0 = n * gap + 0.1;
    this._noise(0.8, 2 * k, 1000, 'bandpass', { at: t0, q: 0.7, atk: 0.1, f1: open ? 1600 : 700 });
    if (!open) this._noise(0.12, 4 * k, 200, 'lowpass', { at: t0 + 0.8 });
  }
  tramBrake(v = 1, speed = 8) { // frein : grincement aigu et frottement
    if (!this.ctx || v < 0.03) return;
    const k = Math.min(1, speed / 14);
    this._noise(0.16, 0.22 * v * k, 3400 + speed * 120, 'bandpass', { q: 4 });
    this._tone('sawtooth', 1500 + speed * 90, 1100 + speed * 60, 0.15, 0.05 * v * k);
  }

  // ------------------------------------------------------------ Regional train (v0.81.0, intro.js)
  // Rolling sound of a passenger inside : low rumble and wheel roar (filtered noise, brighter with speed), traction motor whine, wind, and a
  // brake squeal (resonant noise + a wavering tone) faded in while braking at low speed. set(speed m/s, brake 0..1, volume 0..1, gust 0..1) ;
  // stop(). gust (v0.82.0) : wind roaring in at a broken window near the listener (louder and darker than the cabin wind, grows with speed)
  createTrainSound() {
    if (!this.ctx) return null;
    const c = this.ctx;
    const out = c.createGain(); out.gain.value = 0; out.connect(this.bus);
    const noise = (type, f, q, g) => { const s = c.createBufferSource(), fl = c.createBiquadFilter(), gn = c.createGain(); s.buffer = this.noiseBuf; s.loop = true; fl.type = type; fl.frequency.value = f; fl.Q.value = q; gn.gain.value = g; s.connect(fl).connect(gn).connect(out); s.start(0, Math.random() * 1.5); return { s, fl, gn }; };
    const rumble = noise('lowpass', 120, 0.7, 0), roar = noise('bandpass', 400, 0.6, 0), wind = noise('highpass', 1800, 0.5, 0), gustN = noise('bandpass', 700, 0.4, 0);
    const sq = noise('bandpass', 3200, 18, 0);
    const motor = c.createOscillator(), mg = c.createGain(); motor.type = 'sawtooth'; mg.gain.value = 0; const ml = c.createBiquadFilter(); ml.type = 'lowpass'; ml.frequency.value = 900;
    motor.connect(ml).connect(mg).connect(out); motor.start();
    // broken window (review) : the gust is not a steady hiss, it buffets (slow amplitude LFO growing with the gust) and a thin whistle rides the glass edge
    const R = CONFIG.audio.ride, buffet = c.createOscillator(), bg = c.createGain(), whistle = c.createOscillator(), whg = c.createGain();
    buffet.frequency.value = R.buffet; bg.gain.value = 0; buffet.connect(bg).connect(gustN.gn.gain); buffet.start();
    whistle.type = 'sine'; whistle.frequency.value = 1100; whg.gain.value = 0; whistle.connect(whg).connect(out); whistle.start();
    let lastSet = -1, lastVol = -1;
    const squeal = c.createOscillator(), sg = c.createGain(), lfo = c.createOscillator(), lg = c.createGain();
    squeal.type = 'triangle'; squeal.frequency.value = 2900; sg.gain.value = 0; lfo.frequency.value = 5.5; lg.gain.value = 60;
    lfo.connect(lg).connect(squeal.frequency); squeal.connect(sg).connect(out); squeal.start(); lfo.start();
    return {
      set: (speed, brake, vol, gust = 0) => {
        const t = c.currentTime;
        if (t - lastSet < R.setEvery && Math.abs(vol - lastVol) < 0.05) return; // called every frame : one update per setEvery s is plenty (fewer automation events)
        lastSet = t; lastVol = vol;
        const k = Math.min(1, speed / 28), sqk = brake > 0.05 && speed > 0.4 && speed < 9 ? brake * Math.min(1, (9 - speed) / 4) * Math.min(1, speed / 1.2) : 0;
        rumble.gn.gain.setTargetAtTime((0.25 + 0.55 * k) * Math.min(1, speed / 2), t, 0.15);
        roar.fl.frequency.setTargetAtTime(220 + 900 * k, t, 0.2); roar.gn.gain.setTargetAtTime(0.32 * k, t, 0.15);
        wind.gn.gain.setTargetAtTime(0.05 * k * k, t, 0.2);
        gustN.gn.gain.setTargetAtTime(gust * (0.08 + 0.5 * k), t, 0.25); gustN.fl.frequency.setTargetAtTime(380 + 900 * k, t, 0.3);
        motor.frequency.setTargetAtTime(60 + 260 * k, t, 0.2); mg.gain.setTargetAtTime(0.025 * Math.min(1, speed / 3) * (1 - 0.6 * brake), t, 0.2);
        sg.gain.setTargetAtTime(0.03 * sqk, t, 0.08); sq.gn.gain.setTargetAtTime(0.18 * sqk, t, 0.08);
        bg.gain.setTargetAtTime(gust * R.buffetDepth * k, t, 0.3); // (the LFO adds to the gust gain : the wind swells and drops 5 times a second)
        whistle.frequency.setTargetAtTime(900 + 1100 * k, t, 0.3); whg.gain.setTargetAtTime(R.whistle * gust * k, t, 0.3);
        out.gain.setTargetAtTime(vol, t, 0.2);
      },
      stop: () => {
        const t = c.currentTime;
        out.gain.setTargetAtTime(0, t, 0.25);
        for (const n of [rumble.s, roar.s, wind.s, gustN.s, sq.s, motor, squeal, lfo, buffet, whistle]) n.stop(t + 1.5);
      },
    };
  }
  trainClack(v = 1, speed = 20) { // a wheelset over a rail joint : dull thump and a short metallic tick
    if (!this.ctx || v < 0.03) return;
    const k = Math.min(1, speed / 28);
    this._noise(0.06, 0.32 * v * (0.4 + 0.6 * k), 380, 'lowpass');
    this._tone('sine', 110, 60, 0.07, 0.22 * v * (0.4 + 0.6 * k));
    this._noise(0.02, 0.1 * v * k, 2600, 'bandpass', { q: 3, at: 0.005 });
  }
  roofStep(v = 1) { // a heavy step on the coach roof, heard from inside : dull boom of the sheet metal and a creak (v0.82.0)
    if (!this.ctx || v < 0.03) return;
    this._noise(0.12, 0.45 * v, 180, 'lowpass');
    this._tone('sine', 72, 48, 0.16, 0.4 * v);
    this._noise(0.05, 0.08 * v, 1300, 'bandpass', { q: 3, at: 0.03 });
  }
  roadkill(v = 1) { // a body hit by the locomotive at speed : heavy thud, crunch, a wet splash (v0.82.0)
    if (!this.ctx || v < 0.03) return;
    this._noise(0.18, 0.9 * v, 260, 'lowpass');
    this._tone('sine', 95, 38, 0.22, 0.75 * v);
    this._noise(0.09, 0.4 * v, 1600, 'bandpass', { q: 1.5, at: 0.02 });
    this._noise(0.3, 0.25 * v, 900, 'lowpass', { at: 0.06 });
  }
  trainChime(v = 1) { // generic two-tone chime before an announcement (not a trademarked jingle)
    if (!this.ctx || v < 0.03) return;
    this._tone('sine', 659, 659, 0.9, 0.16 * v, { atk: 0.01, send: 0.4 });
    this._tone('sine', 523, 523, 1.2, 0.16 * v, { at: 0.42, atk: 0.01, send: 0.4 });
  }
  radioStatic(dur = 3, v = 1) { // the PA breaks up : crackling static, then distorted screams
    if (!this.ctx || v < 0.03) return;
    this._noise(dur, 0.22 * v, 1800, 'bandpass', { q: 0.6, atk: 0.05 });
    for (let i = 0; i < 9; i++) this._noise(0.04 + Math.random() * 0.08, 0.3 * v, 3000 + Math.random() * 2000, 'highpass', { at: Math.random() * dur });
    for (const at of [dur * 0.35, dur * 0.6]) this._tone('sawtooth', 900 + Math.random() * 300, 520, 0.7, 0.07 * v, { at, dist: true });
  }
  airRelease(v = 1) { // brakes released at a stop : a long hiss
    if (!this.ctx || v < 0.03) return;
    this._noise(1.6, 0.3 * v, 2400, 'highpass', { atk: 0.02, f1: 900 });
  }
  trainDoors(v = 1) { // door beeps, then the doors slide (hiss and thump)
    if (!this.ctx || v < 0.03) return;
    for (let i = 0; i < 3; i++) this._tone('square', 1480, 1480, 0.09, 0.05 * v, { at: i * 0.18 });
    this._noise(0.9, 0.12 * v, 900, 'bandpass', { at: 0.55, q: 0.8 });
    this._noise(0.12, 0.25 * v, 220, 'lowpass', { at: 1.45 });
  }
  trainHorn(v = 1) { // SNCF TGV two-tone pneumatic horn
    if (!this.ctx || v < 0.03) return;
    this._tone('sawtooth', 370, 370, 0.45, 0.28 * v, { send: 0.3 });
    this._tone('sawtooth', 311, 311, 0.45, 0.24 * v, { send: 0.3 });
    this._tone('sawtooth', 470, 470, 0.65, 0.32 * v, { at: 0.45, send: 0.3 });
    this._tone('sawtooth', 370, 370, 0.65, 0.28 * v, { at: 0.45, send: 0.3 });
  }
  paSpeak(text, { panic = false, delay = 0 } = {}) { // haut-parleur TGV : clic/souffle micro + voix française
    if (!text || this.volume <= 0.01) return;
    const tAt = Math.max(0, delay);
    if (this.ctx) {
      this._noise(0.05, 0.10 * (panic ? 1.3 : 1), 2200, 'bandpass', { at: tAt, q: 1.8 });
      this._tone('sine', panic ? 880 : 1200, panic ? 540 : 1200, 0.035, 0.04, { at: tAt });
      if (panic) this._noise(0.32, 0.06, 1700, 'bandpass', { at: tAt + 0.05, q: 0.9 });
    }
    try {
      const ss = typeof window !== 'undefined' && window.speechSynthesis;
      if (!ss || typeof SpeechSynthesisUtterance === 'undefined') return;
      if (this._paTimer) { clearTimeout(this._paTimer); this._paTimer = null; }
      const fire = () => {
        this._paTimer = null;
        if (this.volume <= 0.01) return;
        try {
          ss.cancel();
          const u = new SpeechSynthesisUtterance(text);
          u.lang = 'fr-FR';
          const voices = ss.getVoices?.() || [];
          const fr = voices.find((vo) => /^fr\b/i.test(vo.lang) && /french|fran|thomas|amelie|audrey|denise|henri|paul|julie/i.test(vo.name))
            || voices.find((vo) => /^fr/i.test(vo.lang));
          if (fr) u.voice = fr;
          u.rate = panic ? 1.12 : 0.98;
          u.pitch = panic ? 1.14 : 1.0;
          u.volume = Math.min(1, this.volume * (panic ? 0.95 : 0.85));
          ss.speak(u);
        } catch { /* environnement sans synthèse vocale */ }
      };
      if (tAt > 0.02) this._paTimer = setTimeout(fire, tAt * 1000);
      else fire();
    } catch { /* no-op */ }
  }
  stopVoices() {
    if (this._paTimer) { clearTimeout(this._paTimer); this._paTimer = null; }
    try {
      if (typeof window !== 'undefined' && window.speechSynthesis) window.speechSynthesis.cancel();
    } catch { /* no-op */ }
  }

  // ------------------------------------------------------------ Footsteps and ambience loops
  // surface : 'stone' (cobble) | 'wood' (interior, upper floors) | 'metal' (train, tram) | 'concrete' (station) ; v : 0..1 (distance, sprint, crawl)
  step(surface = 'stone', v = 1) {
    const A = CONFIG.audio.step;
    if (!this.ctx || v < 0.03) return;
    const S = A.surfaces[surface] || A.surfaces.stone, k = v * A.vol * S.vol, p = S.pitch * rnd(0.88, 1.12);
    if (surface === 'wood') {
      this._tone('triangle', 190 * p, 95 * p, 0.1, 0.6 * k);
      this._noise(0.08, 0.3 * k, 700 * p, 'bandpass', { q: 1.6 });
      if (Math.random() < 0.12) this._tone('triangle', 300 * p, 240 * p, 0.22, 0.05 * k, { at: 0.03 }); // a board creaks
    } else if (surface === 'metal') {
      this._noise(0.05, 0.4 * k, 2400 * p, 'bandpass', { q: 3 });
      this._tone('square', 460 * p, 300 * p, 0.05, 0.12 * k);
      this._tone('sine', 820 * p, 790 * p, 0.22, 0.12 * k, { at: 0.005 }); // the floor rings
      this._tone('sine', 95, 60, 0.12, 0.35 * k);
    } else if (surface === 'concrete') {
      this._noise(0.05, 0.45 * k, 2200 * p, 'lowpass');
      this._tone('sine', 140 * p, 85 * p, 0.07, 0.4 * k);
      this._noise(0.02, 0.18 * k, 4500, 'highpass', { at: 0.003 });
    } else { // stone, cobblestones : a dull tock and a gritty tick
      this._noise(0.06, 0.55 * k, 1100 * p, 'lowpass', { f1: 500 });
      this._noise(0.025, 0.25 * k, 3800 * p, 'highpass', { at: 0.004 });
      this._tone('sine', 120 * p, 65 * p, 0.07, 0.5 * k);
    }
  }
  // City ambience : { start, update(night 0..1, zoneIndex, hour?, level?), stop } ; zoneIndex < 0 fades it out (see src/audioAmbience.js)
  createCityAmbience() { return this._ambience(buildCity); }
  // Station ambience : { start, update(zoneName, night, level?), stop } ; a null zoneName fades it out
  createStationAmbience() { return this._ambience(buildStation); }
  _ambience(build) { // the graph exists only between start() and stop() (no node while idle)
    if (!this.ctx) return null;
    let g = null;
    return {
      start: () => { if (!g) g = build(this); },
      update: (a, b, c, d) => { if (g) g.update(a, b, c, d); },
      stop: () => { if (g) { g.stop(); g = null; } },
      get running() { return !!g; },
    };
  }
  // Level crossing seen from the train : one ding of the electric bell. v 0..1, doppler = pitch ratio (c / (c + closing speed) : above 1 approaching)
  crossingDing(v = 1, doppler = 1) {
    if (!this.ctx || v < 0.03) return;
    const f = CONFIG.audio.crossing.freq * doppler;
    this._tone('sine', f, f * 0.995, 0.3, 0.3 * v, { atk: 0.002, send: 0.15 });
    this._tone('sine', f * 2.4, f * 2.38, 0.18, 0.09 * v, { atk: 0.002 });
    this._noise(0.02, 0.12 * v, 4000, 'bandpass', { q: 2, atk: 0.001 });
  }
  // The train crosses a bridge : a hollow boom of the deck, the girders drumming (resonant noise) for `dur` s, a low tone ; v 0..1
  bridgeRumble(v = 1, dur = 3) {
    if (!this.ctx || v < 0.03) return;
    dur = clamp(dur, 0.6, 12);
    const c = this.ctx, t = c.currentTime, g = c.createGain(), e = t + dur;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.25); g.gain.setValueAtTime(v, Math.max(t + 0.25, e - 0.4)); g.gain.linearRampToValueAtTime(0.0001, e + 0.4);
    g.connect(this.bus);
    const layer = (type, f, q, vol) => { // a looping noise through a filter : a steady plateau (the girders drum for the whole crossing)
      const s = c.createBufferSource(), fl = c.createBiquadFilter(), gn = c.createGain();
      s.buffer = this.noiseBuf; s.loop = true; fl.type = type; fl.frequency.value = f; fl.Q.value = q; gn.gain.value = vol;
      s.connect(fl).connect(gn).connect(g); s.start(t, Math.random() * 1.5); s.stop(e + 0.45);
    };
    layer('lowpass', 180, 0.7, 0.5); layer('bandpass', 420, 5, 0.16);
    const o = c.createOscillator(), og = c.createGain(); // low drone of the deck
    o.type = 'sine'; o.frequency.value = 52; og.gain.value = 0.3; o.connect(og).connect(g); o.start(t); o.stop(e + 0.45);
    this._tone('sine', 90, 60, 0.3, 0.45 * v); // the entry boom
  }

  // ------------------------------------------------------------ Interface et ambiance
  buy() {
    if (!this.ctx) return;
    this._tone('sine', 1320, 1320, 0.1, 0.18);
    this._tone('sine', 1760, 1760, 0.2, 0.18, { at: 0.07 });
  }
  chat(v = 1) { // message de chat reçu : deux petites notes douces (discret, bien moins fort que les alertes)
    if (!this.ctx || v < 0.03) return;
    this._tone('sine', 880, 880, 0.08, 0.07 * v);
    this._tone('sine', 1175, 1175, 0.12, 0.07 * v, { at: 0.07 });
  }
  deny() {
    if (!this.ctx) return;
    this._tone('square', 150, 120, 0.2, 0.15);
  }
  roundStart() {
    if (!this.ctx) return;
    // Cor sinistre montant (style manche zombie)
    this.music?.setLull(false);
    this._tone('sawtooth', 65, 82, 1.2, 0.3, { send: 0.4 });
    this._tone('sawtooth', 82, 110, 1.4, 0.35, { at: 0.4, send: 0.4 });
    this._tone('sine', 440, 330, 0.6, 0.2, { at: 0.9 });
  }
  roundEnd() {
    if (!this.ctx) return;
    this.music?.setLull(true);
    this._tone('sine', 520, 390, 0.8, 0.25, { send: 0.3 });
    this._tone('sine', 390, 260, 1.0, 0.2, { at: 0.4, send: 0.3 });
  }
  powerup() {
    if (!this.ctx) return;
    // Fanfare arpeggio
    [392, 523, 659, 784, 1046].forEach((f, i) => this._tone('triangle', f, f * 1.02, 0.22, 0.25, { at: i * 0.09, send: 0.2 }));
  }
  nuke() {
    if (!this.ctx) return;
    this._noise(1.4, 0.9, 900, 'lowpass', { f1: 150, send: 0.8 });
    this._tone('sine', 150, 25, 1.4, 0.8);
    this._tone('sawtooth', 100, 30, 0.8, 0.3, { dist: true });
  }
  heliRotor(dur = 12) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, step = 0.095, n = Math.floor(dur / step);
    // Turbine whine
    const osc = this.ctx.createOscillator(), g = this.ctx.createGain();
    osc.type = 'sawtooth'; osc.frequency.setValueAtTime(160, t); osc.frequency.linearRampToValueAtTime(220, t + 2.5);
    const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 340; f.Q.value = 2.5;
    g.gain.setValueAtTime(0.001, t); g.gain.linearRampToValueAtTime(0.06, t + 0.8); g.gain.setValueAtTime(0.06, t + dur - 1.2); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(f); f.connect(g); g.connect(this.master); osc.start(t); osc.stop(t + dur);
    // Blade chop pulses
    for (let i = 0; i < n; i++) {
      const at = i * step, env = at < 1.2 ? 0.4 + 0.6 * (at / 1.2) : at > dur - 1.5 ? Math.max(0.15, (dur - at) / 1.5) : 1;
      this._noise(0.065, 0.16 * env, 260, 'bandpass', { at, f1: 140 });
      this._tone('triangle', 68, 42, 0.055, 0.13 * env, { at });
    }
  }
  tick(p = 0) { // défilement des armes de la boîte mystère
    if (!this.ctx) return;
    this._tone('triangle', 700 + 500 * p, 500 + 300 * p, 0.05, 0.12);
  }
  papWork() { // grondement mécanique du Pack-a-Punch
    if (!this.ctx) return;
    this._noise(4.2, 0.35, 500, 'lowpass');
    this._tone('sawtooth', 70, 190, 4.2, 0.18);
  }
  bell() { // cloche grave de la cathédrale
    if (!this.ctx) return;
    this._tone('sine', 196, 194, 2.5, 0.45, { send: 0.6 });
    this._tone('sine', 392, 388, 1.8, 0.2, { send: 0.6 });
    this._tone('triangle', 98, 97, 2.8, 0.25, { send: 0.6 });
  }
  explosion(v = 1) {
    if (!this.ctx || v < 0.03) return;
    this._noise(1.4, 0.95 * v, 700, 'lowpass', { f1: 120, send: 0.7 });
    this._noise(0.3, 0.6 * v, 3000, 'lowpass', { f1: 500 });
    this._tone('sine', 120, 28, 1.0, 0.8 * v);
    this._tone('sawtooth', 90, 30, 0.4, 0.3 * v, { dist: true });
  }
  pap() {
    if (!this.ctx) return;
    [220, 277, 330, 440, 554, 660].forEach((f, i) => this._tone('sawtooth', f, f * 1.01, 0.3, 0.12, { at: i * 0.11, send: 0.3 }));
  }
  jingle() {
    if (!this.ctx) return;
    [523, 659, 784, 659, 523].forEach((f, i) => this._tone('triangle', f, f, 0.18, 0.18, { at: i * 0.14 }));
  }
  knock(v = 1) {
    if (!this.ctx || v < 0.03) return;
    this._noise(0.09, 0.6 * v, 260, 'lowpass');
    this._tone('sine', 150, 55, 0.12, 0.45 * v);
  }
  glass(v = 1) {
    if (!this.ctx || v < 0.03) return;
    this._noise(0.4, 0.8 * v, 6500, 'highpass', { send: 0.3 });
    this._noise(0.25, 0.5 * v, 2800, 'bandpass');
    for (let i = 0; i < 4; i++) this._noise(0.06, 0.3 * v, 7000 + i * 500, 'highpass', { at: 0.12 + i * 0.09 });
  }
  rumble(v = 1) {
    if (!this.ctx || v < 0.03) return;
    this._noise(1.0, 0.6 * v, 220, 'lowpass');
    this._tone('sine', 62, 34, 1.0, 0.5 * v);
  }
  dirt(v = 1) {
    if (!this.ctx || v < 0.03) return;
    this._noise(0.45, 0.6 * v, 900, 'lowpass');
  }

  // Charge un bruitage court (< 3 s) depuis public/sfx/ (jamais de musique longue ici : streaming <audio> uniquement)
  async loadSample(name, url) {
    if (!this.ctx || !name || !url) return false;
    try {
      const res = await fetch(url);
      if (!res.ok) return false;
      const buf = await this.ctx.decodeAudioData(await res.arrayBuffer());
      if (buf.duration > 5) return false; // garde RAM : samples courts uniquement
      (this._samples ||= new Map()).set(name, buf);
      return true;
    } catch { return false; }
  }

  _playSample(name, volume = 1, rate = 1) {
    const buf = this._samples?.get(name);
    if (!buf || !this.ctx || !this.bus) return false;
    const src = this.ctx.createBufferSource();
    const g = this.ctx.createGain();
    src.buffer = buf;
    src.playbackRate.value = rate * rnd(0.94, 1.06);
    g.gain.value = clamp(volume, 0, 1.5);
    src.connect(g).connect(this.bus);
    src.start(this.ctx.currentTime);
    return true;
  }

  // Râle de zombie : 4 profils vocaux selon la variante (civil, sprinter, brute, hazmat)
  groan(volume, variant = null) {
    if (!this.ctx || volume <= 0.01) return;
    const v = variant || ['civil', 'civil', 'sprinter', 'brute', 'hazmat'][Math.floor(Math.random() * 5)];
    if (this._playSample(`groan_${v}`, volume * 0.85)) return;
    const c = this.ctx, t = c.currentTime;
    const prof = v === 'brute'
      ? { dur: [1.1, 1.7], base: [52, 74], lfo: [3.2, 4.8], vowel: [[360, 210], [740, 480]], wave: 'sawtooth', q: 4.5, breath: 0.14 }
      : v === 'sprinter'
        ? { dur: [0.55, 0.95], base: [120, 165], lfo: [7.0, 10.5], vowel: [[760, 520], [1420, 1020]], wave: 'sawtooth', q: 6, breath: 0.12 }
        : v === 'hazmat'
          ? { dur: [0.85, 1.35], base: [64, 92], lfo: [5.5, 8.2], vowel: [[480, 290], [920, 610]], wave: 'square', q: 5.2, breath: 0.2 }
          : { dur: [0.9, 1.5], base: [70, 115], lfo: [4.5, 7], vowel: [[520, 330], [1000, 700]], wave: 'sawtooth', q: 5, breath: 0.1 };
    const dur = rnd(prof.dur[0], prof.dur[1]);
    const base = rnd(prof.base[0], prof.base[1]);
    const o = c.createOscillator();
    o.type = prof.wave;
    o.frequency.setValueAtTime(base * 1.1, t);
    o.frequency.linearRampToValueAtTime(base * 0.55, t + dur);
    const lfo = c.createOscillator();
    lfo.frequency.value = rnd(prof.lfo[0], prof.lfo[1]);
    const lg = c.createGain();
    lg.gain.value = base * 0.055;
    lfo.connect(lg).connect(o.frequency);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(volume * 0.34, t + 0.18);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    for (const [f0, f1] of prof.vowel) {
      const f = c.createBiquadFilter();
      f.type = 'bandpass';
      f.Q.value = prof.q;
      f.frequency.setValueAtTime(f0, t);
      f.frequency.linearRampToValueAtTime(f1, t + dur);
      o.connect(f).connect(g);
    }
    g.connect(this.bus);
    o.start(t); lfo.start(t);
    o.stop(t + dur + 0.05); lfo.stop(t + dur + 0.05);
    this._noise(dur * 0.8, volume * prof.breath, v === 'hazmat' ? 460 : 600, 'bandpass', { q: 1.2, atk: 0.18 });
  }
}
