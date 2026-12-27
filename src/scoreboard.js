// Tableau des scores et statistiques de partie (v0.50.0).
// Affiché en maintenant la touche [TAB] pendant le jeu, sans interrompre la partie (pointer lock conservé, le jeu continue).
import { CONFIG } from './config.js';
import { slotColor } from './characters.js';
import { escapeHtml, finiteNumber, formatNumber } from './html.js';

export class Scoreboard {
  constructor(game) {
    this.game = game;
    this.el = document.getElementById('scoreboard');
    this.list = document.getElementById('sbList');
    this.mode = document.getElementById('sbMode');
    this.round = document.getElementById('sbRound');
    this.time = document.getElementById('sbTime');
    this.totalKills = document.getElementById('sbTotalKills');
    this.perks = document.getElementById('sbPerks');
    this.visible = false;
    this.lastUpdate = 0;
  }

  show() {
    if (!this.el) return;
    this.visible = true;
    this.el.classList.remove('hidden');
    this.render();
  }

  hide() {
    if (!this.el) return;
    this.visible = false;
    this.el.classList.add('hidden');
  }

  toggle() {
    if (this.visible) this.hide();
    else this.show();
  }

  update(dt) {
    if (!this.visible) return;
    this.lastUpdate += dt;
    if (this.lastUpdate >= 0.1) {
      this.lastUpdate = 0;
      this.render();
    }
  }

  formatTime(s) {
    const m = Math.floor(s / 60);
    const sec = Math.floor(s % 60);
    return `${m.toString().padStart(2, '0')}:${sec.toString().padStart(2, '0')}`;
  }

  render() {
    const g = this.game;
    if (!g || !this.el) return;
    const p = g.player;

    // En-tête
    if (this.round) this.round.textContent = `MANCHE ${g.round || 1}`;
    if (this.time) this.time.textContent = this.formatTime(g.time || 0);

    const remotes = [...g.remotes.values()];
    const totalKills = finiteNumber(g.kills) + remotes.reduce((acc, r) => acc + finiteNumber(r.kills), 0);
    if (this.totalKills) this.totalKills.textContent = formatNumber(totalKills);

    if (this.mode) {
      if (g.isMultiplayer) {
        const roomCode = g.roomCode || g.net?.room;
        this.mode.textContent = `CO-OP EN LIGNE · ${1 + remotes.length}/4 JOUEURS${roomCode ? ` · SALON [${roomCode}]` : ''}`;
      } else {
        this.mode.textContent = 'PARTIE SOLO · STRASBOURG';
      }
    }

    // Joueur local
    const myName = g.playerName || 'Vous';
    const mySlot = Math.max(0, Math.floor(finiteNumber(g.mySlot)));
    const myColor = slotColor(mySlot);

    const myW = p?.curW;
    const myWepCfg = myW && typeof myW.id === 'string' && Object.hasOwn(CONFIG.weapons, myW.id) ? CONFIG.weapons[myW.id] : null;
    const myPap = Math.max(0, Math.min(3, Math.floor(finiteNumber(myW?.pap))));
    const myWepName = (myWepCfg?.name || String(myW?.id || 'ARME').toUpperCase()) + (myPap > 0 ? ` PaP ${['I', 'II', 'III'][myPap - 1]}` : '');

    const myStatus = p?.dead
      ? '<span class="sb-status-dead">🔴 ÉLIMINÉ</span>'
      : p?.downed
      ? `<span class="sb-status-down">🟡 À TERRE (${Math.ceil(finiteNumber(p.bleedout))}s)</span>`
      : '<span class="sb-status-alive">🟢 EN VIE</span>';

    const myHp = finiteNumber(p?.health);
    const myMaxHp = Math.max(1, finiteNumber(p?.maxHealth, 100));
    const myHpFrac = Math.max(0, Math.min(1, myHp / myMaxHp));
    const myHpColor = myHpFrac > 0.5 ? '#22c55e' : myHpFrac > 0.25 ? '#eab308' : '#ef4444';
    const myPing = g.isMultiplayer ? (g.net?.isHost ? '0 ms (HÔTE)' : `${Math.round(finiteNumber(g.netPing))} ms`) : 'LOCAL';

    let html = `
      <tr class="sb-row sb-row-me">
        <td>
          <div class="sb-player-cell">
            <span class="sb-slot-dot" style="background:${myColor};color:${myColor}"></span>
            <span class="sb-pname">${escapeHtml(myName)}<span class="sb-badge-me">VOUS</span></span>
          </div>
        </td>
        <td>${myStatus}</td>
        <td class="sb-pts">${formatNumber(g.points)}</td>
        <td class="sb-kills">${formatNumber(g.kills)}</td>
        <td class="sb-hs">${formatNumber(g.headshots)}</td>
        <td class="sb-revs">${formatNumber(g.statRevives)}</td>
        <td class="sb-downs">${formatNumber(p?.statDowns)}</td>
        <td><span class="sb-wep">${escapeHtml(myWepName)}</span></td>
        <td>
          <div class="sb-hp-box">
            <div class="sb-hp-bar"><div class="sb-hp-fill" style="width:${Math.round(myHpFrac * 100)}%;background:${myHpColor}"></div></div>
            <span class="sb-hp-txt">${Math.round(myHp)} / ${Math.round(myMaxHp)} PV</span>
          </div>
        </td>
        <td class="sb-ping">${escapeHtml(myPing)}</td>
      </tr>
    `;

    // Joueurs distants (multijoueur)
    for (const r of remotes) {
      const rColor = slotColor(Math.max(0, Math.floor(finiteNumber(r.slot, 1))));
      const rStatus = r.dead
        ? '<span class="sb-status-dead">🔴 ÉLIMINÉ</span>'
        : r.downed
        ? `<span class="sb-status-down">🟡 À TERRE (${Math.ceil(finiteNumber(r.bo))}s)</span>`
        : '<span class="sb-status-alive">🟢 EN VIE</span>';

      const rWepCfg = typeof r.weapon === 'string' && Object.hasOwn(CONFIG.weapons, r.weapon) ? CONFIG.weapons[r.weapon] : null;
      const rPap = Math.max(0, Math.min(3, Math.floor(finiteNumber(r.pap))));
      const rWepName = (rWepCfg?.name || String(r.weapon || 'ARME').toUpperCase()) + (rPap > 0 ? ` PaP ${['I', 'II', 'III'][rPap - 1]}` : '');

      const rHp = finiteNumber(r.health);
      const rHpFrac = Math.max(0, Math.min(1, rHp / 100));
      const rHpColor = rHpFrac > 0.5 ? '#22c55e' : rHpFrac > 0.25 ? '#eab308' : '#ef4444';
      const rPingValue = finiteNumber(r.ping);
      const rPing = rPingValue > 0 ? `${Math.round(rPingValue)} ms` : (r.id === g.net?.hostId ? '0 ms (HÔTE)' : '--');

      html += `
        <tr class="sb-row">
          <td>
            <div class="sb-player-cell">
              <span class="sb-slot-dot" style="background:${rColor};color:${rColor}"></span>
              <span class="sb-pname">${escapeHtml(r.name || 'Joueur')}</span>
            </div>
          </td>
          <td>${rStatus}</td>
          <td class="sb-pts">${formatNumber(r.points)}</td>
          <td class="sb-kills">${formatNumber(r.kills)}</td>
          <td class="sb-hs">${formatNumber(r.headshots)}</td>
          <td class="sb-revs">${formatNumber(r.revs)}</td>
          <td class="sb-downs">${formatNumber(r.downs)}</td>
          <td><span class="sb-wep">${escapeHtml(rWepName)}</span></td>
          <td>
            <div class="sb-hp-box">
              <div class="sb-hp-bar"><div class="sb-hp-fill" style="width:${Math.round(rHpFrac * 100)}%;background:${rHpColor}"></div></div>
              <span class="sb-hp-txt">${Math.round(rHp)} PV</span>
            </div>
          </td>
          <td class="sb-ping">${escapeHtml(rPing)}</td>
        </tr>
      `;
    }

    if (this.list) this.list.innerHTML = html;

    // Atouts actifs du joueur local
    if (this.perks) {
      const activePerks = Object.keys(CONFIG.perks).filter((k) => p?.perks?.[k]);
      if (activePerks.length) {
        this.perks.innerHTML = '<span style="font-size:11px;color:#94a3b8;margin-right:6px;">ATOUTS :</span>' +
          activePerks.map((k) => {
            const perk = CONFIG.perks[k];
            return `<span class="sb-perk-pill" style="background:${perk.color}">${escapeHtml(perk.name)}</span>`;
          }).join('');
      } else {
        this.perks.innerHTML = '<span style="font-size:11px;color:#64748b;">AUCUN ATOUT ACTIF</span>';
      }
    }
  }
}
