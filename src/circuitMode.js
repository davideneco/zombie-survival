import { CONFIG, MAPS, setMap } from './config.js';

// UI and small runtime hooks for the zombie-free, free-roam vehicle circuit.
export function installCircuitMode(game, { world, hud }) {
  const menuBtn = document.getElementById('btnSelectMap');
  const pauseBtn = document.getElementById('btnPauseMap');
  const target = () => (CONFIG.map === 'circuit' ? 'strasbourg' : 'circuit');
  const syncButtons = () => {
    const circuit = CONFIG.map === 'circuit';
    const label = circuit ? '🗺️ CARTE : GRANDE ÎLE DE STRASBOURG' : '🏁 CARTE : STRASBOURG RING — ESSAIS VÉHICULES';
    if (menuBtn) {
      menuBtn.textContent = `${label} (CHANGER)`;
      menuBtn.disabled = game.isMultiplayer;
      menuBtn.title = game.isMultiplayer ? 'Quittez le salon pour changer de carte' : '';
    }
    if (pauseBtn) {
      pauseBtn.textContent = circuit ? '🗺️ ALLER SUR : GRANDE ÎLE DE STRASBOURG' : '🏁 ALLER SUR : STRASBOURG RING';
      pauseBtn.disabled = game.isMultiplayer;
      pauseBtn.title = game.isMultiplayer ? 'Quittez le salon pour changer de carte' : '';
    }
  };
  const changeMap = (e) => {
    e.stopPropagation();
    if (game.isMultiplayer) return;
    setMap(target());
  };
  menuBtn?.addEventListener('click', changeMap);
  pauseBtn?.addEventListener('click', changeMap);
  syncButtons();
  game.syncCircuitButtons = syncButtons;

  if (!world.isCircuitTest) return;
  document.body.classList.add('circuit-mode');
  const head = document.querySelector('#menuPanel .menu-head small');
  if (head) head.textContent = 'Circuit d’essai en libre circulation, seul ou jusqu’à 4 joueurs';
  const solo = document.getElementById('btnSolo');
  if (solo) solo.textContent = '▶ EXPLORER LE CIRCUIT';
  const host = document.getElementById('btnHost');
  if (host) host.textContent = 'CRÉER UN SALON CIRCUIT';
  const coopLabel = document.querySelector('.coop-box-label');
  if (coopLabel) coopLabel.textContent = '🌐 Multijoueur libre (1–4 joueurs)';

  let panel = document.getElementById('circuitHelp');
  if (!panel) {
    panel = document.createElement('div');
    panel.id = 'circuitHelp';
    panel.innerHTML = '<b>STRASBOURG RING</b><span>Libre circulation · aucun zombie · aucune arme</span><small>E : monter / descendre · ZQSD : conduire · Espace : frein · V : vue</small><em></em>';
    hud.el.hud.appendChild(panel);
  }
  const status = panel.querySelector('em');
  let lastStatus = '';
  let statusT = 0;
  game.onCircuitReset = () => {
    game.player.mouseDown = false;
    game.player.aiming = false;
    lastStatus = '';
    if (game.started) hud.announce('CIRCUIT D’ESSAI', 'Explorez librement le paddock, la piste, le skidpad et les vibreurs. Aucun zombie.', 4500);
  };
  game.onCircuitTick = (dt) => {
    statusT -= dt;
    if (statusT > 0) return;
    statusT = 0.25;
    const p = game.player;
    const v = p.vehicle?.v;
    const zone = world.zoneNames[world.zoneOf(p.pos.x, p.pos.z, p.pos.y)] || 'Circuit';
    const next = v ? `${v.def.name} · ${zone} · ${v.state === 'ok' ? 'prêt à rouler' : 'retour au paddock en cours'}` : `À pied · ${zone} · borne de réparation gratuite`;
    if (next !== lastStatus) { status.textContent = next; lastStatus = next; }
  };
  game.circuitStatus = () => ({
    map: CONFIG.map,
    mapName: MAPS[CONFIG.map]?.name,
    freeRoam: true,
    zombies: game.zombies.length,
    vehicles: game.vehicles.length,
    vehicle: game.player.vehicle?.v?.type || null,
    position: { x: +game.player.pos.x.toFixed(2), y: +game.player.pos.y.toFixed(2), z: +game.player.pos.z.toFixed(2) },
  });

  // Read-only, on-demand physics inspection for the real headless harness.
  if (new URLSearchParams(location.search).has('debug')) {
    game.circuitVehicleTelemetry = (id) => {
      const v = id == null ? game.player.vehicle?.v : game.vehicles[id];
      if (!v) return null;
      return {
        schema: 1,
        id: v.id,
        type: v.type,
        replica: v.seats[0] !== game.localId(),
        speed: v.speed,
        lateralSpeed: v.vLat || 0,
        steerAngle: v.steerAngle || 0,
        kerb: world.kerbAt?.(v.pos.x, v.pos.z) || 0,
        position: { x: v.pos.x, y: v.pos.y, z: v.pos.z },
        ...v.physics.snapshot(),
      };
    };
  }
}
