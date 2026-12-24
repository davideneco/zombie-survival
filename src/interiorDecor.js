import { box, quad } from './interiors.js';

// =====================================================================
//  Reusable architectural & furniture decorator for fortified buildings (keyBuildings.js).
//  Pilot stage: enabled first on building #0 (Marché-Neuf, right at Place Kléber spawn).
//  All geometry is appended to the shared interior vertex-color buckets (W, F, M, LP),
//  so it adds ZERO new shader programs and ZERO draw calls when outside the building.
// =====================================================================

const PAL = {
  oak: [0.22, 0.14, 0.08],
  oakDark: [0.12, 0.07, 0.04],
  walnut: [0.17, 0.10, 0.06],
  pine: [0.32, 0.22, 0.13],
  stoneDark: [0.16, 0.15, 0.15],
  stoneLight: [0.32, 0.30, 0.27],
  iron: [0.10, 0.11, 0.12],
  brass: [0.54, 0.40, 0.16],
  copper: [0.44, 0.24, 0.14],
  cream: [0.58, 0.54, 0.48],
  linen: [0.48, 0.44, 0.38],
  sofaRed: [0.26, 0.07, 0.07],
  sofaTeal: [0.09, 0.18, 0.20],
  olive: [0.14, 0.19, 0.11],
  rugRed: [0.26, 0.06, 0.06],
  rugGold: [0.46, 0.34, 0.13],
  rugBlue: [0.08, 0.13, 0.22],
  rugTrim: [0.15, 0.10, 0.06],
  medWhite: [0.68, 0.68, 0.65],
  medRed: [0.58, 0.06, 0.06],
  fridge: [0.42, 0.46, 0.44],
  paper: [0.62, 0.58, 0.48],
  mapGreen: [0.20, 0.26, 0.17],
  burlap: [0.34, 0.27, 0.18],
  canColors: [[0.42, 0.11, 0.09], [0.11, 0.24, 0.30], [0.46, 0.34, 0.10], [0.16, 0.28, 0.13], [0.44, 0.40, 0.34], [0.30, 0.14, 0.22]],
  bookColors: [[0.34, 0.09, 0.08], [0.09, 0.18, 0.28], [0.12, 0.24, 0.13], [0.40, 0.30, 0.12], [0.24, 0.13, 0.19], [0.20, 0.16, 0.12]],
  artColors: [[0.14, 0.22, 0.28], [0.28, 0.18, 0.12], [0.15, 0.24, 0.16], [0.32, 0.15, 0.12]],
  lampGlow: [1.0, 0.84, 0.56],
  lampWarm: [1.0, 0.74, 0.42],
  lampAmber: [1.0, 0.58, 0.24],
};

const h2 = (a, b, k = 0) => {
  const s = Math.sin(a * 127.1 + b * 311.7 + k * 74.7) * 43758.5453;
  return s - Math.floor(s);
};

// Full 6-face oriented box (includes bottom face so beams, shelves, tabletops & headers look solid from below)
function box6(B, cx, y0, cz, ux, uz, w, h, d, col) {
  box(B, cx, y0, cz, ux, uz, w, h, d, col);
  const nx = -uz, nz = ux, hw = w / 2, hd = d / 2;
  const P = (s, t) => [cx + ux * s + nx * t, y0, cz + uz * s + nz * t];
  quad(B, P(-hw, -hd), P(hw, -hd), P(hw, hd), P(-hw, hd), [0, -1, 0], [col[0] * 0.68, col[1] * 0.68, col[2] * 0.68]);
}

// Smooth sloped beam between (s0, y0) and (s1, y1) at constant v (used for continuous stairwell handrails & stringers)
function slopedBar(B, P, eS, eV, s0, y0, s1, y1, v, thickY, widV, col) {
  const ds = s1 - s0, dy = y1 - y0, len = Math.hypot(ds, dy) || 1;
  const ts = ds / len, ty = dy / len;
  const ns = -ty, ny = ts; // perpendicular in the (s, y) plane
  const sgn = ny >= 0 ? 1 : -1;
  const us = ns * sgn, uy = ny * sgn;
  const hy = thickY / 2, hv = widV / 2;
  const pt = (s, y, vv) => { const [x, z] = P(s, vv); return [x, y, z]; };
  const a0 = pt(s0 - us * hy, y0 - uy * hy, v - hv), a1 = pt(s0 - us * hy, y0 - uy * hy, v + hv);
  const a2 = pt(s0 + us * hy, y0 + uy * hy, v + hv), a3 = pt(s0 + us * hy, y0 + uy * hy, v - hv);
  const b0 = pt(s1 - us * hy, y1 - uy * hy, v - hv), b1 = pt(s1 - us * hy, y1 - uy * hy, v + hv);
  const b2 = pt(s1 + us * hy, y1 + uy * hy, v + hv), b3 = pt(s1 + us * hy, y1 + uy * hy, v - hv);
  const quadOut = (p0, p1, p2, p3, n, k) => {
    const e1 = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]];
    const e2 = [p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]];
    const g = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    if (g[0] * n[0] + g[1] * n[1] + g[2] * n[2] < 0) [p1, p3] = [p3, p1];
    quad(B, p0, p1, p2, p3, n, [col[0] * k, col[1] * k, col[2] * k]);
  };
  quadOut(a3, b3, b2, a2, [eS[0] * us, uy, eS[1] * us], 1.1);       // top
  quadOut(a0, a1, b1, b0, [-eS[0] * us, -uy, -eS[1] * us], 0.68);  // bottom
  quadOut(a1, a2, b2, b1, [eV[0], 0, eV[1]], 0.95);                // +v side
  quadOut(a0, b0, b3, a3, [-eV[0], 0, -eV[1]], 0.85);              // -v side
  quadOut(a0, a3, a2, a1, [-eS[0] * ts, -ty, -eS[1] * ts], 0.8);   // start cap
  quadOut(b0, b1, b2, b3, [eS[0] * ts, ty, eS[1] * ts], 0.8);      // end cap
}

// Creates a coordinate builder in the keyBuilding's (s, v, y) local frame
function makeBuilder(lay, M, LP, collision, kb, rayPoly) {
  const { P, sdx, sdz, fx, fz, end, L, uAt } = lay;
  const eS = [sdx, sdz];
  const eV = [fx, fz];
  const hand = end >= 0 ? 1 : -1;

  // Exact raycast to the building's interior wall polygon along +dirV or +dirS
  const wallV = (s, v0, dirV, fallback = 3.0) => {
    const t = rayPoly ? rayPoly(L, uAt(s), v0, 0, dirV) : Infinity;
    return Number.isFinite(t) && t < 30 ? v0 + dirV * t : v0 + dirV * fallback;
  };
  const wallS = (s0, v, dirS, fallback = 3.0) => {
    const t = rayPoly ? rayPoly(L, uAt(s0), v, dirS * end, 0) : Infinity;
    return Number.isFinite(t) && t < 30 ? s0 + dirS * t : s0 + dirS * fallback;
  };

  // Placed solid 6-face box oriented along (ux, uz), with base at y0
  const lbox = (s, v, y0, wS, h, dV, col, rot = 0) => {
    const [cx, cz] = P(s, v);
    const c = Math.cos(rot), sn = Math.sin(rot);
    const ux = eS[0] * c + eV[0] * sn;
    const uz = eS[1] * c + eV[1] * sn;
    box6(M, cx, y0, cz, ux, uz, wS, h, dV, col);
  };

  const rail = (s0, y0, s1, y1, v, thickY, widV, col) => {
    slopedBar(M, P, eS, eV, s0, y0, s1, y1, v, thickY, widV, col);
  };

  // Raised 3D woven floor rug with contrasting border (beats woodMat polygonOffset at grazing angles, zero collision)
  const rug = (s, v, y, lenS, widV, col, borderCol = PAL.rugGold) => {
    const bi = Math.min(0.24, Math.min(lenS, widV) * 0.22);
    const ii = bi + Math.min(0.18, Math.min(lenS, widV) * 0.16);
    lbox(s, v, y + 0.008, lenS, 0.018, widV, PAL.rugTrim);
    lbox(s, v, y + 0.026, lenS - bi, 0.006, widV - bi, borderCol);
    lbox(s, v, y + 0.032, lenS - ii, 0.006, widV - ii, col);
  };

  // Solid OBB collision in local (s, v) coordinates (safe outward push via v0.126.1 OBBs, handedness-matched to eS x eV)
  const colBox = (s, v, yFloor, wS, dV, h, rot = 0, vault = false) => {
    const [cx, cz] = P(s, v);
    const baseAng = Math.atan2(eS[1], eS[0]);
    const y0 = yFloor <= 0.15 ? -Infinity : yFloor - 0.1;
    const y1 = yFloor <= 0.15 ? h : yFloor + h;
    collision.addBox(cx, cz, wS, dV, baseAng + hand * rot, y1, y0, 'furn', vault);
  };

  // Small emissive sconce on a wall surface (no extra PointLight unless explicitly asked)
  const sconce = (s, v, y, faceSignV, onS = false) => {
    if (onS) {
      lbox(s, v, y - 0.08, 0.06, 0.16, 0.14, PAL.iron);
      lbox(s + faceSignV * 0.09, v, y - 0.05, 0.08, 0.22, 0.16, PAL.brass);
      const [x, z] = P(s + faceSignV * 0.14, v);
      box6(LP, x, y - 0.02, z, eS[0], eS[1], 0.11, 0.18, 0.11, PAL.lampWarm);
    } else {
      lbox(s, v, y - 0.08, 0.14, 0.16, 0.06, PAL.iron);
      lbox(s, v + faceSignV * 0.09, y - 0.05, 0.16, 0.22, 0.08, PAL.brass);
      const [x, z] = P(s, v + faceSignV * 0.14);
      box6(LP, x, y - 0.02, z, eS[0], eS[1], 0.11, 0.18, 0.11, PAL.lampWarm);
    }
  };

  // Framed painting / chalkboard / tactical board hanging flush on a wall
  const painting = (s, v, y, w, h, onS, faceSign, seed = 0) => {
    const sky = PAL.artColors[Math.floor(h2(s, v, seed) * PAL.artColors.length)];
    const fg = [sky[0] * 0.45 + 0.04, sky[1] * 0.45 + 0.04, sky[2] * 0.42 + 0.03];
    const hz = [PAL.cream[0] * 0.72, PAL.cream[1] * 0.64, PAL.cream[2] * 0.50];
    if (onS) {
      lbox(s + faceSign * 0.03, v, y - h / 2 - 0.05, 0.05, h + 0.10, w + 0.10, PAL.oakDark);
      lbox(s + faceSign * 0.045, v, y - h / 2, 0.03, h, w, PAL.linen);
      lbox(s + faceSign * 0.055, v, y - h * 0.40, 0.025, h * 0.80, w * 0.88, sky);
      lbox(s + faceSign * 0.062, v, y - h * 0.40, 0.018, h * 0.30, w * 0.88, fg);
      lbox(s + faceSign * 0.068, v, y - h * 0.10, 0.015, h * 0.08, w * 0.88, hz);
      lbox(s + faceSign * 0.072, v + w * 0.14, y - h * 0.16, 0.015, h * 0.28, w * 0.14, PAL.oakDark);
    } else {
      lbox(s, v + faceSign * 0.03, y - h / 2 - 0.05, w + 0.10, h + 0.10, 0.05, PAL.oakDark);
      lbox(s, v + faceSign * 0.045, y - h / 2, w, h, 0.03, PAL.linen);
      lbox(s, v + faceSign * 0.055, y - h * 0.40, w * 0.88, h * 0.80, 0.025, sky);
      lbox(s, v + faceSign * 0.062, y - h * 0.40, w * 0.88, h * 0.30, 0.018, fg);
      lbox(s, v + faceSign * 0.068, y - h * 0.10, w * 0.88, h * 0.08, 0.015, hz);
      lbox(s + w * 0.14, v + faceSign * 0.072, y - h * 0.16, w * 0.14, h * 0.28, 0.015, PAL.oakDark);
    }
  };

  // Cast-iron wall radiator
  const radiator = (s, v, y, len, onS, faceSign) => {
    const off = faceSign * 0.11;
    const rs = onS ? s + off : s;
    const rv = onS ? v : v + off;
    const fins = Math.max(4, Math.floor(len / 0.11));
    for (let i = 0; i < fins; i++) {
      const d = (i - (fins - 1) / 2) * 0.105;
      lbox(onS ? rs : rs + d, onS ? rv + d : rv, y + 0.08, onS ? 0.12 : 0.05, 0.56, onS ? 0.05 : 0.12, PAL.stoneDark);
    }
    lbox(rs, rv, y + 0.15, onS ? 0.10 : len, 0.04, onS ? len : 0.10, PAL.iron);
    lbox(rs, rv, y + 0.54, onS ? 0.10 : len, 0.04, onS ? len : 0.10, PAL.iron);
  };

  // Exposed dark oak ceiling beam with subtle corbels at both ends
  const beamV = (s, v0, v1, yc) => {
    const vm = (v0 + v1) / 2, len = Math.abs(v1 - v0);
    if (len < 0.3) return;
    lbox(s, vm, yc - 0.19, 0.18, 0.19, len, PAL.oakDark);
    lbox(s, vm, yc - 0.22, 0.22, 0.04, len, PAL.walnut); // bottom lip
    for (const ev of [Math.min(v0, v1) + 0.14, Math.max(v0, v1) - 0.14]) lbox(s, ev, yc - 0.30, 0.14, 0.11, 0.22, PAL.oakDark);
  };

  // Door casing + recessed ajar panelled door
  const doorwayFrame = (s, v, y, doorW, onS, swingSign, seed = 0) => {
    const dH = 2.22;
    if (onS) {
      for (const dv of [-doorW / 2 - 0.05, doorW / 2 + 0.05]) lbox(s, v + dv, y, 0.24, dH, 0.09, PAL.oakDark);
      lbox(s, v, y + dH - 0.02, 0.26, 0.10, doorW + 0.22, PAL.oakDark);
      // Half-open panelled door swung inward
      const ang = 0.55 + h2(s, v, seed) * 0.35;
      const dw = Math.min(0.92, doorW * 0.85);
      const hs = s + swingSign * Math.sin(ang) * (dw * 0.45);
      const hv = v - doorW * 0.46 + Math.cos(ang) * (dw * 0.45);
      lbox(hs, hv, y + 0.02, 0.05, dH - 0.08, dw, PAL.oak, -swingSign * ang);
      lbox(hs, hv, y + 1.02, 0.10, 0.06, 0.12, PAL.brass, -swingSign * ang);
    } else {
      for (const ds of [-doorW / 2 - 0.05, doorW / 2 + 0.05]) lbox(s + ds, v, y, 0.09, dH, 0.24, PAL.oakDark);
      lbox(s, v, y + dH - 0.02, doorW + 0.22, 0.10, 0.26, PAL.oakDark);
      // Half-open panelled door swung into room (swingSign = -1 or +1 along v)
      const dw = Math.min(0.92, doorW * 0.82);
      const ang = 0.65 + h2(s, v, seed) * 0.35;
      const ds = s - doorW * 0.46 + Math.cos(ang) * (dw * 0.45);
      const dv = v + swingSign * (0.09 + Math.sin(ang) * (dw * 0.45));
      lbox(ds, dv, y + 0.02, dw, dH - 0.08, 0.05, PAL.oak, swingSign * ang);
      lbox(ds, dv, y + 1.02, 0.12, 0.06, 0.10, PAL.brass, swingSign * ang);
    }
  };

  // Stocked tall bookcase / shelving unit (v is the wall face, faceSignV points INTO the room)
  const bookcase = (s, v, y, w, h, d, faceSignV, seed = 0, stocked = 'books') => {
    const off = faceSignV * (d / 2);
    lbox(s, v + faceSignV * 0.02, y, w, h, 0.04, PAL.oakDark); // back panel flush on wall
    for (const k of [-1, 1]) lbox(s + k * (w / 2 - 0.03), v + off, y, 0.06, h, d, PAL.oakDark);
    lbox(s, v + off, y + h - 0.06, w + 0.06, 0.08, d + 0.04, PAL.walnut); // crown
    const shelves = Math.max(3, Math.floor(h / 0.46));
    for (let k = 0; k < shelves; k++) {
      const sy = y + 0.08 + k * ((h - 0.22) / (shelves - 1));
      lbox(s, v + off, sy, w - 0.06, 0.035, d, PAL.oak);
      if (k === shelves - 1) break;
      const count = Math.floor((w - 0.24) / 0.18);
      for (let i = 0; i < count; i++) {
        const hh = h2(s + i, v + k, seed + 11);
        if (hh < 0.22) continue;
        const bx = s - (w - 0.30) / 2 + i * 0.18;
        const pal = stocked === 'books' ? PAL.bookColors : PAL.canColors;
        const col = pal[Math.floor(h2(i, k, seed + 23) * pal.length)];
        const bh = stocked === 'books' ? 0.20 + hh * 0.13 : 0.14 + hh * 0.16;
        const bw = stocked === 'books' ? 0.06 + hh * 0.06 : 0.11;
        lbox(bx, v + off + faceSignV * 0.03, sy + 0.035, bw, bh, d * 0.65, col);
      }
    }
    colBox(s, v + off, y, w, d, h, 0, false);
  };

  // Plush sofa (base, legs, seat cushions, backrest, armrests, throw pillow)
  const sofa = (s, v, y, len, faceSignV, col = PAL.sofaRed) => {
    const d = 0.86;
    for (const ls of [-len / 2 + 0.1, len / 2 - 0.1]) for (const lv of [-0.32, 0.32]) lbox(s + ls, v + lv, y, 0.08, 0.12, 0.08, PAL.oakDark);
    lbox(s, v, y + 0.12, len, 0.20, d, col.map((c) => c * 0.85)); // base frame
    const cushions = 3, cw = (len - 0.28) / cushions;
    for (let i = 0; i < cushions; i++) {
      const cs = s - (len - 0.28) / 2 + cw * (i + 0.5);
      lbox(cs, v + faceSignV * 0.08, y + 0.32, cw - 0.03, 0.13, d - 0.24, col.map((c) => c * 1.12));
      lbox(cs, v - faceSignV * 0.28, y + 0.42, cw - 0.04, 0.40, 0.18, col.map((c) => c * 1.05));
    }
    // back & arms
    lbox(s, v - faceSignV * 0.36, y + 0.30, len, 0.56, 0.14, col.map((c) => c * 0.78));
    for (const side of [-1, 1]) lbox(s + side * (len / 2 - 0.09), v, y + 0.30, 0.18, 0.36, d, col.map((c) => c * 0.88));
    // throw pillow
    lbox(s + len * 0.28, v + faceSignV * 0.02, y + 0.45, 0.30, 0.24, 0.12, PAL.cream, 0.25);
    colBox(s, v, y, len, d, 0.85, 0, true);
  };

  // Wooden table with legs + optional chairs and tabletop clutter
  const table = (s, v, y, wS, dV, h = 0.76, col = PAL.oak, rot = 0) => {
    const hs = wS / 2 - 0.08, hv = dV / 2 - 0.08;
    const c = Math.cos(rot), sn = Math.sin(rot);
    for (const ds of [-hs, hs]) for (const dv of [-hv, hv]) {
      lbox(s + ds * c - dv * sn, v + ds * sn + dv * c, y, 0.07, h - 0.04, 0.07, PAL.oakDark, rot);
    }
    lbox(s, v, y + h - 0.05, wS, 0.05, dV, col, rot);
    lbox(s, v, y + h - 0.12, wS - 0.12, 0.07, dV - 0.12, PAL.oakDark, rot); // apron
    colBox(s, v, y, wS, dV, h, rot, true);
  };

  const chair = (s, v, y, rot = 0, col = PAL.walnut) => {
    const c = Math.cos(rot), sn = Math.sin(rot);
    const lp = (ds, dv) => [s + ds * c - dv * sn, v + ds * sn + dv * c];
    for (const [ds, dv] of [[-0.17, -0.17], [0.17, -0.17], [-0.17, 0.17], [0.17, 0.17]]) {
      const [px, pv] = lp(ds, dv);
      lbox(px, pv, y, 0.045, 0.44, 0.045, PAL.oakDark, rot);
    }
    lbox(s, v, y + 0.44, 0.42, 0.045, 0.42, col, rot);
    const [bx, bv] = lp(0, -0.18);
    lbox(bx, bv, y + 0.48, 0.40, 0.42, 0.04, col, rot);
    const [tx, tv] = lp(0, -0.18);
    lbox(tx, tv, y + 0.88, 0.42, 0.05, 0.055, PAL.oakDark, rot);
  };

  // Floor lamp with tripod/pedestal base & warm glowing shade
  const floorLamp = (s, v, y) => {
    lbox(s, v, y, 0.30, 0.04, 0.30, PAL.iron);
    lbox(s, v, y + 0.04, 0.04, 1.38, 0.04, PAL.brass);
    const [x, z] = P(s, v);
    box6(LP, x, y + 1.34, z, eS[0], eS[1], 0.32, 0.28, 0.32, PAL.lampGlow);
    lbox(s, v, y + 1.62, 0.34, 0.03, 0.34, PAL.iron);
  };

  // Double bed with carved headboard, mattress, folded duvet, 2 pillows
  const bed = (s, v, y, headDirV, lenV = 2.02, widS = 1.48) => {
    for (const ls of [-widS / 2 + 0.08, widS / 2 - 0.08]) for (const lv of [-lenV / 2 + 0.08, lenV / 2 - 0.08]) lbox(s + ls, v + lv, y, 0.09, 0.22, 0.09, PAL.oakDark);
    lbox(s, v, y + 0.20, widS, 0.14, lenV, PAL.oak); // frame
    lbox(s, v + headDirV * (lenV / 2 - 0.04), y + 0.20, widS + 0.06, 0.82, 0.08, PAL.oakDark); // headboard
    lbox(s, v - headDirV * (lenV / 2 - 0.04), y + 0.20, widS + 0.04, 0.38, 0.06, PAL.oakDark); // footboard
    lbox(s, v, y + 0.34, widS - 0.08, 0.22, lenV - 0.12, PAL.cream); // mattress
    lbox(s, v - headDirV * 0.28, y + 0.56, widS - 0.04, 0.09, lenV * 0.62, PAL.sofaTeal); // folded duvet
    lbox(s, v + headDirV * 0.22, y + 0.57, widS - 0.06, 0.05, 0.18, PAL.linen); // folded sheet edge
    for (const ps of [-0.34, 0.34]) lbox(s + ps, v + headDirV * (lenV / 2 - 0.32), y + 0.56, 0.52, 0.12, 0.36, PAL.cream, (ps < 0 ? 0.08 : -0.06));
    colBox(s, v, y, widS, lenV, 0.65, 0, true);
  };

  // Wooden wardrobe / armoire with recessed door panels & brass knobs (v is wall face, faceSignV points INTO room)
  const wardrobe = (s, v, y, w, h, d, faceSignV) => {
    const off = faceSignV * (d / 2);
    lbox(s, v + off, y, w, h, d, PAL.walnut);
    lbox(s, v + off, y + h - 0.08, w + 0.08, 0.10, d + 0.06, PAL.oakDark); // cornice
    lbox(s, v + off, y, w + 0.04, 0.10, d + 0.04, PAL.oakDark); // plinth
    for (const side of [-1, 1]) {
      lbox(s + side * (w * 0.24), v + off + faceSignV * (d / 2 + 0.015), y + 0.22, w * 0.38, h - 0.48, 0.025, PAL.oak);
      lbox(s + side * 0.08, v + off + faceSignV * (d / 2 + 0.04), y + 1.02, 0.03, 0.12, 0.04, PAL.brass);
    }
    colBox(s, v + off, y, w, d, h, 0, false);
  };

  // Wooden supply crate & optional stacked medkit/ammo cans
  const crate = (s, v, y, size = 0.72, rot = 0, topMed = false) => {
    lbox(s, v, y, size, size * 0.85, size, PAL.pine, rot);
    lbox(s, v, y + size * 0.82, size + 0.04, 0.06, size + 0.04, PAL.oakDark, rot);
    lbox(s, v, y + 0.02, size + 0.03, 0.06, size + 0.03, PAL.iron, rot);
    if (topMed) {
      lbox(s, v, y + size * 0.88, 0.38, 0.16, 0.28, PAL.medWhite, rot + 0.2);
      lbox(s, v, y + size * 0.88 + 0.162, 0.16, 0.025, 0.045, PAL.medRed, rot + 0.2);
      lbox(s, v, y + size * 0.88 + 0.162, 0.045, 0.025, 0.16, PAL.medRed, rot + 0.2);
    }
    colBox(s, v, y, size, size, size * 0.9, rot, true);
  };

  // Low tactical sandbag cluster (defensive position inside Last Stand / ground floor)
  const sandbags = (s, v, y, len = 1.8, rot = 0) => {
    const c = Math.cos(rot), sn = Math.sin(rot);
    for (let row = 0; row < 2; row++) {
      const nBags = row === 0 ? 3 : 2;
      for (let i = 0; i < nBags; i++) {
        const ds = (i - (nBags - 1) / 2) * 0.56;
        lbox(s + ds * c, v + ds * sn, y + row * 0.20, 0.52, 0.21, 0.36, PAL.burlap, rot + (i % 2 ? 0.04 : -0.04));
      }
    }
    colBox(s, v, y, len, 0.42, 0.45, rot, true);
  };

  // Small tabletop props (mug, open book/ledger, lantern)
  const deskClutter = (s, v, y, lantern = false) => {
    lbox(s - 0.22, v + 0.06, y, 0.26, 0.04, 0.20, PAL.paper, 0.15);
    lbox(s - 0.20, v + 0.09, y, 0.24, 0.025, 0.18, PAL.bookColors[0], 0.05);
    lbox(s + 0.26, v - 0.08, y, 0.08, 0.10, 0.08, PAL.cream);
    if (lantern) {
      lbox(s + 0.06, v + 0.12, y, 0.14, 0.04, 0.14, PAL.iron);
      const [x, z] = P(s + 0.06, v + 0.12);
      box6(LP, x, y + 0.04, z, eS[0], eS[1], 0.10, 0.16, 0.10, PAL.lampAmber);
      lbox(s + 0.06, v + 0.12, y + 0.20, 0.16, 0.03, 0.16, PAL.iron);
    }
  };

  // Subtle decorative glow lamp attached to kb.lamps
  const addSoftLight = (s, v, y, color = 0xffc882, intensity = 10, dist = 8) => {
    const [x, z] = P(s, v);
    const src = { x, y, z, color, intensity, dist, off: true, kb: kb.id };
    return src;
  };

  return { lbox, rail, wallV, wallS, rug, colBox, sconce, painting, radiator, beamV, doorwayFrame, bookcase, sofa, table, chair, floorLamp, bed, wardrobe, crate, sandbags, deskClutter, addSoftLight };
}

// Decorate the pilot building (called from keyBuildings.js buildOne for kb.id === 0)
export function decoratePilotBuilding({ kb, lay, C, ST, RM, ys, nUp, M, LP, collision, lightSources, door, windows = [], rayPoly }) {
  const { vs, half, sEnd, sFar, pL, parts, n, rays, P, sdx, sdz, fx, fz } = lay;
  const B = makeBuilder(lay, M, LP, collision, kb, rayPoly);
  const vA0 = vs - half, vB1 = vs + half;
  const [ox, oz] = P(0, 0);
  const toLocal = (x, z) => ({ s: (x - ox) * sdx + (z - oz) * sdz, v: (x - ox) * fx + (z - oz) * fz });

  // Ground-floor openings (street door + boarded windows) in local (s, v) coordinates
  const openings = [];
  if (door) openings.push({ ...toLocal(door.x, door.z), r: 2.2 });
  for (const w of windows) openings.push({ ...toLocal(w.x, w.z), r: 1.5 });
  const clearOfOpenings = (s, v, extra = 0) => openings.every((o) => Math.hypot(s - o.s, v - o.v) > o.r + extra);

  // ------------------------------------------------------------------ 1. Stairwell craftsmanship (all flights!)
  for (let k = 1; k <= nUp; k++) {
    const ya = k === 1 ? 0 : ys[k - 2], yb = ys[k - 1], ym = (ya + yb) / 2;

    // Smooth sloped brass handrails, iron balusters & dark oak stringers on both sides of Flight A and Flight B
    const addRail = (s0, y0, s1, y1, v) => {
      const steps = 4;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const ps = s0 + (s1 - s0) * t, py = y0 + (y1 - y0) * t;
        B.lbox(ps, v, py, 0.045, 0.90, 0.045, PAL.iron);
      }
      B.rail(s0, y0 + 0.92, s1, y1 + 0.92, v, 0.055, 0.065, PAL.brass);
      B.rail(s0, y0 + 0.48, s1, y1 + 0.48, v, 0.03, 0.03, PAL.iron);
      B.rail(s0, y0 + 0.03, s1, y1 + 0.03, v, 0.16, 0.05, PAL.oakDark);
    };

    addRail(0.1, ya, ST.run, ym, vs - ST.divider / 2 - 0.09);
    addRail(0.1, ya, ST.run, ym, vA0 + 0.12);
    addRail(ST.run, ym, 0.1, yb, vs + ST.divider / 2 + 0.09);
    addRail(ST.run, ym, 0.1, yb, vB1 - 0.12);

    // Warm wall sconce at the half-landing turn so the stair is dramatic & readable
    B.sconce(sEnd - 0.08, vs, ym + 1.65, -1, true);
    const lTurn = B.addSoftLight(sEnd - 0.55, vs, ym + 1.65, 0xffc67c, 12, 8);
    lightSources.push(lTurn); kb.lamps.push(lTurn);
  }

  // Highlighted header & warm lantern sconces mounted cleanly on the shaft pillar faces flanking the paid stair door
  B.lbox(-0.08, vs - (ST.divider / 2 + ST.lane / 2), 2.38, 0.24, 0.20, ST.lane + 0.22, PAL.oakDark);
  B.lbox(-0.18, vs - (ST.divider / 2 + ST.lane / 2), 2.62, 0.12, 0.22, 0.72, PAL.medRed);
  B.sconce(-0.08, vs - half - 0.12, 2.28, -1, true);
  B.sconce(-0.08, vs + ST.divider / 2 + 0.10, 2.28, -1, true);

  // ------------------------------------------------------------------ 2. Ground Floor — Abandoned Alsatian Café / Apothecary (y = 0.08)
  {
    const gy = 0.08;
    // Exposed timber ceiling beams snapped cleanly to the actual ground-floor walls + matching vertical pilasters
    for (let s = -1.5; s >= sFar + 1.2; s -= 2.8) {
      const v0 = B.wallV(s, vs, -1, half + 2.6) + 0.06;
      const v1 = B.wallV(s, vs, 1, half + 2.6) - 0.06;
      B.beamV(s, v0, v1, 3.6);
      // Dark oak wall pilasters grounding each ceiling beam into the wainscoting
      B.lbox(s, v0 + 0.04, gy, 0.18, 3.45, 0.10, PAL.oakDark);
      B.lbox(s, v1 - 0.04, gy, 0.18, 3.45, 0.10, PAL.oakDark);
    }
    // Woven runner leading straight from the main floor toward the paid stair door
    B.rug(-4.4, vs - (ST.divider / 2 + ST.lane / 2), gy, 7.2, 1.35, PAL.rugRed, PAL.rugGold);

    // Service / Café Counter on the right side (v > vs + half), snapped to the real wall behind it
    const cS = -7.2;
    const gWallPos = B.wallV(cS, vs, 1, half + 3.0);
    const cV = Math.min(gWallPos - 1.35, vs + half + 1.3);
    if (cV > vs + half + 0.65 && clearOfOpenings(cS, cV, 0.6)) {
      B.lbox(cS, cV, gy, 3.8, 0.96, 0.72, PAL.walnut);
      B.lbox(cS, cV, gy + 0.96, 3.94, 0.07, 0.86, PAL.stoneDark); // dark stone countertop overhang
      B.lbox(cS, cV - 0.37, gy, 3.82, 0.12, 0.06, PAL.oakDark); // dark kickplate
      for (let i = -2; i <= 2; i++) B.lbox(cS + i * 0.70, cV - 0.37, gy + 0.16, 0.56, 0.70, 0.03, PAL.oak); // front panels
      // Brass cash register, vintage espresso machine & apothecary bottles on counter
      B.lbox(cS - 1.05, cV - 0.04, gy + 1.03, 0.42, 0.30, 0.34, PAL.brass);
      B.lbox(cS - 1.05, cV + 0.08, gy + 1.25, 0.36, 0.14, 0.06, PAL.stoneDark);
      B.lbox(cS + 0.05, cV + 0.04, gy + 1.03, 0.54, 0.36, 0.38, PAL.iron);
      B.lbox(cS + 0.05, cV - 0.15, gy + 1.18, 0.42, 0.12, 0.06, PAL.copper);
      B.deskClutter(cS + 0.78, cV, gy + 1.03, true);
      for (let i = 0; i < 4; i++) B.lbox(cS + 1.25 + i * 0.14, cV + 0.06, gy + 1.03, 0.08, 0.18 + (i % 2) * 0.06, 0.08, PAL.canColors[i]);
      B.colBox(cS, cV, gy, 3.94, 0.86, 1.05, 0, false);

      // Three wooden bar stools lined up along the front of the café counter
      for (const ds of [-1.2, 0.0, 1.2]) {
        B.lbox(cS + ds, cV - 0.68, gy, 0.05, 0.66, 0.05, PAL.iron);
        B.lbox(cS + ds, cV - 0.68, gy, 0.28, 0.04, 0.28, PAL.iron);
        B.lbox(cS + ds, cV - 0.68, gy + 0.66, 0.34, 0.06, 0.34, PAL.walnut);
      }

      // Rear café menu board & stocked display shelf flush against the real interior wall
      if (clearOfOpenings(cS, gWallPos - 0.25, 0.3)) {
        B.painting(cS, gWallPos - 0.06, gy + 2.58, 2.3, 0.78, false, -1, 7);
        B.bookcase(cS, gWallPos - 0.04, gy, 3.2, 2.05, 0.38, -1, 3, 'cans');
      }
    }

    // Bistro café tables & chairs on the left side (v < vs - half)
    const gWallNeg = B.wallV(-7.4, vs, -1, half + 3.0);
    const tV1 = Math.max(gWallNeg + 1.25, vs - half - 1.55);
    if (clearOfOpenings(-4.6, tV1, 0.5)) {
      B.table(-4.6, tV1, gy, 1.15, 0.90, 0.76, PAL.oak, 0.08);
      B.chair(-4.6 - 0.78, tV1, gy, -1.45);
      B.chair(-4.6 + 0.78, tV1, gy, 1.68);
      B.deskClutter(-4.6, tV1, gy + 0.76, true);
    }

    const tV2 = Math.max(gWallNeg + 1.25, vs - half - 1.65);
    if (clearOfOpenings(-8.6, tV2, 0.5)) {
      B.table(-8.6, tV2, gy, 1.15, 0.90, 0.76, PAL.oak, -0.14);
      B.chair(-8.6 - 0.74, tV2 + 0.18, gy, -1.15);
      B.chair(-8.6 + 0.78, tV2 - 0.12, gy, 1.92);
      B.deskClutter(-8.6, tV2, gy + 0.76, false);
    }

    const tV3 = Math.max(gWallNeg + 1.35, vs - half - 1.45);
    if (clearOfOpenings(-12.6, tV3, 0.5)) {
      B.table(-12.6, tV3, gy, 1.15, 0.90, 0.76, PAL.walnut, 0.11);
      B.chair(-12.6 - 0.74, tV3, gy, -1.62);
      B.chair(-12.6 + 0.76, tV3 + 0.12, gy, 1.48);
      B.deskClutter(-12.6, tV3, gy + 0.76, true);
    }

    // Cozy corner rug + tactical staging near stair mouth + extra supply crate near counter
    B.rug(-8.6, Math.max(gWallNeg + 1.35, vs - half - 1.6), gy, 8.8, 2.0, PAL.rugBlue, PAL.cream);
    if (clearOfOpenings(-1.2, vs + half + 1.1, 0.2)) B.crate(-1.2, vs + half + 1.1, gy, 0.70, 0.16, true);
    if (clearOfOpenings(-3.6, vs + half + 0.7, 0.2)) B.sandbags(-3.6, vs + half + 0.7, gy, 1.55, 0.25);
    if (clearOfOpenings(-12.2, gWallPos - 1.0, 0.4)) B.crate(-12.2, gWallPos - 1.0, gy, 0.68, -0.22, false);

    // Warm ground-floor sconces flush on actual walls (skipped if right on a window/door)
    for (const [ss, dir] of [[-4.5, 1], [-10.0, 1], [-7.4, -1], [-12.6, -1]]) {
      const vw = B.wallV(ss, vs, dir, half + 2.95) - dir * 0.04;
      if (clearOfOpenings(ss, vw, 0.2)) B.sconce(ss, vw, gy + 2.1, -dir, false);
    }
  }

  // ------------------------------------------------------------------ 3. Upper Floors — Lived-in Apartments & Command Attic
  for (let k = 1; k <= nUp; k++) {
    const y = ys[k - 1], top = k === nUp, yc = y + C.ceiling;
    const centers = [];
    for (let j = 0; j < n; j++) centers.push(((j === 0 ? 0 : parts[j - 1]) + parts[j]) / 2);

    // Exposed oak ceiling beams snapped cleanly to the actual outer walls on every floor
    for (let s = -1.2; s >= sFar + 1.0; s -= 2.6) {
      const v0 = B.wallV(s, vs, -1, half + 3.0) + 0.06;
      const v1 = B.wallV(s, vs, 1, half + 3.0) - 0.06;
      B.beamV(s, v0, v1, yc);
    }

    // Corridor woven runner carpet, wall art, sconces, radiators & ajar room doors
    const corrLen = Math.max(2.0, Math.abs(pL) - 1.4);
    B.rug(pL / 2, vs, y, corrLen, 1.18, top ? PAL.olive : PAL.rugRed, top ? PAL.cream : PAL.rugGold);
    B.doorwayFrame(pL, vs, y, RM.door, true, -1, 19 + k * 7);

    for (let j = 0; j < n; j++) {
      const sMid = centers[j];
      for (const sg of [-1, 1]) {
        const vDoor = vs + sg * half;
        B.doorwayFrame(sMid, vDoor, y, RM.door, false, sg, j * 13 + k * 5 + sg);
      }
      // Corridor sconce & framed art between rooms
      if (j < n - 1) {
        B.sconce(parts[j], vs - half + 0.08, y + 1.95, 1, false);
        B.painting(parts[j], vs + half - 0.08, y + 1.65, 1.05, 0.72, false, -1, j + k * 11);
      }
    }

    // Side rooms (for pilot kb 0: 4 spacious rooms per floor, ~6.25 m long × 3.2 m deep!)
    for (let j = 0; j < n; j++) {
      const s0 = j === 0 ? 0 : parts[j - 1], s1 = parts[j];
      const sMid = (s0 + s1) / 2;
      const roomLen = Math.abs(s1 - s0);
      if (roomLen < 3.6) continue;

      for (const sg of [-1, 1]) {
        const dHere = Math.min(rays[j].d[sg], j > 0 ? rays[j - 1].d[sg] : Infinity);
        if (dHere < 2.2) continue;
        const vWallActual = B.wallV(sMid, vs + sg * half, sg, dHere) - sg * 0.04;
        const vWall = sg > 0 ? Math.min(vWallActual, vs + sg * (half + dHere - 0.08)) : Math.max(vWallActual, vs + sg * (half + dHere - 0.08));
        const depth = Math.abs(vWall - (vs + sg * half));
        const vMid = vs + sg * (half + depth * 0.55); // safe room interior center
        const backFace = -sg; // pointing from outer wall into the room
        const backRoomS = sMid - 1.55; // away from doorway center
        const frontRoomS = sMid + 1.55;

        // Radiator & painting in every room
        B.radiator(sMid, vWall, y, 1.15, false, backFace);
        B.painting(sMid, vWall, y + 1.65, 1.25, 0.78, false, backFace, k * 31 + j * 7 + sg);

        if (!top) {
          // Floor 1 — distinct apartment rooms!
          if (j === 0 && sg === -1) {
            // SALON (Living Room)
            B.rug(sMid, vMid, y, 3.2, Math.min(2.0, depth - 0.6), PAL.rugBlue, PAL.cream);
            B.sofa(sMid, vWall + backFace * 0.52, y, 2.25, backFace, PAL.sofaRed);
            B.table(sMid, vMid - sg * 0.08, y, 1.18, 0.66, 0.44, PAL.walnut, 0.06);
            B.deskClutter(sMid, vMid - sg * 0.08, y + 0.44, true);
            B.bookcase(backRoomS - 0.35, vWall, y, 1.35, 2.05, 0.34, backFace, 1, 'books');
            B.floorLamp(frontRoomS + 0.35, vWall + backFace * 0.35, y);
          } else if (j === 0 && sg === 1) {
            // CHAMBRE (Bedroom)
            B.rug(sMid, vMid, y, 2.6, Math.min(1.9, depth - 0.6), PAL.rugRed, PAL.cream);
            B.bed(frontRoomS - 0.2, vWall + backFace * 1.06, y, sg, 1.96, 1.44);
            B.lbox(backRoomS + 0.7, vWall + backFace * 0.36, y, 0.62, 0.52, 0.52, PAL.oak);
            B.deskClutter(backRoomS + 0.7, vWall + backFace * 0.36, y + 0.52, true);
            B.wardrobe(backRoomS - 0.45, vWall, y, 1.25, 2.1, 0.52, backFace);
          } else if (j === 1 && sg === -1) {
            // BUREAU (Study / Office)
            B.rug(sMid, vMid, y, 2.4, Math.min(1.8, depth - 0.6), PAL.rugGold, PAL.rugTrim);
            B.table(sMid + 0.25, vWall + backFace * 0.56, y, 1.65, 0.78, 0.76, PAL.walnut);
            B.deskClutter(sMid + 0.25, vWall + backFace * 0.56, y + 0.76, true);
            B.chair(sMid + 0.25, vWall + backFace * 1.25, y, 0.12, PAL.oakDark);
            B.bookcase(backRoomS - 0.35, vWall, y, 1.45, 2.05, 0.36, backFace, 5, 'books');
            B.crate(frontRoomS + 0.45, vWall + backFace * 0.42, y, 0.62, 0.22);
          } else {
            // CUISINE / SALLE À MANGER (Kitchen & Dining)
            B.table(sMid + 0.35, vMid + backFace * 0.12, y, 1.45, 0.92, 0.76, PAL.pine, -0.05);
            B.chair(sMid - 0.15, vMid + backFace * 0.72, y, -0.25);
            B.chair(sMid + 0.85, vMid + backFace * 0.72, y, 0.40);
            B.chair(sMid + 0.35, vMid - backFace * 0.62, y, Math.PI + 0.20);
            B.deskClutter(sMid + 0.35, vMid + backFace * 0.12, y + 0.76, true);
            // Tall vintage fridge + pantry shelf
            B.lbox(backRoomS - 0.6, vWall + backFace * 0.38, y, 0.74, 1.88, 0.66, PAL.fridge);
            B.lbox(backRoomS - 0.6, vWall + backFace * 0.73, y + 1.05, 0.06, 0.32, 0.06, PAL.iron); // handle
            B.bookcase(frontRoomS + 0.35, vWall, y, 1.2, 1.9, 0.38, backFace, 9, 'cans');
          }
        } else {
          // Floor 2 — Survivor Hideout / Medical & Ration Rooms
          B.crate(frontRoomS + 0.25, vWall + backFace * 0.48, y, 0.74, 0.18, j === 0 && sg === 1);
          B.bookcase(backRoomS - 0.35, vWall, y, 1.4, 1.95, 0.38, backFace, 14 + j, 'cans');
          if (j === 0 && sg === -1) {
            // Medical triage cot & supply table
            B.table(sMid, vWall + backFace * 0.54, y, 1.55, 0.76, 0.78, PAL.medWhite);
            B.lbox(sMid - 0.25, vWall + backFace * 0.54, y + 0.78, 0.42, 0.18, 0.30, PAL.medWhite);
            B.lbox(sMid - 0.25, vWall + backFace * 0.54, y + 0.96, 0.16, 0.03, 0.04, PAL.medRed);
            B.lbox(sMid - 0.25, vWall + backFace * 0.54, y + 0.96, 0.04, 0.03, 0.16, PAL.medRed);
            B.deskClutter(sMid + 0.35, vWall + backFace * 0.54, y + 0.78, true);
          } else {
            // Survivor sleeping mattress + sandbag staging
            B.rug(sMid, vMid, y, 2.2, Math.min(1.5, depth - 0.6), PAL.olive, PAL.burlap);
            B.lbox(sMid, vWall + backFace * 0.68, y, 1.85, 0.16, 0.85, PAL.olive);
            B.lbox(sMid + 0.65, vWall + backFace * 0.68, y + 0.16, 0.38, 0.12, 0.58, PAL.linen, 0.12);
            B.sandbags(frontRoomS - 0.2, vMid, y, 1.25, 0.4);
          }
        }
      }
    }

    // Rear room (pL .. sFar): Reading Study on Floor 1, Fortified "Last Stand" Command Room on Floor 2!
    const rearWallS = B.wallS(pL - 0.5, vs, -1, Math.abs(sFar - pL)) + 0.06;
    const rS = (pL + sFar) / 2;
    const rearNegV = B.wallV(rS, vs, -1, half + 2.8) + 0.06;
    const rearPosV = B.wallV(rS, vs, 1, half + 2.8) - 0.06;
    if (!top) {
      // Floor 1 rear room — Quiet library / study
      B.rug(rS, vs, y, 3.2, Math.min(3.8, Math.abs(rearPosV - rearNegV) - 0.8), PAL.rugBlue, PAL.rugGold);
      B.table(rS - 0.3, vs, y, 1.65, 1.15, 0.76, PAL.walnut);
      B.chair(rS - 0.3, vs - 0.95, y, 0.12);
      B.chair(rS - 0.3, vs + 0.95, y, Math.PI - 0.08);
      B.deskClutter(rS - 0.3, vs, y + 0.76, true);
      B.bookcase(rS - 0.6, rearNegV + 0.02, y, 1.4, 2.2, 0.38, 1, 21, 'books');
      B.bookcase(rS - 0.6, rearPosV - 0.02, y, 1.4, 2.2, 0.38, -1, 25, 'books');
      B.floorLamp(rS + 1.2, rearPosV - 0.55, y);
      B.sconce(rearWallS, vs, y + 1.9, 1, true);
    } else {
      // Floor 2 rear room — Fortified "Last Stand" Command Attic!
      const cmdV = Math.max(rearNegV + 1.1, vs - 1.9);
      B.rug(rS + 0.4, cmdV, y, 2.6, 2.2, PAL.olive, PAL.burlap);
      B.table(rS + 0.2, cmdV, y, 1.80, 1.08, 0.80, PAL.oakDark);
      B.lbox(rS + 0.2, cmdV, y + 0.80, 1.20, 0.02, 0.74, PAL.mapGreen, 0.05); // tactical map
      // Red tactical map pins
      for (const [ps, pv] of [[-0.25, -0.10], [0.18, 0.12], [0.34, -0.16]]) {
        B.lbox(rS + 0.2 + ps, cmdV + pv, y + 0.82, 0.06, 0.05, 0.06, PAL.medRed);
      }
      B.lbox(rS - 0.38, cmdV - 0.20, y + 0.82, 0.28, 0.22, 0.20, PAL.iron); // field radio
      B.lbox(rS - 0.38, cmdV - 0.24, y + 1.04, 0.025, 0.46, 0.025, PAL.brass); // antenna
      B.deskClutter(rS + 0.58, cmdV + 0.08, y + 0.80, true);
      B.chair(rS + 0.2, cmdV + 0.88, y, Math.PI - 0.16, PAL.oakDark);
      B.chair(rS - 0.65, cmdV + 0.32, y, 1.25, PAL.oakDark);
      // Defensive sandbag barricade flanking the right side + stacked supply crates
      const sbV = Math.min(rearPosV - 1.05, vs + 1.65);
      B.sandbags(rS + 0.65, sbV, y, 1.85, -0.45);
      B.crate(rS - 0.85, Math.min(rearPosV - 0.65, vs + 2.15), y, 0.76, 0.12, true);
      B.crate(rS - 0.25, Math.min(rearPosV - 0.65, vs + 2.55), y, 0.58, -0.22, false);
      // Warning boards & stocked rations on rear wall
      B.painting(rearWallS, Math.max(rearNegV + 0.9, vs - 1.6), y + 1.75, 1.35, 0.86, true, 1, 41);
      B.painting(rearWallS, Math.min(rearPosV - 0.9, vs + 1.6), y + 1.75, 1.35, 0.86, true, 1, 42);
      B.bookcase(rS - 1.3, rearNegV + 0.02, y, 1.45, 2.0, 0.36, 1, 33, 'cans');
      // Extra warm command lantern glow
      const cmdL = B.addSoftLight(rS + 0.2, cmdV + 0.3, y + 1.8, 0xffb862, 14, 9);
      lightSources.push(cmdL); kb.lamps.push(cmdL);
    }
  }
}
