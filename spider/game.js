/* TISSEUR — jeu de super-héros en monde ouvert, graphismes bruts.
   Mécaniques : balancement physique, point d'ancrage, course sur les murs,
   plongeon, ailes de toile + courants d'air, lance-pierre, figures,
   combat (combos, projection, écrasement, esquive parfaite, parade,
   toile, frappe-toile, concentration), pouvoirs, camouflage, furtivité,
   crimes aléatoires, collectibles, niveaux. */
(() => {
'use strict';
const T = THREE;

/* ================= Utilitaires ================= */
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const rnd = (a = 0, b = 1) => a + Math.random() * (b - a);
const pick = a => a[(Math.random() * a.length) | 0];
let seed = 20231020;
const srnd = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + ((seed - 1) / 2147483646) * (b - a); };
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const UP = V(0, 1, 0);
const _a = V(), _b = V(), _c = V(), _d = V();
const flatLen = v => Math.hypot(v.x, v.z);
const moveToward = (a, b, d) => a < b ? Math.min(a + d, b) : Math.max(a - d, b);
const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };

/* ================= Rendu ================= */
const canvas = document.getElementById('c');
const ov = document.getElementById('ov');
const g2 = ov.getContext('2d');
const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.6));
const scene = new T.Scene();
const HORIZON = new T.Color('#c4dcf4');
scene.background = HORIZON;
scene.fog = new T.Fog(HORIZON, 160, 900);
const camera = new T.PerspectiveCamera(72, 1, 0.25, 2600);
scene.add(new T.HemisphereLight('#d4e2ff', '#7d6250', 0.78));
const sun = new T.DirectionalLight('#fff1dc', 1.1);
sun.position.set(-320, 200, -260);
scene.add(sun);
// Ciel en dégradé
{
  const geo = new T.SphereGeometry(2000, 24, 16);
  const col = [], pos = geo.attributes.position;
  const top = new T.Color('#6e9be6'), mid = new T.Color('#a8c8f2'), low = HORIZON;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) / 2000;
    const c = y > 0.08 ? mid.clone().lerp(top, Math.min(1, (y - 0.08) / 0.55)) : low.clone().lerp(mid, Math.max(0, (y + 0.05) / 0.13));
    col.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  const sky = new T.Mesh(geo, new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide, fog: false, depthWrite: false }));
  sky.renderOrder = -2;
  scene.add(sky);
  const sd = new T.Mesh(new T.CircleGeometry(70, 24), new T.MeshBasicMaterial({ color: '#fff3d6', fog: false, depthWrite: false }));
  sd.position.copy(sun.position).normalize().multiplyScalar(1800);
  sd.lookAt(0, 0, 0);
  sky.add(sd);
  scene.userData.sky = sky;
}
const matCache = {};
const mat = (c, o) => { const k = c + JSON.stringify(o || {}); return matCache[k] || (matCache[k] = new T.MeshLambertMaterial(Object.assign({ color: c }, o || {}))); };

/* ================= Ville : New York en blocs ================= */
// Même grille que Tisseur (mêmes rues, mêmes mécaniques), mais tout est aligné sur des blocs d'1 m
// et habillé de textures pixel-art 16×16 façon Minecraft : briques, pierre, vitres, asphalte…
const N = 14, BLOCK = 64, STREET = 18, LOT = BLOCK - STREET, HALF = N * BLOCK / 2, EDGE = HALF + 8;
const boxes = [];            // collisions : {x0,x1,z0,z1,y0,y1,kind}
const cells = [];            // boîtes par lot
const pcells = [];           // points d'ancrage par lot
for (let k = 0; k < N * N; k++) { cells.push([]); pcells.push([]); }
const perches = [];
const roofs = [];            // immeubles (pour collectibles / réapparition)
// Central Park : un grand rectangle au nord de Midtown ; quartiers bas (brownstones) à l'ouest et dans le « Village »
const isPark = (i, j) => i >= 7 && i <= 9 && j >= 1 && j <= 5;
const isLow = (i, j) => i <= 1 || (j >= 9 && j <= 10 && i >= 2 && i <= 6);
const MIDTOWN = [96, 40], DOWNTOWN = [-70, 350];
const LAND = { '8,7': 'esb', '10,6': 'chrysler', '5,12': 'wtc', '3,7': 'flat' };
const cellOf = (x, z) => { const i = Math.floor((x + HALF) / BLOCK), j = Math.floor((z + HALF) / BLOCK); return (i < 0 || j < 0 || i >= N || j >= N) ? -1 : i * N + j; };
function addBox(ci, x0, z0, x1, z1, y0, y1, kind, st) {
  const b = { x0, z0, x1, z1, y0, y1, kind, ci, st: st || 'lime' };
  boxes.push(b); cells[ci].push(b);
  return b;
}
function addPerch(ci, x, y, z, b) { const p = { p: V(x, y, z), b }; perches.push(p); pcells[ci].push(p); }
function perch4(ci, b, a0, c0, a1, c1, y) {
  const e = 0.5;
  addPerch(ci, a0 + e, y, c0 + e, b); addPerch(ci, a1 - e, y, c0 + e, b);
  addPerch(ci, a0 + e, y, c1 - e, b); addPerch(ci, a1 - e, y, c1 - e, b);
  if (a1 - a0 > 30) { addPerch(ci, (a0 + a1) / 2, y, c0 + e, b); addPerch(ci, (a0 + a1) / 2, y, c1 - e, b); }
  if (c1 - c0 > 30) { addPerch(ci, a0 + e, y, (c0 + c1) / 2, b); addPerch(ci, a1 - e, y, (c0 + c1) / 2, b); }
}
// gratte-ciel à étages en retrait : [retrait, hauteur du toit, style], puis une flèche
function stack(ci, x0, z0, x1, z1, tiers, ant) {
  let y = 0, a = x0, b = z0, c = x1, d = z1;
  for (const [ins, h, st] of tiers) {
    a = x0 + ins; b = z0 + ins; c = x1 - ins; d = z1 - ins;
    const bb = addBox(ci, a, b, c, d, y, h, 'bld', st); roofs.push(bb); perch4(ci, bb, a, b, c, d, h); y = h;
  }
  if (ant) { const ax = Math.round((a + c) / 2), az = Math.round((b + d) / 2); const ab = addBox(ci, ax - 0.5, az - 0.5, ax + 0.5, az + 0.5, y, y + ant, 'ant'); addPerch(ci, ax, ab.y1, az, ab); }
}
function pickStyle(h) {
  const r = srnd();
  if (h >= 150) return r < 0.6 ? 'glass' : r < 0.85 ? 'deco' : 'office';
  if (h >= 70) return r < 0.3 ? 'office' : r < 0.55 ? 'lime' : r < 0.8 ? 'glass' : 'deco';
  if (h >= 35) return r < 0.4 ? 'lime' : r < 0.75 ? 'brick' : 'office';
  return r < 0.55 ? 'brick' : r < 0.85 ? 'brown' : 'lime';
}
const trees = [], sidewalks = [], ponds = [];
for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
  const ci = i * N + j;
  const lx = -HALF + i * BLOCK + STREET / 2, lz = -HALF + j * BLOCK + STREET / 2;
  if (isPark(i, j)) {
    sidewalks.push({ x: lx + LOT / 2, z: lz + LOT / 2, park: true });
    if (i === 8 && (j === 2 || j === 3)) ponds.push({ x: lx + 6, z: lz + 6, w: LOT - 12, d: LOT - 12 });   // le lac
    else {
      for (let t = 0; t < 11; t++) trees.push({ x: Math.round(lx + srnd(4, LOT - 4)), z: Math.round(lz + srnd(4, LOT - 4)), s: srnd(0.8, 1.5) });
      if (srnd() < 0.7) { const rx = Math.round(lx + srnd(6, LOT - 14)), rz = Math.round(lz + srnd(6, LOT - 14)), rw = Math.round(srnd(4, 8)), rh = Math.round(srnd(3, 6));
        const rb = addBox(ci, rx, rz, rx + rw, rz + rw, 0, rh, 'bld', 'rock'); perch4(ci, rb, rx, rz, rx + rw, rz + rw, rh); }   // rochers de Central Park
    }
    continue;
  }
  sidewalks.push({ x: lx + LOT / 2, z: lz + LOT / 2 });
  const lm = LAND[i + ',' + j];
  if (lm) {
    const x0 = lx + 2, z0 = lz + 2, x1 = lx + LOT - 2, z1 = lz + LOT - 2;
    if (lm === 'esb') stack(ci, x0, z0, x1, z1, [[0, 26, 'deco'], [6, 150, 'deco'], [11, 205, 'deco'], [15, 226, 'deco']], 42);
    else if (lm === 'chrysler') stack(ci, x0, z0, x1, z1, [[2, 58, 'deco'], [8, 170, 'deco'], [12, 186, 'deco'], [15, 196, 'glass']], 30);
    else if (lm === 'wtc') stack(ci, x0, z0, x1, z1, [[1, 20, 'office'], [5, 262, 'glass']], 48);
    else stack(ci, x0, z0, x1, z1, [[0, 70, 'lime']], 0);
    continue;
  }
  const cx = lx + LOT / 2, cz = lz + LOT / 2;
  const f1 = clamp(1 - Math.hypot(cx - MIDTOWN[0], cz - MIDTOWN[1]) / (HALF * 0.85), 0, 1);
  const f2 = clamp(1 - Math.hypot(cx - DOWNTOWN[0], cz - DOWNTOWN[1]) / (HALF * 0.55), 0, 1);
  const t = Math.max(f1, f2 * 0.95);
  // Midtown et le Financial District montent à 150-260 m, les quartiers autour à 30-110 m
  const base = isLow(i, j) ? srnd(10, 24) : 26 + 220 * Math.pow(t, 1.5) * srnd(0.6, 1.15) + srnd(0, 30);
  const r = srnd();
  const h2 = LOT / 2;
  const subs = r < 0.32 ? [[0, 0, LOT, LOT]]
    : r < 0.66 ? (srnd() < 0.5 ? [[0, 0, h2 - 1, LOT], [h2 + 1, 0, LOT, LOT]] : [[0, 0, LOT, h2 - 1], [0, h2 + 1, LOT, LOT]])
    : [[0, 0, h2 - 1, h2 - 1], [h2 + 1, 0, LOT, h2 - 1], [0, h2 + 1, h2 - 1, LOT], [h2 + 1, h2 + 1, LOT, LOT]];
  for (const s of subs) {
    const m = Math.round(srnd(0.5, 2.5));
    const h = Math.round(Math.max(12, base * srnd(0.6, 1.1)));
    const x0 = lx + s[0] + m, z0 = lz + s[1] + m, x1 = lx + s[2] - m, z1 = lz + s[3] - m;
    const st = pickStyle(h);
    let top = h, tx0 = x0, tz0 = z0, tx1 = x1, tz1 = z1;
    if (h > 90 && x1 - x0 > 18 && z1 - z0 > 18 && srnd() < 0.65) {
      // gratte-ciel à gradins : socle puis tour en retrait (plus de rebords où accrocher)
      const h1 = Math.round(h * srnd(0.4, 0.68)), ins = Math.round(srnd(3, 6));
      const lo = addBox(ci, x0, z0, x1, z1, 0, h1, 'bld', st === 'glass' ? 'office' : st); roofs.push(lo); perch4(ci, lo, x0, z0, x1, z1, h1);
      tx0 = x0 + ins; tz0 = z0 + ins; tx1 = x1 - ins; tz1 = z1 - ins;
      const hi = addBox(ci, tx0, tz0, tx1, tz1, h1, h, 'bld', st); roofs.push(hi); perch4(ci, hi, tx0, tz0, tx1, tz1, h);
    } else {
      const b = addBox(ci, x0, z0, x1, z1, 0, h, 'bld', st);
      roofs.push(b); perch4(ci, b, x0, z0, x1, z1, h);
    }
    if (h < 80 && srnd() < 0.45 && tx1 - tx0 > 12 && tz1 - tz0 > 12) {
      // château d'eau en bois sur le toit, typique de New York
      const wx = Math.round(srnd(tx0 + 3, tx1 - 8)), wz = Math.round(srnd(tz0 + 3, tz1 - 8));
      const tb = addBox(ci, wx, wz, wx + 4, wz + 4, top, top + 7, 'tower');
      addPerch(ci, wx + 2, top + 7, wz + 2, tb);
    } else if (h > 105 && srnd() < 0.55) {
      const ax = Math.round((tx0 + tx1) / 2), az = Math.round((tz0 + tz1) / 2);
      const ab = addBox(ci, ax - 0.5, az - 0.5, ax + 0.5, az + 0.5, top, top + Math.round(srnd(14, 26)), 'ant');
      addPerch(ci, ax, ab.y1, az, ab);
    }
  }
}

/* ---- Textures pixel-art (16 px par bloc) ---- */
let trs = 9137;
const tr = () => { trs = (Math.imul(trs, 1664525) + 1013904223) >>> 0; return trs / 4294967296; };
const vr = (c, v) => { const k = 1 + (tr() * 2 - 1) * v; return [c[0] * k, c[1] * k, c[2] * k]; };
const MAXANI = Math.min(8, renderer.capabilities.getMaxAnisotropy());
function ctex(w, h, fn) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const x = cv.getContext('2d'), id = x.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let xx = 0; xx < w; xx++) { const c = fn(xx, y), i = (y * w + xx) * 4; id.data[i] = c[0]; id.data[i + 1] = c[1]; id.data[i + 2] = c[2]; id.data[i + 3] = 255; }
  x.putImageData(id, 0, 0);
  const t = new T.CanvasTexture(cv);
  t.magFilter = T.NearestFilter; t.minFilter = T.NearestMipmapLinearFilter; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = MAXANI;
  return t;
}
// une fenêtre (1 bloc de large) : cadre clair, vitre sombre avec reflet, parfois allumée
function winPix(px, py, lit, frame) {
  if (px === 0 || px === 15) return vr(frame, 0.03);
  if (py === 0) return vr([frame[0] * 0.8, frame[1] * 0.8, frame[2] * 0.8], 0.03);
  if (py === 15) return vr([frame[0] * 0.9, frame[1] * 0.9, frame[2] * 0.9], 0.03);
  if (px === 8 && lit < 0) return vr(frame, 0.03);
  if (lit > 0) return vr([250, 206 + lit * 30, 120 + lit * 40], 0.04);
  const g = py / 15, hl = (px + (15 - py)) % 11 === 0 || (px + (15 - py)) % 11 === 1;
  return hl ? [120, 150, 180] : vr([34 + g * 22, 50 + g * 26, 76 + g * 30], 0.05);
}
const litMap = []; for (let k = 0; k < 256; k++) litMap.push(tr() < 0.16 ? 0.2 + tr() * 0.8 : 0);
const brickPix = (px, py, by, base) => { const row = py >> 2, off = ((row + by * 4) & 1) * 4; if ((py & 3) === 3 || ((px + off) & 7) === 7) return vr([168, 160, 150], 0.04); return vr(base, 0.09); };
const stonePix = (px, py, base) => (px === 0 || py === 0) ? vr([base[0] * 0.84, base[1] * 0.84, base[2] * 0.84], 0.02) : (px === 15 || py === 15) ? vr([base[0] * 0.92, base[1] * 0.92, base[2] * 0.92], 0.02) : vr(base, 0.035);
// façades : 256×256 px = 16×16 blocs (étages de 4 blocs)
function facade(kind) {
  return ctex(256, 256, (x, y) => {
    const bx = x >> 4, by = y >> 4, px = x & 15, py = y & 15, mx = bx & 3, my = by & 3, lit = litMap[bx * 16 + by];
    switch (kind) {
      case 'brick': return (my === 1 || my === 2) && (mx === 1 || mx === 3) ? winPix(px, py, lit, [226, 220, 205]) : brickPix(px, py, by, [150, 66, 48]);
      case 'brown': return (my === 1 || my === 2) && (mx === 1 || mx === 2) ? winPix(px, py, lit, [70, 46, 34]) : stonePix(px, py, [112, 74, 56]);
      case 'lime': return (my === 1 || my === 2) && (mx === 1 || mx === 2) ? winPix(px, py, lit, [232, 224, 200]) : my === 3 && py < 3 ? vr([236, 228, 206], 0.02) : stonePix(px, py, [214, 202, 172]);
      case 'office': return (my === 1 || my === 2) ? winPix(px, py, lit, [150, 154, 160]) : stonePix(px, py, [168, 170, 172]);
      case 'glass': if (my === 3) return stonePix(px, py, [70, 86, 104]);
        if (px === 0 || py === 0) return vr([150, 160, 170], 0.03);
        return lit > 0.6 ? vr([240, 214, 150], 0.04) : vr([60 + py * 3, 104 + py * 3, 150 + py * 3], 0.04);
      case 'deco': if (mx === 0) return px === 7 || px === 8 ? vr([200, 196, 184], 0.02) : stonePix(px, py, [226, 220, 204]);
        if (my === 0) return ((px + py) % 8 < 2 || (px - py + 16) % 8 < 2) ? vr([150, 140, 120], 0.03) : stonePix(px, py, [212, 204, 186]);
        return winPix(px, py, lit, [196, 190, 176]);
      case 'shop': {   // rez-de-chaussée : vitrines, portes et enseignes (4 blocs de haut)
        if (by === 0) { const sc = [[176, 40, 40], [36, 90, 60], [40, 60, 140], [190, 140, 40]][(bx >> 2) & 3]; return py === 15 ? [40, 40, 40] : (px + py) % 5 === 0 && py > 3 && py < 12 ? [245, 240, 220] : vr(sc, 0.04); }
        if ((bx & 3) === 0) return by === 3 && py > 11 ? vr([70, 70, 74], 0.04) : px < 2 || px > 13 ? vr([60, 60, 64], 0.04) : vr([96, 66, 44], 0.05);
        if (py === 15 && by === 3) return vr([80, 80, 84], 0.04);
        return px === 0 ? vr([60, 60, 64], 0.04) : ((px + py) % 13 === 0 ? [160, 190, 210] : vr([44, 62, 80], 0.05));
      }
      default: return stonePix(px, py, [128, 128, 130]);
    }
  });
}
const FAC = {}; for (const k of ['brick', 'brown', 'lime', 'office', 'glass', 'deco']) FAC[k] = facade(k);
const TX = {
  shop: ctex(256, 64, (x, y) => { const bx = x >> 4, by = y >> 4, px = x & 15, py = y & 15;
    if (by === 0) { const sc = [[176, 40, 40], [36, 90, 60], [40, 60, 140], [190, 140, 40]][(bx >> 2) & 3]; return py === 15 ? [40, 40, 40] : vr(sc, 0.05); }
    if ((bx & 3) === 0) return px < 2 || px > 13 ? vr([60, 60, 64], 0.04) : vr([96, 66, 44], 0.05);
    if (py === 15 && by === 3) return vr([80, 80, 84], 0.04);
    return px === 0 ? vr([60, 60, 64], 0.04) : ((px + py) % 13 === 0 ? [160, 190, 210] : vr([44, 62, 80], 0.05)); }),
  roof: ctex(16, 16, () => { const v = tr(); return v < 0.2 ? vr([70, 70, 72], 0.1) : v < 0.4 ? vr([110, 108, 104], 0.08) : vr([88, 88, 90], 0.08); }),
  cornice: ctex(16, 16, (x, y) => y === 15 ? [120, 116, 108] : y < 3 ? vr([210, 204, 190], 0.02) : stonePix(x, y, [188, 182, 168])),
  asphalt: ctex(16, 16, () => { const v = tr(); return v < 0.12 ? vr([86, 86, 90], 0.1) : vr([58, 58, 62], 0.07); }),
  walk: ctex(16, 16, (x, y) => (x === 0 || y === 0) ? vr([138, 136, 130], 0.03) : vr([176, 172, 164], 0.04)),
  grass: ctex(16, 16, () => tr() < 0.12 ? vr([78, 134, 44], 0.08) : vr([98, 160, 56], 0.12)),
  dirt: ctex(16, 16, (x, y) => y < 3 + ((x * 7) % 3) ? vr([98, 160, 56], 0.1) : tr() < 0.12 ? vr([104, 74, 50], 0.1) : vr([136, 98, 68], 0.1)),
  rock: ctex(16, 16, () => tr() < 0.16 ? vr([104, 104, 106], 0.05) : vr([128, 128, 130], 0.07)),
  logS: ctex(16, 16, x => { const k = ((x * 7 + 3) % 5 < 2) ? 0.82 : 1; return vr([112 * k, 86 * k, 52 * k], 0.08); }),
  logT: ctex(16, 16, (x, y) => { const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)); return d > 6.5 ? vr([100, 78, 46], 0.08) : (Math.floor(d) % 2) ? vr([182, 148, 96], 0.04) : vr([158, 126, 80], 0.04); }),
  leaves: ctex(16, 16, () => tr() < 0.25 ? vr([40, 92, 34], 0.12) : vr([64, 140, 44], 0.16)),
  plank: ctex(16, 16, (x, y) => (y & 3) === 3 || (x + ((y >> 2) * 5)) % 16 === 0 ? vr([96, 70, 44], 0.05) : vr([150, 112, 70], 0.06)),
  water: ctex(16, 16, (x, y) => { const w = Math.sin((x + y * 2) * Math.PI / 8) * 0.5 + 0.5; return vr([46 + w * 16, 98 + w * 22, 196 + w * 24], 0.04); }),
};
// matériau « bloc » : coordonnées de texture prises dans le monde (1 bloc = 1 m), éclairage par face façon Minecraft
const fogSky = { c: HORIZON, n: scene.fog.near, f: scene.fog.far };
function blockMat(side, top, sx, sy, st, tint) {
  return new T.ShaderMaterial({
    uniforms: { uSide: { value: side }, uTop: { value: top }, uS: { value: new T.Vector2(sx, sy) }, uT: { value: st }, uTint: { value: tint || 0 },
      uFogC: { value: fogSky.c }, uFogN: { value: fogSky.n }, uFogF: { value: fogSky.f } },
    vertexShader: `varying vec3 vW;varying vec3 vN;varying vec3 vC;
void main(){vec4 p=vec4(position,1.0);vec3 n=normal;
#ifdef USE_INSTANCING
p=instanceMatrix*p;n=mat3(instanceMatrix)*n;
#endif
vec4 w=modelMatrix*p;vW=w.xyz;vN=mat3(modelMatrix)*n;vC=vec3(1.0);
#ifdef USE_INSTANCING_COLOR
vC=instanceColor;
#endif
gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader: `uniform sampler2D uSide,uTop;uniform vec2 uS;uniform float uT,uTint,uFogN,uFogF;uniform vec3 uFogC;
varying vec3 vW;varying vec3 vN;varying vec3 vC;
void main(){vec3 n=normalize(vN),a=abs(n);vec3 c;float sh;
if(a.y>0.5){c=texture2D(uTop,vW.xz/uT).rgb;sh=n.y>0.0?1.0:0.5;}
else{vec2 uv=a.x>a.z?vec2(vW.z*sign(n.x),vW.y):vec2(-vW.x*sign(n.z),vW.y);c=texture2D(uSide,uv/uS).rgb;sh=a.x>a.z?(n.x>0.0?0.86:0.66):(n.z>0.0?0.78:0.92);}
c*=mix(vec3(1.0),vC,uTint)*sh;
float d=length(vW-cameraPosition);c=mix(c,uFogC,smoothstep(uFogN,uFogF,d));
gl_FragColor=vec4(c,1.0);}`,
  });
}
// Maillages de la ville
{
  const unit = new T.BoxGeometry(1, 1, 1); unit.translate(0, 0.5, 0);
  const m4 = new T.Matrix4(), q = new T.Quaternion(), col = new T.Color();
  const blds = boxes.filter(b => b.kind === 'bld');
  const CAPC = { brick: '#cfc8bb', brown: '#8a6a58', lime: '#efe8d8', office: '#b8bcc0', glass: '#9aa6b0', deco: '#f2ecdc', rock: '#888' };
  // un maillage par style de façade
  for (const st of ['brick', 'brown', 'lime', 'office', 'glass', 'deco', 'rock']) {
    const list = blds.filter(b => b.st === st); if (!list.length) continue;
    const im = st === 'rock' ? new T.InstancedMesh(unit, blockMat(TX.rock, TX.grass, 1, 1, 1, 0), list.length) : new T.InstancedMesh(unit, blockMat(FAC[st], TX.roof, 16, 16, 1, 0.5), list.length);
    list.forEach((b, k) => { m4.compose(V((b.x0 + b.x1) / 2, b.y0, (b.z0 + b.z1) / 2), q, V(b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0)); im.setMatrixAt(k, m4); const v = 1 - srnd(0, 0.14); im.setColorAt(k, col.setRGB(v, v * srnd(0.96, 1.02), v * srnd(0.94, 1.02))); });
    scene.add(im);
  }
  // corniches (1 bloc en haut) et rez-de-chaussée commerçants (4 blocs)
  const tall = blds.filter(b => b.st !== 'rock');
  const cap = new T.InstancedMesh(unit, blockMat(TX.cornice, TX.roof, 1, 1, 1, 0.8), tall.length);
  const band = new T.InstancedMesh(unit, blockMat(TX.shop, TX.roof, 16, 4, 1, 0), tall.length);
  tall.forEach((b, k) => {
    const w = b.x1 - b.x0, d = b.z1 - b.z0, h = b.y1;
    m4.compose(V((b.x0 + b.x1) / 2, h - 1, (b.z0 + b.z1) / 2), q, V(w + 1, 1, d + 1)); cap.setMatrixAt(k, m4); cap.setColorAt(k, col.set(CAPC[b.st] || '#ddd'));
    m4.compose(V((b.x0 + b.x1) / 2, b.y0, (b.z0 + b.z1) / 2), q, b.y0 > 0 || h < 10 ? V(0, 0, 0) : V(w + 0.25, 4, d + 0.25)); band.setMatrixAt(k, m4);
  });
  scene.add(cap, band);
  // châteaux d'eau en bois (pieds en métal, cuve en planches, toit pointu en blocs)
  const tw = boxes.filter(b => b.kind === 'tower');
  const tim = new T.InstancedMesh(unit, blockMat(TX.plank, TX.plank, 1, 1, 1, 0), tw.length * 3);
  const lim = new T.InstancedMesh(unit, mat('#3a3330'), tw.length * 4);
  tw.forEach((b, k) => {
    const x = b.x0, z = b.z0;
    m4.compose(V(x + 2, b.y0 + 2, z + 2), q, V(4, 4, 4)); tim.setMatrixAt(k * 3, m4);
    m4.compose(V(x + 2, b.y0 + 6, z + 2), q, V(3, 1, 3)); tim.setMatrixAt(k * 3 + 1, m4);
    m4.compose(V(x + 2, b.y0 + 7 - 0.01, z + 2), q, V(1, 0.01, 1)); tim.setMatrixAt(k * 3 + 2, m4);
    [[0.5, 0.5], [3.5, 0.5], [0.5, 3.5], [3.5, 3.5]].forEach(([ox, oz], n) => { m4.compose(V(x + ox, b.y0, z + oz), q, V(0.4, 2, 0.4)); lim.setMatrixAt(k * 4 + n, m4); });
  });
  scene.add(tim, lim);
  const an = boxes.filter(b => b.kind === 'ant');
  const aim = new T.InstancedMesh(unit, mat('#2f2f33'), an.length);
  an.forEach((b, k) => { m4.compose(V((b.x0 + b.x1) / 2, b.y0, (b.z0 + b.z1) / 2), q, V(0.6, b.y1 - b.y0, 0.6)); aim.setMatrixAt(k, m4); });
  scene.add(aim);
  // Sol : asphalte, trottoirs en dalles, pelouses de Central Park, eau
  const ground = new T.Mesh(new T.BoxGeometry(EDGE * 2, 1, EDGE * 2), blockMat(TX.asphalt, TX.asphalt, 1, 1, 1, 0));
  ground.position.y = -0.5; scene.add(ground);
  const walks = sidewalks.filter(s => !s.park), parks = sidewalks.filter(s => s.park);
  const sw = new T.InstancedMesh(unit, blockMat(TX.walk, TX.walk, 1, 1, 1, 0), walks.length);
  walks.forEach((s, k) => { m4.compose(V(s.x, 0, s.z), q, V(LOT, 0.22, LOT)); sw.setMatrixAt(k, m4); });
  const pk = new T.InstancedMesh(unit, blockMat(TX.dirt, TX.grass, 1, 1, 1, 0), parks.length);
  parks.forEach((s, k) => { m4.compose(V(s.x, 0, s.z), q, V(LOT, 0.3, LOT)); pk.setMatrixAt(k, m4); });
  scene.add(sw, pk);
  for (const p of ponds) { const pm = new T.Mesh(new T.BoxGeometry(p.w, 0.1, p.d), blockMat(TX.water, TX.water, 1, 1, 1, 0)); pm.position.set(p.x + p.w / 2, 0.27, p.z + p.d / 2); scene.add(pm); }
  const water = new T.Mesh(new T.PlaneGeometry(6000, 6000), blockMat(TX.water, TX.water, 1, 1, 1, 0));
  water.rotation.x = -Math.PI / 2; water.position.y = -1.2; scene.add(water);
  // arbres façon Minecraft : tronc en bûche, houppier en blocs de feuilles
  const trunk = new T.InstancedMesh(unit, blockMat(TX.logS, TX.logT, 1, 1, 1, 0), trees.length);
  const leaf = new T.InstancedMesh(unit, blockMat(TX.leaves, TX.leaves, 1, 1, 1, 0), trees.length * 2);
  trees.forEach((t, k) => {
    const th = Math.round(3 + t.s * 2), lw = t.s > 1.15 ? 5 : 3;
    m4.compose(V(t.x + 0.5, 0.3, t.z + 0.5), q, V(1, th, 1)); trunk.setMatrixAt(k, m4);
    m4.compose(V(t.x + 0.5, th - 1, t.z + 0.5), q, V(lw, 2, lw)); leaf.setMatrixAt(k * 2, m4);
    m4.compose(V(t.x + 0.5, th + 1, t.z + 0.5), q, V(lw - 2, 1, lw - 2)); leaf.setMatrixAt(k * 2 + 1, m4);
  });
  scene.add(trunk, leaf);
  // marquages de rue (pointillés jaunes au centre des avenues)
  const lines = [];
  for (let i = 0; i <= N; i++) lines.push(-HALF + i * BLOCK);
  const lm = new T.InstancedMesh(unit, mat('#e2c84a'), lines.length * 2 * N * 4);
  let li = 0;
  lines.forEach(c => { for (let s = 0; s < N * 4; s++) { const o = -HALF + s * 16 + 4;
    m4.compose(V(c, 0.01, o + 4), q, V(0.5, 0.02, 8)); lm.setMatrixAt(li++, m4);
    m4.compose(V(o + 4, 0.01, c), q, V(8, 0.02, 0.5)); lm.setMatrixAt(li++, m4); } });
  scene.add(lm);
}
// Courants d'air (pour les ailes)
// rues : axes x/z = -448 + 64·i ; les tubes suivent les rues pour ne pas traverser les tours
const tunnels = [
  [-320, 95, -420, -320, 82, 420],
  [-420, 112, 128, 420, 100, 128],
  [64, 88, -420, 64, 76, 300],
  [-420, 128, -256, 420, 116, -256],
  [320, 102, 420, 320, 90, -420],
  [420, 92, 320, -300, 80, 320],
].map(t => {
  const a = V(t[0], t[1], t[2]), b = V(t[3], t[4], t[5]);
  const dir = b.clone().sub(a); const len = dir.length(); dir.normalize();
  const geo = new T.CylinderGeometry(5.5, 5.5, len, 18, 1, true);
  const m = new T.Mesh(geo, new T.MeshBasicMaterial({ color: '#7fe3ff', transparent: true, opacity: 0.2, side: T.DoubleSide, depthWrite: false }));
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(UP, dir);
  scene.add(m);
  // anneaux qui défilent
  const rings = [];
  for (let k = 0; k < Math.floor(len / 40); k++) {
    const r = new T.Mesh(new T.TorusGeometry(5.5, 0.18, 4, 20), new T.MeshBasicMaterial({ color: '#c8f5ff', transparent: true, opacity: 0.55 }));
    r.quaternion.setFromUnitVectors(V(0, 0, 1), dir);
    scene.add(r); rings.push(r);
  }
  return { a, b, dir, len, rings };
});

// colonnes d'air ascendant (aux carrefours) : avec les ailes, elles font monter
const updrafts = [[-192, -64], [192, 192], [0, -320], [-384, 320], [320, 0], [-64, 64]].map(([x, z]) => {
  const u = { x, z, r: 7, top: 170, rings: [] };
  const col = new T.Mesh(new T.CylinderGeometry(7, 7, 170, 16, 1, true), new T.MeshBasicMaterial({ color: '#bff3ff', transparent: true, opacity: 0.1, side: T.DoubleSide, depthWrite: false }));
  col.position.set(x, 85, z); scene.add(col);
  for (let k = 0; k < 5; k++) { const r = new T.Mesh(new T.TorusGeometry(7, 0.2, 4, 20), new T.MeshBasicMaterial({ color: '#dff9ff', transparent: true, opacity: 0.5 })); r.rotation.x = Math.PI / 2; scene.add(r); u.rings.push(r); }
  return u;
});
/* ================= Circulation ================= */
const cars = [];
{
  const geo = new T.BoxGeometry(2.1, 1.5, 4.4); geo.translate(0, 0.75, 0);
  const cc = ['#d8c23a', '#c94a3a', '#3a5fc9', '#e8e8e8', '#2b2b2b', '#4f9a5a', '#d8c23a'];
  const count = 110;
  const im = new T.InstancedMesh(geo, new T.MeshLambertMaterial(), count);
  for (let k = 0; k < count; k++) {
    const ax = Math.random() < 0.5 ? 'x' : 'z';
    const line = -HALF + ((Math.random() * (N + 1)) | 0) * BLOCK;
    const dir = Math.random() < 0.5 ? 1 : -1;
    cars.push({ ax, line: line + dir * 3.6, dir, s: rnd(-HALF, HALF), v: rnd(9, 17) });
    im.setColorAt(k, new T.Color(pick(cc)));
  }
  scene.add(im);
  cars.im = im;
}
const _m4 = new T.Matrix4(), _q = new T.Quaternion();
const CAR_L = 2.2, CAR_W = 1.05, CAR_H = 1.5;
function carBox(c) {
  const x = c.ax === 'x' ? c.s : c.line, z = c.ax === 'x' ? c.line : c.s;
  const hx = c.ax === 'x' ? CAR_L : CAR_W, hz = c.ax === 'x' ? CAR_W : CAR_L;
  return { x0: x - hx, x1: x + hx, z0: z - hz, z1: z + hz, y0: 0, y1: CAR_H, vx: c.ax === 'x' ? c.v * c.dir : 0, vz: c.ax === 'x' ? 0 : c.v * c.dir };
}
// collisions joueur / voitures : on peut se poser sur le toit (et être emporté), on est bloqué ou poussé sur les côtés
function collideCars(p, v, prevY, res, r = PR) {
  if (p.y > CAR_H + 0.5) return;
  for (const c of cars) {
    const b = carBox(c);
    if (p.x <= b.x0 - r || p.x >= b.x1 + r || p.z <= b.z0 - r || p.z >= b.z1 + r || p.y >= b.y1) continue;
    if (prevY >= b.y1 - 0.35 || b.y1 - p.y < 0.35) { p.y = b.y1; if (v.y < 0) v.y = 0; res.landed = true; res.ground = 'car'; res.car = b; continue; }
    const pen = [p.x - (b.x0 - r), (b.x1 + r) - p.x, p.z - (b.z0 - r), (b.z1 + r) - p.z];
    let k = 0; for (let n = 1; n < 4; n++) if (pen[n] < pen[k]) k = n;
    const nx = k === 0 ? -1 : k === 1 ? 1 : 0, nz = k === 2 ? -1 : k === 3 ? 1 : 0;
    if (k === 0) p.x = b.x0 - r; else if (k === 1) p.x = b.x1 + r; else if (k === 2) p.z = b.z0 - r; else p.z = b.z1 + r;
    const vin = v.x * nx + v.z * nz, cin = b.vx * nx + b.vz * nz;   // vitesse vers la voiture / de la voiture vers nous
    if (vin < cin) { v.x += (cin - vin) * nx; v.z += (cin - vin) * nz; }
    res.carHit = { nx, nz, b, push: cin };
  }
}
function updateCars(dt) {
  cars.forEach((c, k) => {
    c.s += c.v * c.dir * dt;
    if (c.s > HALF) c.s -= HALF * 2; if (c.s < -HALF) c.s += HALF * 2;
    const x = c.ax === 'x' ? c.s : c.line, z = c.ax === 'x' ? c.line : c.s;
    _q.setFromAxisAngle(UP, c.ax === 'x' ? (c.dir > 0 ? Math.PI / 2 : -Math.PI / 2) : (c.dir > 0 ? 0 : Math.PI));
    _m4.compose(_a.set(x, 0, z), _q, _b.set(1, 1, 1));
    cars.im.setMatrixAt(k, _m4);
  });
  cars.im.instanceMatrix.needsUpdate = true;
}

/* ================= Physique : collisions & rayons ================= */
function forCells(x0, z0, x1, z1, fn) {
  const i0 = clamp(Math.floor((x0 + HALF) / BLOCK), 0, N - 1), i1 = clamp(Math.floor((x1 + HALF) / BLOCK), 0, N - 1);
  const j0 = clamp(Math.floor((z0 + HALF) / BLOCK), 0, N - 1), j1 = clamp(Math.floor((z1 + HALF) / BLOCK), 0, N - 1);
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) fn(i * N + j);
}
function bldAt(x, y, z, skip) {        // bâtiment qui contient ce point (ou null)
  let r = null;
  forCells(x, z, x, z, ci => { for (const b of cells[ci]) if (b !== skip && b.kind === 'bld' && x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && y >= b.y0 && y < b.y1) r = b; });
  return r;
}
function rayBox(o, d, b) {
  let tmin = 0, tmax = 1e9;
  const mins = [b.x0, b.y0, b.z0], maxs = [b.x1, b.y1, b.z1], os = [o.x, o.y, o.z], ds = [d.x, d.y, d.z];
  for (let k = 0; k < 3; k++) {
    if (Math.abs(ds[k]) < 1e-9) { if (os[k] < mins[k] || os[k] > maxs[k]) return -1; continue; }
    let t1 = (mins[k] - os[k]) / ds[k], t2 = (maxs[k] - os[k]) / ds[k];
    if (t1 > t2) { const s = t1; t1 = t2; t2 = s; }
    if (t1 > tmin) tmin = t1; if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return -1;
  }
  return tmin;
}
function raycast(o, d, maxT, ground = true) {
  let best = maxT, hit = null;
  const ex = o.x + d.x * maxT, ez = o.z + d.z * maxT;
  forCells(Math.min(o.x, ex) - 1, Math.min(o.z, ez) - 1, Math.max(o.x, ex) + 1, Math.max(o.z, ez) + 1, ci => {
    for (const b of cells[ci]) { const t = rayBox(o, d, b); if (t >= 0 && t < best) { best = t; hit = b; } }
  });
  if (ground && d.y < 0) { const tg = -o.y / d.y; if (tg < best) { best = tg; hit = 'ground'; } }
  return hit ? { t: best, b: hit } : null;
}
function losClear(a, b, pad = 1) {
  _d.subVectors(b, a); const L = _d.length(); _d.divideScalar(L);
  const h = raycast(a, _d, L, true);
  return !h || h.t > L - pad;
}
function heightAt(x, z, maxY = 1e9) {
  let h = Math.abs(x) < EDGE && Math.abs(z) < EDGE ? 0 : -1.2;
  const ci = cellOf(x, z);
  if (ci >= 0) for (const b of cells[ci]) if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && b.y1 <= maxY + 0.6 && b.y1 > h) h = b.y1;
  return h;
}
const PR = 0.45, PH = 1.8;
function collideBody(p, v, prevY, r = PR, hgt = PH) {
  const res = { landed: false, wall: null, wallB: null, ceil: false };
  forCells(p.x - r - 1, p.z - r - 1, p.x + r + 1, p.z + r + 1, ci => {
    for (const b of cells[ci]) {
      if (p.x <= b.x0 - r || p.x >= b.x1 + r || p.z <= b.z0 - r || p.z >= b.z1 + r) continue;
      if (p.y >= b.y1 || p.y + hgt <= b.y0) continue;
      if (prevY >= b.y1 - 0.35 || b.y1 - p.y < 0.35) { p.y = b.y1; if (v.y < 0) v.y = 0; res.landed = true; res.ground = b; continue; }
      const pen = [p.x - (b.x0 - r), (b.x1 + r) - p.x, p.z - (b.z0 - r), (b.z1 + r) - p.z];
      let k = 0; for (let n = 1; n < 4; n++) if (pen[n] < pen[k]) k = n;
      if (prevY + hgt <= b.y0 + 0.3 && v.y > 0) { p.y = b.y0 - hgt; v.y = 0; res.ceil = true; continue; }
      if (k === 0) { p.x = b.x0 - r; if (v.x > 0) v.x = 0; res.wall = V(-1, 0, 0); }
      else if (k === 1) { p.x = b.x1 + r; if (v.x < 0) v.x = 0; res.wall = V(1, 0, 0); }
      else if (k === 2) { p.z = b.z0 - r; if (v.z > 0) v.z = 0; res.wall = V(0, 0, -1); }
      else { p.z = b.z1 + r; if (v.z < 0) v.z = 0; res.wall = V(0, 0, 1); }
      res.wallB = b;
    }
  });
  const inIsland = Math.abs(p.x) < EDGE && Math.abs(p.z) < EDGE;
  if (inIsland && p.y < 0) { p.y = 0; if (v.y < 0) v.y = 0; res.landed = true; res.ground = 'ground'; }
  if (!inIsland && p.y < -1.0) res.water = true;
  return res;
}

/* ================= Personnages (cubes) ================= */
function humanoid(c, s = 1) {
  // racine (lacet) > fig (pivot aux hanches : orientation du corps entier) > buste + jambes
  const root = new T.Group();
  const fig = new T.Group(); fig.position.y = 1.0 * s; root.add(fig);
  const body = new T.Group(); fig.add(body);
  const box = (w, h, d, color, part) => { const m = new T.Mesh(new T.BoxGeometry(w * s, h * s, d * s), mat(color)); m.userData.part = part; return m; };
  // proportions Minecraft : tête cubique, buste plat, bras et jambes à section carrée
  const torso = box(0.5, 0.74, 0.26, c.torso, 'torso'); torso.position.y = 0.37 * s; body.add(torso);
  const neck = new T.Group(); neck.position.y = 0.74 * s; body.add(neck);
  const head = box(0.48, 0.48, 0.48, c.head, 'head'); head.position.y = 0.24 * s; neck.add(head);
  if (c.eye) {
    // grands yeux blancs cerclés de noir, comme sur un skin
    const r1 = box(0.17, 0.12, 0.02, '#111', 'rim'), r2 = box(0.17, 0.12, 0.02, '#111', 'rim');
    r1.position.set(-0.115 * s, 0.27 * s, 0.245 * s); r2.position.set(0.115 * s, 0.27 * s, 0.245 * s); neck.add(r1, r2);
    const e1 = box(0.13, 0.08, 0.02, c.eye, 'eye'), e2 = box(0.13, 0.08, 0.02, c.eye, 'eye');
    e1.position.set(-0.115 * s, 0.27 * s, 0.255 * s); e2.position.set(0.115 * s, 0.27 * s, 0.255 * s); neck.add(e1, e2);
  }
  if (c.chest) { const ch = box(0.22, 0.2, 0.02, c.chest, 'chest'); ch.position.set(0, 0.52 * s, 0.135 * s); body.add(ch); }
  if (c.belt) { const bl = box(0.52, 0.07, 0.28, c.belt, 'belt'); bl.position.y = 0.035 * s; body.add(bl); }
  const limb = (x, y, w, l1, l2, color, part) => {
    const g = new T.Group(); g.position.set(x * s, y * s, 0);
    const up = box(w, l1, w, color, part); up.position.y = -l1 / 2 * s; g.add(up);
    const j = new T.Group(); j.position.y = -l1 * s; g.add(j);
    const lo = box(w, l2, w, c[part + '2'] || color, part + '2'); lo.position.y = -l2 / 2 * s; j.add(lo);
    const end = new T.Object3D(); end.position.y = -l2 * s; j.add(end);
    return [g, j, end];
  };
  const [armL, foreL, handL] = limb(-0.37, 0.72, 0.24, 0.36, 0.36, c.arm, 'arm');
  const [armR, foreR, handR] = limb(0.37, 0.72, 0.24, 0.36, 0.36, c.arm, 'arm');
  const [legL, shinL, footL] = limb(-0.125, 0.02, 0.25, 0.5, 0.5, c.leg, 'leg');
  const [legR, shinR, footR] = limb(0.125, 0.02, 0.25, 0.5, 0.5, c.leg, 'leg');
  body.add(armL, armR); fig.add(legL, legR);
  return { root, fig, body, neck, head, armL, armR, foreL, foreR, handL, handR, legL, legR, shinL, shinR, footL, footR, s };
}
function poseReset(h) {
  for (const k of ['armL', 'armR', 'legL', 'legR', 'foreL', 'foreR', 'shinL', 'shinR', 'neck', 'fig']) h[k].rotation.set(0, 0, 0);
  h.body.rotation.set(0, 0, 0);
}

/* ================= Joueur ================= */
const HEROES = [
  { name: 'Tisseur', colors: { torso: '#c0262b', head: '#c0262b', arm: '#1f3f9a', arm2: '#c0262b', leg: '#1f3f9a', leg2: '#c0262b', eye: '#ffffff', chest: '#111', belt: '#8e1a1f', rim: '#111' }, accent: '#e8443a', web: '#ffffff' },
  { name: 'Étincelle', colors: { torso: '#18181c', head: '#18181c', arm: '#18181c', leg: '#c9a619', leg2: '#18181c', eye: '#fff36a', chest: '#f2d230', rim: '#18181c' }, accent: '#ffd23f', web: '#fff9c4' },
];
const P = {
  pos: V(40, 0, 40), vel: V(), prev: V(), state: 'air', hero: 0, yaw: 0,
  hp: 100, maxHp: 100, focus: 0.6, level: 1, xp: 0, tokens: 0,
  anchor: null, pivot: null, swingD: null, chain: 0, zipCD: 0, wallUp: 0, wallSide: 0, ropeLen: 0, ropeTarget: 0, swingSide: 1, swingCD: 0, swingT: 0,
  wallN: null, wallB: null, wallCD: 0, zip: null, perchT: 0, launchQ: false,
  wings: false, diving: false, slingT: -1, jumpHold: -1, coyote: 0,
  swingVar: 0, webHand: 'R', relT: 0, relDur: 1, relType: '', relDir: 1, landT: 0, landDur: 1, landHard: false, perchIdle: 0, trickKind: 0, trickChain: false, dodgeSide: 1,
  rollT: 0, rollDur: 0.5, wTurn: 0, swingTurn: 0, wBank: 0, onCar: null,
  wYaw: 0, wPitch: 0, wSpeed: 20, corner: null, wallBoostCD: 0, lastPh: 0,
  iframe: 0, dodgeT: 0, dodgeCD: 0, dodgeDir: V(), atkCD: 0, atkHold: -1, lunge: null, slam: false,
  combo: 0, comboT: 0, trickT: 0, airTime: 0, hurtT: 0, webAmmo: 5, webRegen: 0, webHold: -1,
  cds: [0, 0, 0, 0], surge: 0, surgeT: 0, bio: 1, camo: 1, camoT: 0, parryCD: 0,
  ground: null, dead: 0, style: 0, crimesDone: 0, lastHit: 0,
};
const hero = humanoid(HEROES[0].colors);
scene.add(hero.root);
// membranes des ailes
// membranes des ailes : épaule -> main -> hanche -> genou (mises à jour chaque image)
const wingGeo = new T.BufferGeometry();
wingGeo.setAttribute('position', new T.Float32BufferAttribute(new Array(36).fill(0), 3));
const wings = new T.Mesh(wingGeo, new T.MeshBasicMaterial({ color: '#d9d9d9', side: T.DoubleSide, transparent: true, opacity: 0.8 }));
wings.frustumCulled = false; scene.add(wings); wings.visible = false;
function setHeroLook() {
  const c = HEROES[P.hero].colors;
  hero.root.traverse(o => { if (o.isMesh && o.userData.part) o.material = mat(c[o.userData.part] || c.torso, P.camoT > 0 ? { transparent: true, opacity: 0.22 } : undefined); });
}
// ombre portée
const blob = new T.Mesh(new T.CircleGeometry(0.7, 16), new T.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.35, depthWrite: false }));
blob.rotation.x = -Math.PI / 2; scene.add(blob);
// ligne de toile
const webGeo = new T.BufferGeometry(); webGeo.setAttribute('position', new T.Float32BufferAttribute([0, 0, 0, 0, 0, 0], 3));
const webLine = new T.Line(webGeo, new T.LineBasicMaterial({ color: '#ffffff' }));
webLine.frustumCulled = false; scene.add(webLine); webLine.visible = false;
const webGeo2 = webGeo.clone();
const webLine2 = new T.Line(webGeo2, new T.LineBasicMaterial({ color: '#ffffff' }));
webLine2.frustumCulled = false; scene.add(webLine2); webLine2.visible = false;
function setLine(line, a, b) {
  const p = line.geometry.attributes.position; p.setXYZ(0, a.x, a.y, a.z); p.setXYZ(1, b.x, b.y, b.z); p.needsUpdate = true; line.visible = true;
  // fil épais (cylindre) pour que la toile se voie bien
  const m = line.userData.rope || (line.userData.rope = (() => { const g = new T.CylinderGeometry(0.07, 0.07, 1, 5, 1, true); g.translate(0, 0.5, 0); g.rotateX(Math.PI / 2); const r = new T.Mesh(g, new T.MeshBasicMaterial({ color: '#f4f4f4' })); r.frustumCulled = false; scene.add(r); return r; })());
  m.position.copy(a); m.scale.set(1, 1, Math.max(0.01, a.distanceTo(b))); m.lookAt(b); m.visible = true;
}
function hideLine(line) { line.visible = false; if (line.userData.rope) line.userData.rope.visible = false; }

/* ================= Effets ================= */
const fx = [];
function fxLine(pts, color, life = 0.18, width) {
  const g = new T.BufferGeometry().setFromPoints(pts);
  const l = new T.Line(g, new T.LineBasicMaterial({ color, transparent: true }));
  l.frustumCulled = false; scene.add(l); fx.push({ o: l, life, max: life });
}
function bolt(a, b, color = '#fff36a') {
  const pts = [a.clone()]; const n = 7;
  for (let k = 1; k < n; k++) { const p = a.clone().lerp(b, k / n); p.x += rnd(-0.5, 0.5); p.y += rnd(-0.5, 0.5); p.z += rnd(-0.5, 0.5); pts.push(p); }
  pts.push(b.clone()); fxLine(pts, color, 0.2);
}
function ring(pos, radius, color, life = 0.45) {
  const m = new T.Mesh(new T.RingGeometry(0.8, 1, 32), new T.MeshBasicMaterial({ color, transparent: true, side: T.DoubleSide, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.copy(pos); m.position.y += 0.15; scene.add(m);
  fx.push({ o: m, life, max: life, grow: radius });
}
const sparkGeo = new T.BoxGeometry(0.15, 0.15, 0.15);
function sparks(pos, color, n = 8, sp = 8) {
  for (let k = 0; k < n; k++) {
    const m = new T.Mesh(sparkGeo, new T.MeshBasicMaterial({ color, transparent: true }));
    m.position.copy(pos); scene.add(m);
    fx.push({ o: m, life: 0.4, max: 0.4, v: V(rnd(-1, 1), rnd(0, 1.2), rnd(-1, 1)).normalize().multiplyScalar(sp * rnd(0.5, 1)) });
  }
}
function updateFx(dt) {
  for (let k = fx.length - 1; k >= 0; k--) {
    const f = fx[k]; f.life -= dt;
    const t = Math.max(0, f.life / f.max);
    if (f.o.material) f.o.material.opacity = t;
    if (f.grow) { const s = lerp(f.grow, 1, t); f.o.scale.set(s, s, s); }
    if (f.v) { f.o.position.addScaledVector(f.v, dt); f.v.y -= 20 * dt; }
    if (f.life <= 0) { scene.remove(f.o); f.o.geometry !== sparkGeo && f.o.geometry.dispose(); fx.splice(k, 1); }
  }
}
// projectiles de toile
const shots = [];
const shotGeo = new T.BoxGeometry(0.25, 0.25, 0.25);
function shoot(from, target, onHit) {
  const m = new T.Mesh(shotGeo, new T.MeshBasicMaterial({ color: '#ffffff' }));
  m.position.copy(from); scene.add(m);
  shots.push({ m, target, onHit, life: 1.2 });
}
function updateShots(dt) {
  for (let k = shots.length - 1; k >= 0; k--) {
    const s = shots[k]; s.life -= dt;
    const tp = _a.copy(s.target.pos); tp.y += 1.2 * (s.target.scale || 1);
    const d = _b.subVectors(tp, s.m.position); const L = d.length();
    if (L < 1.2 || s.life <= 0) { if (L < 2.5 && !s.target.dead) s.onHit(); scene.remove(s.m); shots.splice(k, 1); continue; }
    s.m.position.addScaledVector(d.normalize(), Math.min(L, 70 * dt));
  }
}

/* ================= Audio ================= */
let AC = null, windGain = null, soundOn = true;
function audioInit() {
  if (AC) return;
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)();
    const buf = AC.createBuffer(1, AC.sampleRate * 2, AC.sampleRate); const d = buf.getChannelData(0);
    for (let k = 0; k < d.length; k++) d[k] = Math.random() * 2 - 1;
    AC.noise = buf;
    const src = AC.createBufferSource(); src.buffer = buf; src.loop = true;
    const f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 500;
    windGain = AC.createGain(); windGain.gain.value = 0;
    src.connect(f); f.connect(windGain); windGain.connect(AC.destination); src.start();
    AC.windF = f;
  } catch (e) { AC = null; }
}
function sfx(kind) {
  if (!AC || !soundOn) return;
  const t = AC.currentTime, g = AC.createGain(); g.connect(AC.destination);
  const noise = (dur, freq, q, vol, type = 'bandpass') => {
    const s = AC.createBufferSource(); s.buffer = AC.noise; const f = AC.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    s.connect(f); f.connect(g); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); s.start(t, Math.random()); s.stop(t + dur);
  };
  const tone = (type, f0, f1, dur, vol) => {
    const o = AC.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    o.connect(g); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); o.start(t); o.stop(t + dur);
  };
  if (kind === 'thwip') noise(0.12, 2600, 2, 0.25);
  else if (kind === 'hit') { tone('square', 140, 50, 0.12, 0.25); noise(0.08, 900, 1, 0.2); }
  else if (kind === 'big') { tone('sawtooth', 120, 30, 0.3, 0.3); noise(0.25, 400, 0.8, 0.3); }
  else if (kind === 'zap') tone('sawtooth', 900, 120, 0.25, 0.18);
  else if (kind === 'whoosh') noise(0.35, 700, 0.7, 0.25);
  else if (kind === 'pickup') tone('sine', 600, 1400, 0.25, 0.2);
  else if (kind === 'alert') tone('square', 700, 700, 0.18, 0.12);
  else if (kind === 'hurt') tone('square', 220, 90, 0.2, 0.25);
  else if (kind === 'parry') tone('triangle', 1500, 900, 0.25, 0.25);
  else if (kind === 'block') tone('square', 400, 380, 0.1, 0.15);
}

/* ================= Entrées ================= */
const keys = new Set(), mb = [false, false, false];
const ACTIONS = ['jump', 'swing', 'attack', 'dodge', 'web', 'strike', 'tri', 'parry', 'point', 'dive', 'wings', 'sling', 'p1', 'p2', 'p3', 'p4', 'heal', 'finisher', 'switch', 'pause', 'help', 'circle'];
const KEYMAP = {
  Space: 'jump', ShiftLeft: 'swing', ShiftRight: 'swing', KeyE: 'point', KeyC: 'dive', KeyV: 'wings', KeyR: 'web', KeyF: 'parry',
  Digit1: 'p1', Digit2: 'p2', Digit3: 'p3', Digit4: 'p4', Numpad1: 'p1', Numpad2: 'p2', Numpad3: 'p3', Numpad4: 'p4',
  KeyG: 'heal', KeyB: 'finisher', Tab: 'switch', KeyP: 'pause', KeyH: 'help',
};
const held = {}, pressed = {}, released = {}, pending = new Set();
let mdx = 0, mdy = 0, sens = 1.2, invY = false, invWings = false, locked = false, dragLook = false, lastMouseT = -9;
addEventListener('keydown', e => {
  padActive = false;
  if (['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  if (!keys.has(e.code) && KEYMAP[e.code]) pending.add(KEYMAP[e.code]);
  keys.add(e.code);
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => { keys.clear(); mb.fill(false); });
canvas.addEventListener('contextmenu', e => e.preventDefault());
ov.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('mousedown', e => {
  audioInit();
  if (!locked && running) { try { const r = canvas.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch (err) {} }
  mb[e.button] = true; if (e.button === 0) pending.add('attack'); if (e.button === 2) pending.add('dodge');
});
addEventListener('mouseup', e => { mb[e.button] = false; });
addEventListener('mousemove', e => {
  if (locked) { mdx += e.movementX; mdy += e.movementY; lastMouseT = clock; }
  else if (running && (mb[0] || mb[2] || mb[1])) { mdx += e.movementX; mdy += e.movementY; lastMouseT = clock; }
});
document.addEventListener('pointerlockchange', () => {
  const was = locked; locked = document.pointerLockElement === canvas;
  if (was && !locked && running && !tuneOpen) setPaused(true);
});
/* ---- Écran tactile ---- */
let isTouch = false;
const touchHeld = new Set();
const stick = { id: null, ox: 0, oy: 0, x: 0, y: 0 }, look = { id: null, x: 0, y: 0 };
const ptrAct = new Map();
const tc = document.getElementById('tc'), sb = document.getElementById('sb'), sk = document.getElementById('sk');
function enableTouch() {
  if (isTouch) return;
  isTouch = true; document.body.classList.add('touch');
  tc.appendChild(document.getElementById('pw'));
  renderer.setPixelRatio(1); setTimeout(resize, 0);
}
if (matchMedia('(pointer: coarse)').matches) enableTouch();
addEventListener('touchstart', enableTouch, { passive: true });
tc.addEventListener('pointerdown', e => {
  e.preventDefault(); audioInit(); if (AC && AC.state === 'suspended') AC.resume();
  const el = e.target.closest('[data-a]');
  try { tc.setPointerCapture(e.pointerId); } catch (err) {}
  if (el) { const a = el.dataset.a; ptrAct.set(e.pointerId, el); touchHeld.add(a); pending.add(a); el.classList.add('on'); return; }
  if (e.clientX < innerWidth * 0.42 && stick.id === null) {
    stick.id = e.pointerId; stick.ox = e.clientX; stick.oy = e.clientY; stick.x = stick.y = 0;
    sb.style.left = (e.clientX - 60) + 'px'; sb.style.top = (e.clientY - 60) + 'px'; sb.style.bottom = 'auto';
    sk.style.transform = '';
  } else if (look.id === null) { look.id = e.pointerId; look.x = e.clientX; look.y = e.clientY; }
});
tc.addEventListener('pointermove', e => {
  if (e.pointerId === stick.id) {
    let dx = e.clientX - stick.ox, dy = e.clientY - stick.oy; const L = Math.hypot(dx, dy), R = 55;
    if (L > R) { dx *= R / L; dy *= R / L; }
    stick.x = dx / R; stick.y = dy / R; sk.style.transform = `translate(${dx}px,${dy}px)`;
  } else if (e.pointerId === look.id) {
    mdx += (e.clientX - look.x) * 1.7; mdy += (e.clientY - look.y) * 1.7; look.x = e.clientX; look.y = e.clientY; lastMouseT = clock;
  }
});
function ptrEnd(e) {
  const el = ptrAct.get(e.pointerId);
  if (el) { touchHeld.delete(el.dataset.a); el.classList.remove('on'); ptrAct.delete(e.pointerId); }
  if (e.pointerId === stick.id) { stick.id = null; stick.x = stick.y = 0; sk.style.transform = ''; sb.style.left = '24px'; sb.style.top = 'auto'; sb.style.bottom = '24px'; }
  if (e.pointerId === look.id) look.id = null;
}
tc.addEventListener('pointerup', ptrEnd); tc.addEventListener('pointercancel', ptrEnd);
tc.addEventListener('contextmenu', e => e.preventDefault());
const L = k => (padActive ? { atk: '□', jump: '✕', swing: 'R2', point: 'L2+R2', wings: '△', sling: 'L2+✕', dive: 'L3', up: 'stick = ramper, R2 + stick = courir dans cette direction' } : isTouch ? { atk: 'FRAPPE', jump: 'SAUT', swing: 'TOILE', point: 'ANCRAGE', wings: 'AILES', sling: 'LANCE-PIERRE', dive: 'PLONGER', up: 'joystick vers le mur = monter' }
  : { atk: 'Clic', jump: 'ESPACE', swing: 'MAJ', point: 'E', wings: 'V', sling: 'E maintenu', dive: 'C', up: 'Z/W monter · Q/D côtés' })[k];
let padActive = false;
function getPad() {
  if (!navigator.getGamepads) return null;
  let best = null;
  let gps = []; try { gps = navigator.getGamepads() || []; } catch (e) {}
  for (const g of gps) if (g && g.connected && (!best || g.mapping === 'standard' && best.mapping !== 'standard')) best = g;
  return best;
}
// test de la manette dans le menu : montre ce que le jeu reçoit
const PADN = ['✕', '○', '□', '△', 'L1', 'R1', 'L2', 'R2', 'Create', 'Options', 'L3', 'R3', '↑', '↓', '←', '→', 'PS', 'Pavé'];
function padTestUI() {
  const el = document.getElementById('padtest'); if (!el) return;
  const gp = getPad();
  if (!gp) { el.textContent = 'Aucune manette détectée — appuie sur une touche de la manette.'; return; }
  const on = [];
  gp.buttons.forEach((x, i) => { if (x && (x.pressed || x.value > 0.3)) on.push((PADN[i] || 'B' + i) + (i === 6 || i === 7 ? ' ' + Math.round(x.value * 100) + '%' : '')); });
  const ax = gp.axes.map(v => Math.abs(v) > 0.3 ? (v > 0 ? '+' : '-') : '·').join('');
  el.innerHTML = '<b>' + (gp.mapping === 'standard' ? 'Manette reconnue' : '⚠ Manette en disposition non standard') + '</b> — ' + gp.id.slice(0, 48).replace(/[<>&]/g, '') +
    '<br>Touches : ' + (on.length ? on.join(' + ') : '<i>appuie sur une touche</i>') + ' · sticks ' + ax;
}
function pollInput(dt) {
  const cur = {};
  for (const a of ACTIONS) cur[a] = false;
  for (const k of keys) if (KEYMAP[k]) cur[KEYMAP[k]] = true;
  if (mb[0]) cur.attack = true; if (mb[2]) cur.dodge = true;
  for (const a of touchHeld) cur[a] = true;
  let mx = 0, mz = 0, cx = 0, cy = 0;
  if (keys.has('KeyW')) mz += 1; if (keys.has('KeyS')) mz -= 1; if (keys.has('KeyD')) mx += 1; if (keys.has('KeyA')) mx -= 1;
  mx += stick.x; mz -= stick.y;
  if (keys.has('ArrowLeft')) cx -= 1; if (keys.has('ArrowRight')) cx += 1; if (keys.has('ArrowUp')) cy -= 1; if (keys.has('ArrowDown')) cy += 1;
  const gp = getPad();
  if (gp) {
    // Manette PS5 (DualSense) en disposition standard :
    // 0 ✕ · 1 ○ · 2 □ · 3 △ · 4 L1 · 5 R1 · 6 L2 · 7 R2 · 8 Create · 9 Options · 10 L3 · 11 R3 · 12-15 croix · 16 PS · 17 pavé
    const b = i => { const x = gp.buttons[i]; return !!(x && (x.pressed || x.value > 0.3)); };
    const dz = v => Math.abs(v) < 0.18 ? 0 : v;
    let any = false; for (let i = 0; i < gp.buttons.length; i++) if (b(i)) { any = true; break; }
    if (any || Math.abs(gp.axes[0] || 0) > 0.3 || Math.abs(gp.axes[1] || 0) > 0.3 || Math.abs(gp.axes[2] || 0) > 0.3) padActive = true;
    const L1 = b(4), L2 = b(6), R2 = b(7);
    if (L1) { // L1 seul = parade · L1 + touche = pouvoir
      cur.parry = true;
      if (b(2)) cur.p1 = true; if (b(3)) cur.p2 = true; if (b(1)) cur.p3 = true; if (b(0)) cur.p4 = true;
    } else if (b(3) && b(1)) cur.finisher = true;      // △ + ○ = coup final
    else {
      if (b(0)) { if (L2) cur.sling = true; else cur.jump = true; }   // L2 + ✕ = lance-pierre
      if (b(2)) cur.attack = true;
      if (b(1)) cur.dodge = true;
      if (b(3)) cur.tri = true;                                      // △ : ailes en l'air, frappe-toile en combat
    }
    if (b(5)) cur.web = true;                                        // R1 : tir de toile
    if (R2) { if (L2) cur.point = true; else cur.swing = true; }     // R2 = toile · L2 + R2 = point d'ancrage
    if (b(10)) cur.dive = true;                                      // L3 : plongeon
    if (b(13)) cur.heal = true;                                      // croix bas : soin
    if (b(12)) cur.switch = true;                                    // croix haut : changer de héros
    if (b(9)) cur.pause = true; if (b(8)) cur.help = true;
    mx += dz(gp.axes[0] || 0); mz -= dz(gp.axes[1] || 0);
    cx += dz(gp.axes[2] || 0) * 1.4; cy += dz(gp.axes[3] || 0) * 1.4;
    if (Math.abs(gp.axes[2] || 0) > 0.18 || Math.abs(gp.axes[3] || 0) > 0.18) lastMouseT = clock;
    if (b(11)) cur.recenter = true;                                  // R3 : recentrer la caméra
  }
  if (cur.recenter && flatLen(P.vel) > 2) { cam.yaw = Math.atan2(P.vel.x, P.vel.z); cam.pitch = -0.2; }
  // △ : ailes si on est en l'air loin des ennemis, sinon frappe-toile
  if (cur.tri) { if ((P.state === 'air' || P.state === 'swing') && !nearestEnemy(P.pos, 14)) cur.wings = true; else cur.strike = true; }
  // rond : esquive au sol / près d'ennemis, plongeon en l'air
  if (cur.circle) { if (P.state === 'air' && !nearestEnemy(P.pos, 10)) cur.dive = true; else cur.dodge = true; }
  if (pending.has('circle')) pending.delete('circle');
  for (const a of ACTIONS) {
    pressed[a] = (cur[a] && !held[a]) || pending.has(a);
    released[a] = !cur[a] && held[a];
    held[a] = cur[a];
  }
  pending.clear();
  const ml = Math.hypot(mx, mz); if (ml > 1) { mx /= ml; mz /= ml; }
  if (cx || cy) lastMouseT = clock;
  return { mx, mz, cx, cy };
}

// vibrations de la manette (DualSense) pour sentir la toile, les impacts…
let rumbleT = 0;
function rumble(strong, weak, ms) {
  if (!padActive || clock < rumbleT) return;
  const gp = getPad(); const va = gp && gp.vibrationActuator;
  if (!va || !va.playEffect) return;
  rumbleT = clock + ms / 2000;
  try { const r = va.playEffect('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak }); if (r && r.catch) r.catch(() => {}); } catch (e) {}
}
/* ================= Caméra ================= */
/* Paramètres de mouvement et de caméra, réglables en jeu (F2) et gardés dans le navigateur. */
const TUNE_DEF = {
  swingG: 39, ropeK: 150, ropeC: 24, kick: 0.6, assistMin: 16, speedCap: 46, pivotRecenter: 3,
  relBase: 3, relSpeed: 0.2, wallRun: 18,
  camDist: 4.2, camDistSpeed: 3, camFov: 62, camFovSpeed: 14, camLagV: 5, camLagH: 14, camPitchFollow: 0.75, camPitchRate: 2.2, wallCam: 1.0,
};
const TUNE_INFO = {
  swingG: ['Gravité en balancement', 20, 60, 1], ropeK: ['Raideur de la toile', 40, 400, 5], ropeC: ['Amortissement de la toile', 4, 60, 1],
  kick: ['Coup de toile au départ', 0, 1.2, 0.05], assistMin: ['Vitesse mini assistée (m/s)', 0, 30, 1], speedCap: ['Vitesse maxi (m/s)', 30, 80, 1],
  pivotRecenter: ['Recentrage du pivot (/s)', 0, 10, 0.25], relBase: ['Lâcher : bond de base', 0, 12, 0.5], relSpeed: ['Lâcher : bond × vitesse', 0, 0.5, 0.01],
  wallRun: ['Vitesse course murale', 8, 32, 1], camDist: ['Caméra : distance', 2.5, 9, 0.1], camDistSpeed: ['Caméra : recul à pleine vitesse', 0, 6, 0.1],
  camFov: ['Caméra : champ de vision', 45, 85, 1], camFovSpeed: ['Caméra : champ en plus à pleine vitesse', 0, 25, 1],
  camLagV: ['Caméra : suivi vertical (haut = serré)', 1, 20, 0.5], camLagH: ['Caméra : suivi horizontal', 3, 30, 0.5],
  camPitchFollow: ['Caméra : suit la pente de la trajectoire', 0, 1.2, 0.05], camPitchRate: ['Caméra : vitesse de bascule', 0.5, 6, 0.1],
  wallCam: ['Caméra : regarde le mur en course (rad)', 0, 1.1, 0.05],
};
const TUNE = Object.assign({}, TUNE_DEF);
try { Object.assign(TUNE, JSON.parse(localStorage.getItem('tisseur-tune') || '{}')); } catch (e) {}
const cam = { yaw: Math.PI * 0.25, pitch: -0.22, dist: 6, fov: 72, pos: V(), shake: 0 };
function camDir(out) { const cp = Math.cos(cam.pitch); return out.set(Math.sin(cam.yaw) * cp, Math.sin(cam.pitch), Math.cos(cam.yaw) * cp); }
const camF = V(), camR = V(), lookD = V(), camFw = camF;
function updateCamera(rdt, inp) {
  cam.yaw -= (mdx * 0.0024 * sens) + inp.cx * 2.4 * rdt;
  cam.pitch -= (mdy * 0.0024 * sens * (invY ? -1 : 1)) + inp.cy * 1.8 * rdt * (invY ? -1 : 1);
  mdx = 0; mdy = 0;
  if (cam.turn) { const k = Math.abs(cam.turn) < 0.002 ? cam.turn : cam.turn * Math.min(1, rdt * 9); cam.yaw += k; cam.turn -= k; }
  cam.pitch = clamp(cam.pitch, -1.35, 1.05);
  const sp = P.vel.length();
  // caméra qui suit l'élan si on ne touche pas la souris
  // caméra qui se replace derrière l'élan dès qu'on lâche la caméra (comme sur console)
  const idle = clock - lastMouseT;
  const hsp = flatLen(P.vel);
  if (idle > (P.wings ? 0.3 : isTouch ? 0.35 : 0.7) && sp > 9 && (P.state === 'swing' || P.state === 'air' || (P.state === 'ground' && held.swing)) && !combatNear) {
    const ramp = clamp((idle - (P.wings ? 0.15 : 0.3)) * 2, 0, 1);
    const k = Math.min(1, rdt * (P.wings ? 4 : P.state === 'swing' ? 2.4 : 1.6) * ramp);
    if (hsp > 4) cam.yaw += angDiff(cam.yaw, Math.atan2(P.vel.x, P.vel.z)) * k * clamp((hsp - 4) / 8, 0, 1);
    // comme dans la référence : la caméra épouse la pente de la trajectoire. En piqué elle bascule presque à la
    // verticale vers la rue ; quand on est propulsé vers le haut elle passe dessous et regarde le héros monter.
    const vAng = Math.atan2(P.vel.y, Math.max(hsp, 1));
    const pt = P.wings ? clamp(P.wPitch * 0.6 - 0.12, -0.7, 0.2)
      : P.state === 'ground' ? -0.16
      : clamp(-0.14 + vAng * TUNE.camPitchFollow, -1.25, 0.5) + (P.diving ? -0.2 : 0);
    cam.pitch += (pt - cam.pitch) * Math.min(1, rdt * TUNE.camPitchRate * ramp);
  } else if (idle > 0.5 && P.state === 'wall' && (held.swing || P.wallUp > 2) && P.wallN) {
    // course murale : la caméra se place sous le héros et regarde la façade (en montée) ou suit la course (de côté)
    const n = P.wallN, up = P.vel.y, side = hsp;
    const yawT = side > Math.max(up, 0) * 0.8 && side > 3 ? Math.atan2(P.vel.x, P.vel.z) : Math.atan2(-n.x, -n.z);
    cam.yaw += angDiff(cam.yaw, yawT) * Math.min(1, rdt * 2.2);
    const pT = up > 4 && up > side ? TUNE.wallCam : -0.12;
    cam.pitch += (pT - cam.pitch) * Math.min(1, rdt * 1.8);
  }
  camDir(lookD);
  camF.set(Math.sin(cam.yaw), 0, Math.cos(cam.yaw));
  camR.set(-Math.cos(cam.yaw), 0, Math.sin(cam.yaw));
  const want = (combatNear ? 6.2 : TUNE.camDist) + clamp((sp - 12) / 40, 0, 1) * TUNE.camDistSpeed + (P.state === 'wall' ? 0.8 : 0) + (P.wings ? 0.6 : 0);
  cam.dist = lerp(cam.dist, want, Math.min(1, rdt * 3));
  // point suivi par la caméra, avec du retard surtout en vertical : le héros monte vers le haut de l'écran quand
  // il est propulsé et redescend sous le centre en piqué, au lieu d'être collé au centre (caméra « rigide »)
  if (!cam.tp || cam.tp.distanceToSquared(P.pos) > 400) cam.tp = P.pos.clone();
  { const loose = P.state === 'air' || P.state === 'swing';
    const kH = 1 - Math.exp(-(loose ? TUNE.camLagH : 30) * rdt), kV = 1 - Math.exp(-(loose ? TUNE.camLagV : 14) * rdt);
    cam.tp.x += (P.pos.x - cam.tp.x) * kH; cam.tp.z += (P.pos.z - cam.tp.z) * kH; cam.tp.y += (P.pos.y - cam.tp.y) * kV;
    cam.tp.y = clamp(cam.tp.y, P.pos.y - 3.5, P.pos.y + 3.5);
    const ox = cam.tp.x - P.pos.x, oz = cam.tp.z - P.pos.z, ol = Math.hypot(ox, oz);
    if (ol > 2.2) { cam.tp.x = P.pos.x + ox / ol * 2.2; cam.tp.z = P.pos.z + oz / ol * 2.2; } }
  const tgt = _a.copy(cam.tp); tgt.y += 1.55;
  tgt.addScaledVector(camR, 0.4);
  const back = _b.copy(lookD).negate();
  const h = raycast(tgt, back, cam.dist + 0.4, true);
  const d = h ? Math.max(1.2, h.t - 0.4) : cam.dist;
  cam.pos.copy(tgt).addScaledVector(back, d);
  if (cam.shake > 0) { cam.pos.x += rnd(-1, 1) * cam.shake; cam.pos.y += rnd(-1, 1) * cam.shake; cam.shake = Math.max(0, cam.shake - rdt * 2.5); }
  camera.position.copy(cam.pos);
  camera.lookAt(tgt);
  // léger roulis de la caméra selon le côté de la toile
  let rollT = 0;
  if (P.wings) rollT = -P.wBank * 0.32;
  else if (P.state === 'swing' && P.anchor) rollT = clamp(((P.anchor.x - P.pos.x) * camR.x + (P.anchor.z - P.pos.z) * camR.z) / 40, -1, 1) * -0.07;
  cam.roll = lerp(cam.roll || 0, rollT, Math.min(1, rdt * 3));
  camera.rotateZ(cam.roll);
  const fovT = TUNE.camFov + clamp((sp - 12) / 40, 0, 1) * TUNE.camFovSpeed + (P.diving ? 6 : 0);
  cam.fov = lerp(cam.fov, fovT, Math.min(1, rdt * 2.5));
  camera.fov = cam.fov; camera.updateProjectionMatrix();
  scene.userData.sky.position.copy(camera.position);
  if (dbg.on) updateDebug(tgt);
}

/* ================= Réglages en jeu (F2) et visualisation de la physique (F3) ================= */
const dbg = { on: false, g: null };
function updateDebug(tgt) {
  if (!dbg.g) {
    const g = new T.Group(); scene.add(g);
    const ball = (c, r) => { const m = new T.Mesh(new T.SphereGeometry(r, 12, 8), new T.MeshBasicMaterial({ color: c, depthTest: false, transparent: true })); m.renderOrder = 999; g.add(m); return m; };
    const line = (c, n) => { const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3)); const l = new T.Line(geo, new T.LineBasicMaterial({ color: c, depthTest: false, transparent: true })); l.renderOrder = 999; l.frustumCulled = false; g.add(l); return l; };
    dbg.g = g; dbg.anchor = ball('#ffffff', 0.7); dbg.pivot = ball('#ff3355', 0.6); dbg.camT = ball('#33ff88', 0.12);
    dbg.vel = line('#ffe14d', 2); dbg.arc = line('#ff3355', 33); dbg.rope = line('#ff99aa', 2); dbg.trail = line('#66ccff', 120); dbg.tr = [];
  }
  dbg.g.visible = true;
  const sw = P.state === 'swing' && P.pivot;
  dbg.anchor.visible = !!(sw && P.anchor); dbg.pivot.visible = dbg.arc.visible = dbg.rope.visible = !!sw;
  if (sw) {
    dbg.anchor.position.copy(P.anchor); dbg.pivot.position.copy(P.pivot);
    const a = dbg.arc.geometry.attributes.position, D = P.swingD;
    for (let i = 0; i < 33; i++) { const t = (i / 32 - 0.5) * 2.6; a.setXYZ(i, P.pivot.x + D.x * Math.sin(t) * P.ropeLen, P.pivot.y - Math.cos(t) * P.ropeLen, P.pivot.z + D.z * Math.sin(t) * P.ropeLen); }
    a.needsUpdate = true;
    const r = dbg.rope.geometry.attributes.position; r.setXYZ(0, P.pivot.x, P.pivot.y, P.pivot.z); r.setXYZ(1, P.pos.x, P.pos.y + 1, P.pos.z); r.needsUpdate = true;
  }
  dbg.camT.position.copy(tgt);
  const v = dbg.vel.geometry.attributes.position; v.setXYZ(0, P.pos.x, P.pos.y + 1, P.pos.z); v.setXYZ(1, P.pos.x + P.vel.x * 0.25, P.pos.y + 1 + P.vel.y * 0.25, P.pos.z + P.vel.z * 0.25); v.needsUpdate = true;
  dbg.tr.push(P.pos.x, P.pos.y + 1, P.pos.z); if (dbg.tr.length > 360) dbg.tr.splice(0, 3);
  const tr = dbg.trail.geometry.attributes.position, n = dbg.tr.length / 3;
  for (let i = 0; i < 120; i++) { const j = Math.min(i, n - 1) * 3; tr.setXYZ(i, dbg.tr[j], dbg.tr[j + 1], dbg.tr[j + 2]); } tr.needsUpdate = true;
  if (dbg.hud) dbg.hud.textContent = `${P.state}  vitesse ${P.vel.length().toFixed(1)} m/s  vy ${P.vel.y.toFixed(1)}  hauteur ${P.pos.y.toFixed(1)} m` + (sw ? `  toile ${P.ropeLen.toFixed(1)} m  phase ${swingPhase().toFixed(2)}` : '');
}
let tuneEl = null;
function buildTunePanel() {
  const el = document.createElement('div');
  el.style.cssText = 'position:fixed;right:8px;top:8px;z-index:9999;width:330px;max-height:92vh;overflow:auto;background:rgba(10,14,30,.92);color:#eef;font:12px system-ui,sans-serif;padding:10px;border-radius:10px;border:1px solid #445';
  let h = '<b style="font-size:14px">Réglages du mouvement</b><div style="opacity:.7;margin:3px 0 8px">F2 : fermer · F3 : afficher la physique (pivot rouge, accroche blanche, vitesse jaune, cible caméra verte)</div>';
  for (const k in TUNE_INFO) { const [lbl, lo, hi, st] = TUNE_INFO[k];
    h += `<label style="display:block;margin:5px 0">${lbl} <span id="tv_${k}" style="float:right;color:#9fe8ff">${TUNE[k]}</span><input type="range" min="${lo}" max="${hi}" step="${st}" value="${TUNE[k]}" data-k="${k}" style="width:100%"></label>`; }
  h += '<label style="display:block;margin:8px 0"><input type="checkbox" id="tdbg"> Afficher la physique (F3)</label>';
  h += '<button id="trst">Valeurs par défaut</button> <button id="tcpy">Copier les valeurs</button><textarea id="ttxt" readonly style="width:100%;height:60px;margin-top:6px;font:11px monospace;background:#0006;color:#cfe"></textarea>';
  el.innerHTML = h; document.body.appendChild(el);
  const save = () => { try { localStorage.setItem('tisseur-tune', JSON.stringify(TUNE)); } catch (e) {} el.querySelector('#ttxt').value = JSON.stringify(TUNE); };
  el.querySelectorAll('input[type=range]').forEach(inp => inp.addEventListener('input', () => { TUNE[inp.dataset.k] = +inp.value; el.querySelector('#tv_' + inp.dataset.k).textContent = inp.value; save(); }));
  el.querySelector('#tdbg').addEventListener('change', e => setDebug(e.target.checked));
  el.querySelector('#trst').addEventListener('click', () => { Object.assign(TUNE, TUNE_DEF); el.querySelectorAll('input[type=range]').forEach(inp => { inp.value = TUNE[inp.dataset.k]; el.querySelector('#tv_' + inp.dataset.k).textContent = TUNE[inp.dataset.k]; }); save(); });
  el.querySelector('#tcpy').addEventListener('click', () => { save(); const t = el.querySelector('#ttxt'); t.select(); try { navigator.clipboard.writeText(t.value).catch(() => document.execCommand('copy')); } catch (e) { document.execCommand('copy'); } });
  save(); return el;
}
function setDebug(v) {
  dbg.on = v; if (dbg.g) dbg.g.visible = v;
  if (v && !dbg.hud) { dbg.hud = document.createElement('div'); dbg.hud.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);bottom:64px;z-index:9998;background:#000a;color:#ffe14d;font:12px monospace;padding:3px 8px;border-radius:6px;pointer-events:none'; document.body.appendChild(dbg.hud); }
  if (dbg.hud) dbg.hud.style.display = v ? 'block' : 'none';
  const cb = tuneEl && tuneEl.querySelector('#tdbg'); if (cb) cb.checked = v;
}
let tuneOpen = false;
addEventListener('keydown', e => {
  if (e.code === 'F2') { e.preventDefault(); tuneOpen = !tuneOpen; if (!tuneEl) tuneEl = buildTunePanel(); tuneEl.style.display = tuneOpen ? 'block' : 'none';
    if (tuneOpen && document.pointerLockElement) { try { document.exitPointerLock(); } catch (err) {} } }
  if (e.code === 'F3') { e.preventDefault(); setDebug(!dbg.on); }
});

/* ================= Interface ================= */
const $ = id => document.getElementById(id);
const ui = { hp: $('hp'), focus: [...$('focus').querySelectorAll('i')], meter: $('meter'), meterLbl: $('meterLbl'), heroName: $('heroName'), pw: $('pw'), speed: $('speed'), combo: $('combo'), comboN: $('comboN'), hint: $('hint'), pop: $('pop'), notif: $('notif'), nT: $('nT'), nS: $('nS'), lvl: $('lvl'), xpb: document.querySelector('#xpb i'), stats: $('stats'), crime: $('crime'), vig: $('vig'), mm: $('mm') };
let popT = 0;
function pop(text, color = '#fff') {
  ui.pop.textContent = text; ui.pop.style.color = color;
  ui.pop.classList.remove('on'); void ui.pop.offsetWidth; ui.pop.classList.add('on');
}
let notifT = 0;
function notify(title, sub, head = 'CRIME SIGNALÉ') {
  ui.notif.querySelector('b').textContent = head; ui.nT.textContent = title; ui.nS.textContent = sub || '';
  ui.notif.classList.add('on'); notifT = 4.5;
}
const POWERS = [
  [{ n: 'Vrilles', cd: 12 }, { n: 'Toile-bombe', cd: 14 }, { n: 'Fouet', cd: 9 }, { n: 'Déferlement', cd: 0 }],
  [{ n: 'Foudre', cost: 1 }, { n: 'Bond élec.', cost: 1 }, { n: 'Onde', cost: 1 }, { n: 'Camouflage', cost: 0 }],
];
function buildPowerUI() {
  ui.pw.innerHTML = POWERS[P.hero].map((p, k) => `<div class="pw" id="pw${k}" data-a="p${k + 1}"><span class="k">${k + 1}</span>${p.n}<div class="cd"></div></div>`).join('');
  ui.heroName.textContent = HEROES[P.hero].name;
  ui.heroName.style.color = HEROES[P.hero].accent;
  const n = P.hero === 0 ? 1 : 4;
  ui.meter.innerHTML = '<b><i></i></b>'.repeat(n) + (P.hero === 1 ? '' : '');
  ui.meterLbl.textContent = P.hero === 0 ? 'Déferlement (4) — se remplit en frappant' : 'Bio-électricité (1-3) · camouflage (4)';
  if (P.hero === 1) ui.meter.innerHTML += '<b style="flex:2;margin-left:6px"><i style="background:#8fd3ff"></i></b>';
  ui.meterSegs = [...ui.meter.querySelectorAll('i')];
}
const hintQueue = [
  () => `Saute (${L('jump')}) puis garde ${L('swing')} appuyé : les toiles s'enchaînent toutes seules · ${L('jump')} en fin d'arc = lâcher parfait`,
  () => `En l'air, ${L('jump')} = tire-toile vers l'avant · le stick oriente le balancement`,
  () => `Vise un coin d'immeuble : cercle blanc = ${L('point')} pour t'y propulser, puis ${L('jump')}`,
  () => `${L('wings')} pour déployer les ailes · les tubes bleus te donnent de la vitesse`,
  () => `Au sol, maintiens ${L('point')} sans cible pour le lance-pierre · ${L('dive')} en l'air pour plonger`,
  () => `Fonce contre un mur pour courir dessus (${L('up')})`,
  () => 'Suis le faisceau rouge : un crime est en cours',
];
let hintIdx = 0, hintT = 0, ctxHint = '';
function showHint(text) { ctxHint = text; }

/* ================= Ennemis ================= */
const enemies = [];
const ETYPES = {
  voyou: { hp: 60, speed: 5.2, colors: { torso: '#5b6d3a', head: '#d9a77c', arm: '#5b6d3a', leg: '#2d2d35' }, s: 1, atk: 'y', dmg: 10, wind: 0.85 },
  tireur: { hp: 45, speed: 4.6, colors: { torso: '#2f4f7a', head: '#d9a77c', arm: '#2f4f7a', leg: '#222' }, s: 1, atk: 'gun', dmg: 13, wind: 1.15 },
  bouclier: { hp: 75, speed: 4.4, colors: { torso: '#6d4b8a', head: '#d9a77c', arm: '#6d4b8a', leg: '#222' }, s: 1.05, atk: 'y', dmg: 12, wind: 0.95, shield: true },
  costaud: { hp: 170, speed: 3.6, colors: { torso: '#7a3a2a', head: '#c98f6b', arm: '#7a3a2a', leg: '#2a2a2a' }, s: 1.45, atk: 'r', dmg: 24, wind: 1.15 },
};
function spawnEnemy(type, x, z, y, aware, crime) {
  const d = ETYPES[type];
  const h = humanoid(d.colors, d.s);
  if (d.shield) { const sh = new T.Mesh(new T.BoxGeometry(0.9, 1.3, 0.12), mat('#d9c25a')); sh.position.set(0, 0.35, 0.45); h.body.add(sh); h.shield = sh; }
  if (type === 'tireur') { const gun = new T.Mesh(new T.BoxGeometry(0.1, 0.12, 0.6), mat('#111')); gun.position.set(0, -0.6, 0.25); h.armR.add(gun); }
  const web = new T.Mesh(new T.BoxGeometry(0.9 * d.s, 2 * d.s, 0.7 * d.s), new T.MeshBasicMaterial({ color: '#f4f4f4', transparent: true, opacity: 0.75 }));
  web.position.y = 1 * d.s; web.visible = false; h.root.add(web);
  scene.add(h.root);
  const e = {
    type, d, h, web, pos: V(x, y, z), vel: V(), hp: d.hp * (1 + (P.level - 1) * 0.08), maxHp: d.hp * (1 + (P.level - 1) * 0.08), yaw: rnd(0, 6.28), scale: d.s,
    aware, sus: 0, home: V(x, y, z), crime, state: 'idle', t: 0, cd: rnd(1, 3), webs: 0, webbed: 0, stun: 0, air: false, hang: 0,
    down: 0, dead: false, deadT: 0, wander: V(x, y, z), wanderT: 0, shield: !!d.shield, hitFlash: 0, laser: null, strafe: rnd() < 0.5 ? 1 : -1,
  };
  enemies.push(e);
  return e;
}
function nearestEnemy(p, r, filter) {
  let best = null, bd = r;
  for (const e of enemies) { if (e.dead || (filter && !filter(e))) continue; const d = e.pos.distanceTo(p); if (d < bd) { bd = d; best = e; } }
  return best;
}
function pickTarget(range, dirV) {
  let best = null, bs = 1e9;
  for (const e of enemies) {
    if (e.dead) continue;
    _a.subVectors(e.pos, P.pos); const d = _a.length(); if (d > range) continue;
    _a.y = 0; const fl = _a.length() || 1; const dot = (_a.x * dirV.x + _a.z * dirV.z) / fl;
    const s = d * (1.6 - dot) + (e.webbed > 0 ? 3 : 0);
    if (s < bs) { bs = s; best = e; }
  }
  return best;
}
let attackers = 0;
function enemyFace(e, target, dt, k = 8) { const yy = Math.atan2(target.x - e.pos.x, target.z - e.pos.z); e.yaw += angDiff(e.yaw, yy) * Math.min(1, dt * k); }
function canSee(e) {
  if (P.camoT > 0 || P.dead > 0) return false;
  _a.subVectors(P.pos, e.pos); const d = _a.length();
  if (d > 26) return false;
  if (P.pos.y - e.pos.y > 7 && d > 5) return false; // on regarde rarement en l'air
  const dot = (_a.x * Math.sin(e.yaw) + _a.z * Math.cos(e.yaw)) / (Math.hypot(_a.x, _a.z) || 1);
  if (dot < 0.45 && d > 4) return false;
  return losClear(_b.copy(e.pos).setY(e.pos.y + 1.6), _c.copy(P.pos).setY(P.pos.y + 1.2), 0.5);
}
function alertGroup(crime) {
  for (const o of enemies) if (!o.dead && o.crime === crime && !o.aware) { o.aware = true; o.cd = rnd(0.8, 2); }
  if (crime && crime.stealth && !crime.alerted) { crime.alerted = true; pop('REPÉRÉ !', '#ff5a4a'); sfx('alert'); }
}
function hurtPlayer(dmg, from) {
  if (P.iframe > 0 || P.dead > 0) return false;
  P.hp -= dmg; P.hurtT = 0.35; P.combo = 0; P.comboT = 0; cam.shake = 0.35; sfx('hurt');
  if (P.camoT > 0) { P.camoT = 0; setHeroLook(); }
  if (from) { _a.subVectors(P.pos, from).setY(0).normalize(); P.vel.addScaledVector(_a, 6); P.vel.y += 3; }
  if (P.state === 'swing') endSwing(false);
  if (P.hp <= 0) die();
  return true;
}
function die() {
  P.hp = 0; P.dead = 2.6; pop('K.O.', '#ff5a4a'); sfx('big');
}
function respawn() {
  let best = null, bd = 1e9;
  for (const b of roofs) { if (b.y1 < 20 || b.y1 > 90) continue; const d = Math.hypot((b.x0 + b.x1) / 2 - P.pos.x, (b.z0 + b.z1) / 2 - P.pos.z); if (d > 60 && d < bd) { bd = d; best = b; } }
  if (!best) best = roofs[0];
  P.pos.set(best.x0 + 2, best.y1 + 0.2, best.z0 + 2); P.vel.set(0, 0, 0);
  P.state = 'air'; P.hp = P.maxHp; P.dead = 0; P.wings = false; P.anchor = null;
  for (const e of enemies) if (!e.dead && e.aware && e.crime) { e.aware = !e.crime.stealth; }
}
function damageMult() { return (1 + (P.level - 1) * 0.08) * (P.surgeT > 0 ? 2 : 1); }
function hitEnemy(e, dmg, o = {}) {
  if (e.dead) return false;
  _a.subVectors(e.pos, P.pos).setY(0); const fl = _a.length() || 1; _a.divideScalar(fl);
  const front = (-_a.x * Math.sin(e.yaw) - _a.z * Math.cos(e.yaw)) > 0.2;
  if (e.shield && !o.breakShield && front && !(P.state === 'air' && P.pos.y > e.pos.y + 1) && e.stun <= 0 && e.webbed <= 0) {
    sparks(_b.copy(e.pos).setY(e.pos.y + 1.2).addScaledVector(_a, -0.5), '#ffe27a', 6, 6); sfx('block');
    showHintTimed('Bouclier : passe derrière, saute, ou utilise la toile / un pouvoir', 2.5);
    P.vel.addScaledVector(_a, -5); return false;
  }
  if (e.shield && o.breakShield) { e.shield = false; if (e.h.shield) e.h.shield.visible = false; pop('BOUCLIER BRISÉ', '#ffe27a'); }
  let m = dmg * damageMult();
  const heavy = e.type === 'costaud' && e.stun <= 0 && !o.power && e.webbed <= 0;
  if (heavy) m *= 0.35;
  if (e.webbed > 0) m *= 1.5;
  if (!e.aware && !o.noStealth) m *= 3;
  e.hp -= m; e.hitFlash = 0.12; P.lastHit = clock;
  if (!heavy) {
    if (e.state === 'windup' && e.type !== 'costaud') { e.state = 'idle'; e.cd = rnd(1.2, 2.2); releaseToken(e); }
    if (o.launch && e.type !== 'costaud') { e.air = true; e.vel.y = o.launch; e.hang = 0.9; }
    if (e.air && !o.launch) { e.vel.y = o.slam ? -40 : Math.max(e.vel.y, 1.5); e.hang = 0.7; }
    if (o.knock) { e.vel.x = _a.x * o.knock; e.vel.z = _a.z * o.knock; if (!e.air && o.knock > 3) { e.air = true; e.vel.y = Math.max(e.vel.y, o.knock * 0.4); } }
    e.stun = Math.max(e.stun, o.stun || 0.35);
  }
  if (!e.aware) alertGroup(e.crime);
  e.aware = true;
  P.focus = Math.min(3, P.focus + (o.power ? 0.04 : 0.09));
  if (P.hero === 0) P.surge = Math.min(1, P.surge + 0.035); else P.bio = Math.min(4, P.bio + 0.12);
  P.combo++; P.comboT = 2.6;
  sparks(_b.copy(e.pos).setY(e.pos.y + 1.2 * e.scale), o.color || '#fff', 6, 7);
  sfx(m > 25 ? 'big' : 'hit');
  if (P.surgeT > 0 && !o.aoeChild) for (const f of enemies) if (f !== e && !f.dead && f.pos.distanceTo(e.pos) < 3.2) hitEnemy(f, dmg * 0.5, { aoeChild: true, knock: 6, color: '#ff4a4a', noStealth: true });
  if (e.hp <= 0) defeat(e, o.reason);
  return true;
}
function defeat(e, reason) {
  if (e.dead) return;
  e.dead = true; e.deadT = 5; e.hp = 0; releaseToken(e);
  if (e.laser) { scene.remove(e.laser); e.laser = null; }
  gainXP(e.type === 'costaud' ? 60 : 25);
  if (reason) pop(reason, '#9fe8ff');
  if (e.crime) checkCrime(e.crime);
}
function releaseToken(e) { if (e.token) { e.token = false; attackers--; } }
function webEnemy(e, n = 1) {
  if (e.dead) return;
  e.webs += n; e.aware = true;
  if (e.webs >= 3) {
    e.webs = 0; e.webbed = 6; e.state = 'idle'; releaseToken(e); e.web.visible = true;
    if (e.laser) { scene.remove(e.laser); e.laser = null; }
    // contre un mur ou en l'air = neutralisé
    let wall = false;
    forCells(e.pos.x - 4, e.pos.z - 4, e.pos.x + 4, e.pos.z + 4, ci => { for (const b of cells[ci]) if (b.kind === 'bld' && e.pos.x > b.x0 - 3.5 && e.pos.x < b.x1 + 3.5 && e.pos.z > b.z0 - 3.5 && e.pos.z < b.z1 + 3.5 && e.pos.y < b.y1) wall = true; });
    if (wall || e.air) { e.hp = 0; defeat(e, wall ? 'COLLÉ AU MUR' : 'LIGOTÉ'); }
    else pop('LIGOTÉ', '#fff');
  }
}
const aimLaserMat = new T.LineBasicMaterial({ color: '#ff2a2a', transparent: true, opacity: 0.9 });
function updateEnemies(dt) {
  combatNear = false;
  for (let k = enemies.length - 1; k >= 0; k--) {
    const e = enemies[k], h = e.h;
    if (e.dead) {
      e.deadT -= dt;
      if (e.air || e.pos.y > heightAt(e.pos.x, e.pos.z, e.pos.y) + 0.01) { e.vel.y -= 30 * dt; e.pos.addScaledVector(e.vel, dt); const gy = heightAt(e.pos.x, e.pos.z, e.pos.y + 1); if (e.pos.y <= gy) { e.pos.y = gy; e.vel.set(0, 0, 0); e.air = false; } }
      h.body.rotation.x = lerp(h.body.rotation.x, -1.5, dt * 6); h.body.position.y = lerp(h.body.position.y, -0.75, dt * 6);
      h.root.position.copy(e.pos);
      if (e.deadT <= 0) { scene.remove(h.root); enemies.splice(k, 1); }
      continue;
    }
    const dist = e.pos.distanceTo(P.pos);
    if (dist < 30 && e.aware) combatNear = true;
    e.stun = Math.max(0, e.stun - dt); e.cd -= dt; e.hitFlash -= dt;
    if (e.webbed > 0) { e.webbed -= dt; if (e.webbed <= 0) e.web.visible = false; }
    // physique verticale
    const gy = heightAt(e.pos.x, e.pos.z, e.pos.y + 0.5);
    if (e.air || e.pos.y > gy + 0.05) {
      e.air = true;
      e.hang -= dt;
      e.vel.y -= (e.hang > 0 && e.vel.y < 2 ? 6 : 30) * dt;
      e.pos.addScaledVector(e.vel, dt);
      if (e.pos.y <= gy) {
        const impact = e.vel.y; e.pos.y = gy; e.air = false; e.vel.set(0, 0, 0);
        if (impact < -22) { hitEnemy(e, 20, { noStealth: true, stun: 1.2 }); ring(e.pos, 4, '#fff'); }
        e.stun = Math.max(e.stun, 0.6);
      }
    } else {
      e.pos.y = gy;
      e.vel.x *= Math.max(0, 1 - dt * 6); e.vel.z *= Math.max(0, 1 - dt * 6);
      e.pos.x += e.vel.x * dt; e.pos.z += e.vel.z * dt;
    }
    // ne pas traverser les immeubles
    const prevY = e.pos.y; collideBody(e.pos, e.vel, prevY + 0.4, 0.4 * e.scale, 1.8 * e.scale);
    let moving = 0;
    if (e.stun <= 0 && e.webbed <= 0 && !e.air) {
      if (!e.aware) {
        // patrouille
        e.wanderT -= dt;
        if (e.wanderT <= 0) { e.wander.set(e.home.x + rnd(-6, 6), e.pos.y, e.home.z + rnd(-6, 6)); e.wanderT = rnd(2, 5); }
        _a.subVectors(e.wander, e.pos).setY(0);
        if (_a.length() > 0.6 && heightAt(e.wander.x, e.wander.z, e.pos.y + 0.5) === e.pos.y) { enemyFace(e, e.wander, dt, 4); e.pos.addScaledVector(_a.normalize(), 1.6 * dt); moving = 0.4; }
        if (canSee(e)) { e.sus += dt * (dist < 8 ? 3 : 1.4); } else e.sus = Math.max(0, e.sus - dt * 0.5);
        if (e.sus >= 1) alertGroup(e.crime), e.aware = true;
      } else if (P.dead > 0 || P.camoT > 0) {
        enemyFace(e, P.pos, dt, 2); e.state = 'idle'; releaseToken(e);
      } else {
        const t = e.d;
        enemyFace(e, P.pos, dt, e.state === 'windup' ? 4 : 8);
        _a.subVectors(P.pos, e.pos).setY(0); const fd = _a.length(); _a.divideScalar(fd || 1);
        if (e.state === 'windup') {
          e.t -= dt;
          if (t.atk === 'gun') {
            if (!e.laser) { e.laser = new T.Line(new T.BufferGeometry().setFromPoints([V(), V()]), aimLaserMat); e.laser.frustumCulled = false; scene.add(e.laser); }
            const pa = e.laser.geometry.attributes.position;
            pa.setXYZ(0, e.pos.x, e.pos.y + 1.4, e.pos.z); pa.setXYZ(1, P.pos.x, P.pos.y + 1.1, P.pos.z); pa.needsUpdate = true;
          }
          if (e.t <= 0) {
            e.state = 'idle'; e.cd = t.atk === 'gun' ? rnd(2.2, 3.6) : rnd(1.6, 3.2); releaseToken(e);
            if (t.atk === 'gun') {
              if (e.laser) { scene.remove(e.laser); e.laser = null; }
              fxLine([V(e.pos.x, e.pos.y + 1.4, e.pos.z), V(P.pos.x, P.pos.y + 1.1, P.pos.z)], '#ffdd88', 0.08);
              if (dist < 45 && losClear(_b.copy(e.pos).setY(e.pos.y + 1.4), _c.copy(P.pos).setY(P.pos.y + 1.1), 0.5)) hurtPlayer(t.dmg, e.pos);
              sfx('block');
            } else if (t.atk === 'r') {
              ring(e.pos, 4.5, '#ff3b2f', 0.4); cam.shake = Math.max(cam.shake, 0.3); sfx('big');
              if (P.pos.distanceTo(e.pos) < 4.6 && P.pos.y - e.pos.y < 2.5) hurtPlayer(t.dmg, e.pos);
            } else {
              e.pos.addScaledVector(_a, 0.6);
              if (P.pos.distanceTo(e.pos) < 2.7 && Math.abs(P.pos.y - e.pos.y) < 2) hurtPlayer(t.dmg, e.pos);
            }
          }
        } else {
          const ideal = t.atk === 'gun' ? 14 : 1.9 * e.scale;
          const hasTok = e.token || attackers < 2;
          if (t.atk === 'gun') {
            if (fd < 9) { e.pos.addScaledVector(_a, -t.speed * dt); moving = 1; }
            else if (fd > 22) { e.pos.addScaledVector(_a, t.speed * dt); moving = 1; }
            else { e.pos.x += -_a.z * e.strafe * 1.5 * dt; e.pos.z += _a.x * e.strafe * 1.5 * dt; moving = 0.4; }
            if (e.cd <= 0 && hasTok && dist < 45) { e.token = e.token || (attackers++, true); e.state = 'windup'; e.t = t.wind; e.tMax = t.wind; }
          } else {
            const wantDist = hasTok && e.cd <= 0 ? ideal : 4.5 + (e.scale - 1) * 2;
            const vertOk = Math.abs(P.pos.y - e.pos.y) < 2.5;
            if (fd > wantDist + 0.4) { e.pos.addScaledVector(_a, t.speed * dt); moving = 1; }
            else if (fd < wantDist - 0.8) { e.pos.addScaledVector(_a, -t.speed * 0.6 * dt); moving = 0.6; }
            else { e.pos.x += -_a.z * e.strafe * 1.2 * dt; e.pos.z += _a.x * e.strafe * 1.2 * dt; moving = 0.4; }
            if (e.cd <= 0 && hasTok && fd < ideal + 1.2 && vertOk) { e.token = e.token || (attackers++, true); e.state = 'windup'; e.t = t.wind; e.tMax = t.wind; }
          }
          // ne pas tomber d'un toit en marchant
          const ng = heightAt(e.pos.x, e.pos.z, e.pos.y + 0.5);
          if (ng < e.pos.y - 0.5) { e.pos.addScaledVector(_a, -t.speed * dt * 1.5); }
        }
      }
    }
    if (e.state !== 'windup' && e.laser) { scene.remove(e.laser); e.laser = null; }
    // animation
    h.root.position.copy(e.pos); h.root.rotation.y = e.yaw;
    e.walkPh = (e.walkPh || 0) + dt * (moving ? 5 + moving * 5 : 0);
    const tt = e.walkPh, wa = moving ? 0.45 + moving * 0.35 : 0;
    h.legL.rotation.x = Math.sin(tt) * wa; h.legR.rotation.x = -Math.sin(tt) * wa;
    h.shinL.rotation.x = Math.max(0, -Math.cos(tt)) * wa * 1.4; h.shinR.rotation.x = Math.max(0, Math.cos(tt)) * wa * 1.4;
    if (h.foreL) { h.foreL.rotation.x = -0.35 * (moving ? 1 : 0); h.foreR.rotation.x = -0.35 * (moving ? 1 : 0); }
    if (e.state === 'windup') {
      const k2 = 1 - e.t / e.tMax;
      if (e.d.atk === 'gun') { h.armR.rotation.x = -1.5; h.armL.rotation.x = -1.2; }
      else if (e.d.atk === 'r') { h.armR.rotation.x = h.armL.rotation.x = -2.8 * k2; }
      else { h.armR.rotation.x = -0.5 - 2.0 * k2; }
      h.body.rotation.x = e.d.atk === 'r' ? -0.25 * k2 : 0;
    } else {
      h.armL.rotation.x = -Math.sin(tt) * wa * 0.8; h.armR.rotation.x = Math.sin(tt) * wa * 0.8 - (e.d.atk === 'gun' && e.aware ? 1.2 : 0);
      h.body.rotation.x = e.stun > 0 ? 0.35 : 0;
    }
    if (e.air) { h.body.rotation.x = -0.6; h.legL.rotation.x = 0.6; h.legR.rotation.x = -0.3; h.shinL.rotation.x = h.shinR.rotation.x = 0.4; }
    if (e.webbed > 0) { h.armL.rotation.set(0, 0, 0); h.armR.rotation.set(0, 0, 0); h.legL.rotation.x = h.legR.rotation.x = 0; h.shinL.rotation.x = h.shinR.rotation.x = 0; }
    h.body.scale.setScalar(e.hitFlash > 0 ? 1.08 : 1);
  }
}

/* ================= Crimes & monde ================= */
const crimes = [];
let crimeTimer = 6;
const CRIMES = [
  { n: 'Agression', sub: 'Des voyous attaquent un passant', make: () => ['voyou', 'voyou', 'voyou', 'voyou'] },
  { n: 'Braquage armé', sub: 'Tireurs repérés devant une banque', make: () => ['voyou', 'voyou', 'tireur', 'tireur', 'bouclier'] },
  { n: 'Gros bras', sub: 'Un costaud mène la bande', make: () => ['costaud', 'voyou', 'voyou', 'bouclier', 'tireur'] },
  { n: 'Planque sur un toit', sub: 'Discrétion conseillée : neutralise-les un par un', make: () => ['voyou', 'tireur', 'voyou', 'bouclier', 'tireur'], stealth: true },
];
const beamGeo = new T.CylinderGeometry(2.2, 2.2, 400, 12, 1, true); beamGeo.translate(0, 200, 0);
function spawnCrime() {
  const def = P.crimesDone === 0 && !crimes.length ? CRIMES[0] : pick(CRIMES);
  let pos = null, roof = null;
  for (let tries = 0; tries < 60 && !pos; tries++) {
    if (def.stealth) {
      const b = pick(roofs); const w = b.x1 - b.x0, d = b.z1 - b.z0;
      if (b.y1 < 18 || b.y1 > 75 || w < 18 || d < 18) continue;
      const c = V((b.x0 + b.x1) / 2, b.y1, (b.z0 + b.z1) / 2);
      const dd = Math.hypot(c.x - P.pos.x, c.z - P.pos.z);
      if (dd < 150 || dd > 420) continue;
      pos = c; roof = b;
    } else {
      const i = 1 + ((Math.random() * (N - 1)) | 0), j = 1 + ((Math.random() * (N - 1)) | 0);
      const c = V(-HALF + i * BLOCK, 0, -HALF + j * BLOCK);
      const dd = Math.hypot(c.x - P.pos.x, c.z - P.pos.z);
      if (dd < 140 || dd > 420) continue;
      pos = c;
    }
  }
  if (!pos) return;
  const beam = new T.Mesh(beamGeo, new T.MeshBasicMaterial({ color: '#ff3b2f', transparent: true, opacity: 0.28, depthWrite: false, fog: false }));
  beam.position.copy(pos); scene.add(beam);
  const c = { def, pos, roof, beam, state: 'reported', enemies: [], stealth: !!def.stealth, alerted: false, t: 0 };
  crimes.push(c);
  notify(def.n, def.sub + ' — ' + Math.round(Math.hypot(pos.x - P.pos.x, pos.z - P.pos.z)) + ' m');
  sfx('alert');
}
function activateCrime(c) {
  c.state = 'active'; c.beam.visible = false;
  const list = c.def.make();
  list.forEach((type, k) => {
    let x, z, y = c.pos.y;
    if (c.roof) { x = rnd(c.roof.x0 + 2.5, c.roof.x1 - 2.5); z = rnd(c.roof.z0 + 2.5, c.roof.z1 - 2.5); y = heightAt(x, z, c.roof.y1 + 8); }
    else { const a = k / list.length * Math.PI * 2 + rnd(-0.3, 0.3); x = c.pos.x + Math.cos(a) * rnd(4, 8); z = c.pos.z + Math.sin(a) * rnd(4, 8); y = 0; }
    c.enemies.push(spawnEnemy(type, x, z, y, !c.stealth, c));
  });
  if (!c.stealth) sfx('alert');
}
function checkCrime(c) {
  if (c.state !== 'active') return;
  if (c.enemies.every(e => e.dead)) {
    c.state = 'done'; scene.remove(c.beam);
    const bonus = c.stealth && !c.alerted ? 150 : 0;
    gainXP(220 + bonus); P.crimesDone++;
    notify(c.def.n + ' — arrêté', bonus ? 'Bonus discrétion +' + bonus + ' XP' : '+220 XP', 'CRIME ARRÊTÉ');
    crimeTimer = rnd(10, 18);
    crimes.splice(crimes.indexOf(c), 1);
  }
}
function updateCrimes(dt) {
  crimeTimer -= dt;
  if (crimeTimer <= 0 && crimes.length < 2) { spawnCrime(); crimeTimer = rnd(35, 55); }
  for (const c of crimes) {
    c.beam.material.opacity = 0.22 + Math.sin(clock * 4) * 0.08;
    if (c.state === 'reported' && Math.hypot(c.pos.x - P.pos.x, c.pos.z - P.pos.z) < (c.stealth ? 90 : 75)) activateCrime(c);
  }
}
// Collectibles
const tokens = [];
{
  const geo = new T.OctahedronGeometry(1.1);
  const m = new T.MeshBasicMaterial({ color: '#ffd23f' });
  for (let k = 0; k < 30; k++) {
    const b = roofs[(srnd() * roofs.length) | 0];
    const mesh = new T.Mesh(geo, m); mesh.position.set(lerp(b.x0, b.x1, srnd(0.3, 0.7)), b.y1 + 1.8, lerp(b.z0, b.z1, srnd(0.3, 0.7)));
    scene.add(mesh); tokens.push(mesh);
  }
}
let xpNext = 400;
function gainXP(n) {
  P.xp += n;
  while (P.xp >= xpNext) { P.xp -= xpNext; P.level++; xpNext = Math.round(xpNext * 1.35); P.maxHp += 12; P.hp = P.maxHp; notify('Niveau ' + P.level, 'PV max +12 · dégâts +8 %', 'NIVEAU SUPÉRIEUR'); sfx('pickup'); }
}

/* ================= Mouvement du joueur ================= */
const G = 30;
let combatNear = false, clock = 0, running = false, paused = false, timeScale = 1, slowT = 0;
let pointTarget = null, pointScanT = 0, noAnchorT = 0;
let hintTimed = '', hintTimedT = 0;
function showHintTimed(t, d) { hintTimed = t; hintTimedT = d; }
function slowmo(d, s = 0.3) { slowT = d; timeScale = s; }
/* ---- Balancement (modèle inspiré des jeux Insomniac) ----
   - la toile visible s'accroche à un vrai bord d'immeuble devant, en haut et sur le côté ;
   - la physique, elle, utilise un pivot virtuel placé DANS l'axe de la course :
     on se balance vers l'avant, jamais tiré de travers vers la façade ;
   - le bas de l'arc reste au-dessus de la rue, sans rembobinage brutal ;
   - assistance : vitesse minimale le long de l'arc, qui monte quand on enchaîne ;
   - lâcher automatique en fin d'arc puis nouvelle toile tant que TOILE est maintenue. */
function swingDir() {
  const hs = flatLen(P.vel), d = V();
  if (inputMove.l > 0.15) d.copy(inputMove.w);
  else if (hs > 3) d.set(P.vel.x, 0, P.vel.z);
  else d.copy(camF);
  d.y = 0; return d.normalize();
}
function findAnchor() {
  const D = swingDir(), R = V(-D.z, 0, D.x);
  const hs = flatLen(P.vel);
  const A = clamp(12 + hs * 0.35, 12, 28), side = P.swingSide;
  // hauteur visée : plus haut quand on va vite, et la caméra compte (regarder vers le haut = toiles plus hautes, donc on monte)
  const H = 16 + clamp((hs - 26) * 0.35, 0, 9) + clamp((cam.pitch + 0.15) * 18, -5, 10) - clamp((P.pos.y - 70) * 0.15, 0, 5);
  const ideal = V(P.pos.x + D.x * A + R.x * side * 9, P.pos.y + H, P.pos.z + D.z * A + R.z * side * 9);
  const cand = [];
  forCells(P.pos.x - 80, P.pos.z - 80, P.pos.x + 80, P.pos.z + 80, ci => {
    for (const b of cells[ci]) {
      if (b.kind === 'ant') continue;
      const x = clamp(ideal.x, b.x0, b.x1), z = clamp(ideal.z, b.z0, b.z1);
      let y = clamp(ideal.y, b.y0, b.y1);
      if (x === ideal.x && z === ideal.z) y = b.y1; // l'idéal tombe dans l'immeuble : son toit
      const h = y - P.pos.y; if (h < 7) continue;
      const dx = x - P.pos.x, dz = z - P.pos.z;
      const ahead = dx * D.x + dz * D.z; if (ahead < 3) continue;
      const lat = dx * R.x + dz * R.z; if (Math.abs(lat) > 45) continue;
      if (Math.hypot(dx, h, dz) > 85) continue;
      cand.push({ c: V(x, y, z), s: Math.hypot(x - ideal.x, (y - ideal.y) * 0.7, z - ideal.z) + (lat * side < 0 ? 4 : 0) });
    }
  });
  cand.sort((a, b) => a.s - b.s);
  const eye = V(P.pos.x, P.pos.y + 1.6, P.pos.z);
  for (let k = 0; k < Math.min(6, cand.length); k++) if (losClear(eye, cand[k].c, 2.5)) return { att: cand[k].c, D };
  return null;
}
function startSwing(found) {
  const { att, D } = found;
  const R = V(-D.z, 0, D.x);
  const dx = att.x - P.pos.x, dz = att.z - P.pos.z;
  const h = att.y - P.pos.y;
  let ahead = clamp(dx * D.x + dz * D.z, 4, 38), lat = (dx * R.x + dz * R.z) * 0.12;
  const maxL = Math.max(h, att.y - 4.5);              // bas de l'arc au-dessus de la rue
  const dhMax = Math.sqrt(Math.max(9, maxL * maxL - h * h));
  const dh = Math.hypot(ahead, lat); if (dh > dhMax) { ahead *= dhMax / dh; lat *= dhMax / dh; }
  P.pivot = V(P.pos.x + D.x * ahead + R.x * lat, att.y, P.pos.z + D.z * ahead + R.z * lat);
  P.ropeLen = P.pivot.distanceTo(P.pos);
  P.state = 'swing'; P.anchor = att.clone(); P.swingD = D.clone(); P.wings = false; P.corner = null; P.swingT = 0; P.swingTurn = 0;
  P.swingSide = -P.swingSide;
  P.swingVar = (P.swingVar + 1 + ((Math.random() * 3) | 0)) % 4;           // une animation différente à chaque toile
  P.webHand = (dx * R.x + dz * R.z) > 0 ? 'R' : 'L';
  const r = _a.subVectors(P.pos, P.pivot).normalize();
  const t = _b.copy(D).addScaledVector(r, -D.dot(r)); if (t.lengthSq() > 1e-4) t.normalize();
  // l'élan est conservé : la vitesse de chute (plongeon) est redirigée le long de l'arc au lieu d'être perdue
  // Pas de changement de direction instantané à l'accroche (c'était la « marche » dans la courbe) :
  //  · la toile est élastique (voir ropeConstraint) : elle encaisse une chute en ~0,15 s au lieu d'un arrêt net ;
  //  · l'élan d'un plongeon est rendu le long de l'arc, mais progressivement (P.kick, appliqué dans swingMove).
  const vr = P.vel.dot(r), vt0 = Math.sqrt(Math.max(0, P.vel.lengthSq() - vr * vr));
  let kick = vr > 0 ? Math.sqrt(vt0 * vt0 + 0.8 * vr * vr) - vt0 : 0;
  if (vr > 25) { cam.shake = Math.max(cam.shake, 0.12); P.style += 5; }
  P.ropeMin = P.ropeLen * 0.65;
  // petit coup de toile au départ (lui aussi réparti sur ~0,25 s) : la toile « tire » vers l'avant
  const vt = P.vel.dot(t), vmin = 14 + Math.min(P.chain, 6) * 1.5;
  if (vt + kick < vmin) kick += (vmin - vt - kick) * TUNE.kick;
  P.kick = kick;
  P.diving = false; P.lastPh = -1; P.chainSwing = false;
  sfx('thwip'); rumble(0.05, 0.35, 70);
}
function swingPhase() { // >0 : devant le pivot (fin d'arc), <0 : derrière
  return ((P.pos.x - P.pivot.x) * P.swingD.x + (P.pos.z - P.pivot.z) * P.swingD.z) / P.ropeLen;
}
function endSwing(jump, auto) {
  if (P.state !== 'swing') return;
  const ph = clamp(swingPhase(), -1, 1), D = P.swingD;
  P.state = 'air'; P.anchor = null; P.pivot = null; P.corner = null; P.airTime = 0;
  P.swingCD = jump ? 0.3 : 0.14;
  P.chain = Math.min(P.chain + 1, 8);
  if (jump) {
    const k = clamp(ph, 0, 1);
    const perfect = ph > 0.4 && P.vel.y > 0;
    const sp = P.vel.length();
    // comme sur PS5 : l'élan devient de la hauteur. La montée gagnée suit la vitesse (énergie de l'arc)
    // et l'endroit où l'on lâche : tôt dans la descente = petit bond, en fin d'arc = grand bond.
    // (la hauteur de départ compte : plus on est parti haut, plus on va vite en bas, donc plus on remonte)
    const boost = (TUNE.relBase + TUNE.relSpeed * sp) * (0.5 + 0.7 * k) + (perfect ? 2 + clamp(sp - 24, 0, 30) * 0.12 : 0);
    P.vel.y = Math.max(P.vel.y, 0) + boost;
    P.vel.addScaledVector(D, 3 + 0.06 * sp * (1 - 0.5 * k) + (perfect ? 2 : 0));
    if (perfect) { pop('LÂCHER PARFAIT', '#9fe8ff'); P.style += 20; rumble(0.35, 0.6, 90); }
    P.relType = perfect || Math.random() < 0.4 ? 'flip' : 'cork'; P.relDur = P.relT = perfect ? 0.62 : 0.5; P.relDir = Math.random() < 0.5 ? 1 : -1;
    sfx('whoosh');
  } else if (auto) { P.vel.y += 1 + 0.04 * P.vel.length(); P.vel.addScaledVector(D, 2); P.relType = 'tuck'; P.relDur = P.relT = 0.4; }
}
function rotY(v, da) { const c = Math.cos(da), s = Math.sin(da), x = v.x, z = v.z; v.x = x * c + z * s; v.z = z * c - x * s; return v; }
// force qui écarte des façades (comme dans le jeu d'origine), sauf si on fonce dedans
function repelWalls(dt) {
  const hs = flatLen(P.vel);
  forCells(P.pos.x - 6, P.pos.z - 6, P.pos.x + 6, P.pos.z + 6, ci => {
    for (const b of cells[ci]) {
      if (b.kind !== 'bld' || P.pos.y > b.y1 - 0.5) continue;
      const cx = clamp(P.pos.x, b.x0, b.x1), cz = clamp(P.pos.z, b.z0, b.z1);
      const dx = P.pos.x - cx, dz = P.pos.z - cz, d = Math.hypot(dx, dz);
      if (d < 0.01 || d > 5.5) continue;
      const nx = dx / d, nz = dz / d;
      const into = -(P.vel.x * nx + P.vel.z * nz);
      if (into > 0.6 * hs || -(inputMove.w.x * nx + inputMove.w.z * nz) > 0.6) continue; // on fonce dedans : course sur le mur
      const f = 24 * (1 - d / 5.5) * dt;
      P.vel.x += nx * f; P.vel.z += nz * f;
      if (into > 0) { P.vel.x += nx * into * Math.min(1, 5 * dt); P.vel.z += nz * into * Math.min(1, 5 * dt); }
    }
  });
}
function tryWall(res, pv = P.vel) {
  if (!res.wall || P.wallCD > 0) return false;
  if (res.wallB.kind === 'ant' || res.wallB.y1 - P.pos.y < 1.2) return false;
  const into = -(inputMove.w.x * res.wall.x + inputMove.w.z * res.wall.z);
  const velInto = -(pv.x * res.wall.x + pv.z * res.wall.z);
  if (held.swing || into > 0.4 || velInto > 6 || P.state === 'swing' || (pv.length() > 14 && velInto > 1.5)) {
    const spd = pv.length(), tan = V(-res.wall.z, 0, res.wall.x);
    P.wallUp = clamp(Math.max(pv.y, 0) + spd * 0.55, 0, 34);
    P.wallSide = pv.dot(tan) * 0.6;
    P.state = 'wall'; P.wallN = res.wall; P.wallB = res.wallB; P.anchor = null; P.pivot = null; P.wings = false; P.diving = false; P.chain = 0;
    P.vel.set(0, 0, 0);
    return true;
  }
  return false;
}
const inputMove = { w: V(), l: 0 };
function updatePlayer(dt, inp) {
  P.prev.copy(P.pos);
  inputMove.w.set(0, 0, 0).addScaledVector(camF, inp.mz).addScaledVector(camR, inp.mx);
  inputMove.l = inputMove.w.length(); inputMove.mx = inp.mx; inputMove.mz = inp.mz;
  for (const k of ['swingCD', 'zipCD', 'wallCD', 'iframe', 'dodgeCD', 'atkCD', 'hurtT', 'perchT', 'trickT', 'parryCD', 'relT', 'landT', 'wallBoostCD', 'rollT']) P[k] = Math.max(0, P[k] - dt);
  P.cds = P.cds.map(c => Math.max(0, c - dt));
  if (P.surgeT > 0) P.surgeT -= dt;
  if (P.camoT > 0) { P.camoT -= dt; if (P.camoT <= 0) { setHeroLook(); pop('VISIBLE', '#8fd3ff'); } }
  else P.camo = Math.min(1, P.camo + dt / 14);
  P.comboT -= dt; if (P.comboT <= 0) P.combo = 0;
  P.webRegen += dt; if (P.webRegen > 1.3 && P.webAmmo < 5) { P.webAmmo++; P.webRegen = 0; }
  if (P.dead > 0) { P.dead -= dt; P.vel.multiplyScalar(0.9); if (P.dead <= 0) respawn(); return; }

  /* ---- actions de traversée ---- */
  // Point d'ancrage (E) · au sol sans cible : maintenir = lance-pierre (comme L2 + saut)
  if (pressed.point && P.state !== 'zip') {
    if (pointTarget) {
      if (P.state === 'swing') endSwing(false);
      P.state = 'zip'; P.zip = { from: P.pos.clone(), to: pointTarget.p.clone(), t: 0, dur: Math.max(0.2, P.pos.distanceTo(pointTarget.p) / 60), b: pointTarget.b };
      P.launchQ = false; P.wings = false; P.diving = false; sfx('thwip');
    } else if ((P.state === 'ground' || P.state === 'wall') && P.slingT < 0) { P.slingT = 0; P.jumpHold = -1; }
    else showHintTimed('Aucun point d\'ancrage visé (cercle blanc)', 1);
  }
  if (pressed.sling && (P.state === 'ground' || P.state === 'wall') && P.slingT < 0) { P.slingT = 0; P.jumpHold = -1; }
  if (P.slingT >= 0) {
    P.slingT += dt;
    if (P.state === 'ground' || P.state === 'wall') P.vel.set(0, P.state === 'wall' ? 0 : P.vel.y, 0);
    if (!(held.point || held.sling) || (P.state !== 'ground' && P.state !== 'wall')) {
      const ch = clamp(P.slingT / 1.0, 0.2, 1);
      const dir = camDir(_a).clone(); if (dir.y < 0.3) { dir.y = 0.3; dir.normalize(); }
      P.vel.copy(dir).multiplyScalar(26 + 40 * ch);
      if (P.state === 'wall') P.vel.addScaledVector(P.wallN, 6);
      P.state = 'air'; P.wallCD = 0.4; P.slingT = -1; P.swingCD = 0.45; P.airTime = 0;
      pop(ch > 0.95 ? 'LANCE-PIERRE MAX' : 'LANCE-PIERRE', '#fff'); sfx('whoosh'); sfx('thwip'); rumble(0.6, 0.5, 140);
      P.relType = 'flip'; P.relDur = P.relT = 0.7;
      return;
    }
  }
  // Ailes (en l'air)
  if (pressed.wings && (P.state === 'air' || P.state === 'swing')) {
    if (P.wings) { P.wings = false; sfx('whoosh'); }
    else if (P.pos.y - heightAt(P.pos.x, P.pos.z, P.pos.y) < 6) showHintTimed('Trop bas pour les ailes : prends de la hauteur', 1.2);
    else {
      if (P.state === 'swing') endSwing(false);
      const hs = flatLen(P.vel);
      P.wings = true; P.diving = false; sfx('whoosh'); pop('AILES', '#ddd'); rumble(0.1, 0.4, 120);
      P.wYaw = hs > 3 ? Math.atan2(P.vel.x, P.vel.z) : cam.yaw;
      P.wPitch = clamp(Math.atan2(P.vel.y, Math.max(hs, 1)), -0.8, 0.3);
      P.wSpeed = clamp(P.vel.length() * 0.95, 24, 80); P.wBank = 0; P.wTurn = 0;
    }
  }
  // Plongeon (un appui, comme L3)
  if (pressed.dive && (P.state === 'air' || P.state === 'swing')) {
    if (P.state === 'swing') endSwing(false);
    P.wings = false; P.diving = !P.diving; if (P.diving) sfx('whoosh');
  }

  switch (P.state) {
    case 'ground': groundMove(dt); break;
    case 'air': airMove(dt); break;
    case 'swing': swingMove(dt); break;
    case 'wall': wallMove(dt); break;
    case 'zip': zipMove(dt); break;
  }
  if (P.state === 'zip' || P.state === 'wall') return;
  // intégration par sous-pas + collisions
  const sp = P.vel.length();
  const steps = Math.max(1, Math.ceil(sp * dt / 0.7), P.state === 'swing' ? Math.ceil(dt * 120) : 1);
  let res = null; const sdt = dt / steps;
  let landed = false, wallRes = null, carHit = null;
  // debout sur une voiture : elle nous emporte
  if (P.state === 'ground' && P.onCar) { P.pos.x += P.onCar.vx * dt; P.pos.z += P.onCar.vz * dt; }
  P.onCar = null;
  const preVel = P.vel.clone();
  for (let s = 0; s < steps; s++) {
    const py = P.pos.y;
    P.pos.addScaledVector(P.vel, sdt);
    if (P.state === 'swing') ropeConstraint(sdt);
    res = collideBody(P.pos, P.vel, py);
    collideCars(P.pos, P.vel, py, res);
    if (res.car) P.onCar = res.car;
    if (res.carHit) carHit = res.carHit;
    if (res.landed) { landed = true; P.ground = res.ground; }
    if (res.wall) wallRes = res;
    if (res.water) break;
  }
  if (res.water) { pop('À L\'EAU !', '#8fd3ff'); respawnNear(); return; }
  if (carHit) {
    // en courant vite : saut automatique par-dessus le capot (parkour) · une voiture qui arrive nous bouscule
    const hs = flatLen(preVel), into = -(preVel.x * carHit.nx + preVel.z * carHit.nz);
    if (P.state === 'ground' && hs > 6 && into > 3) { P.vel.x = preVel.x; P.vel.z = preVel.z; P.vel.y = 7.5; P.state = 'air'; P.coyote = 0; P.relType = 'tuck'; P.relDur = P.relT = 0.4; }
    else if (Math.abs(carHit.push) > 4 && P.state === 'ground' && clock - (P.carBumpT || -9) > 0.6) { P.carBumpT = clock; P.vel.y = 5; P.state = 'air'; cam.shake = Math.max(cam.shake, 0.15); rumble(0.5, 0.3, 90); sfx('hit'); }
  }
  if (P.slam && landed) slamLand();
  if (landed) {
    if (P.state !== 'ground') {
      if (P.state === 'swing') { P.anchor = null; P.pivot = null; }
      P.chain = 0;
      const impact = preVel.y, hsl = flatLen(preVel);
      P.state = 'ground'; P.wings = false; P.diving = false; P.coyote = 0.12;
      if (impact < -26 && hsl < 12) { P.landHard = true; P.landDur = P.landT = 0.5; P.vel.x *= 0.2; P.vel.z *= 0.2; cam.shake = Math.max(cam.shake, 0.3); rumble(0.8, 0.7, 160); sfx('big'); }
      else if (hsl > 13) { P.rollDur = P.rollT = 0.5; P.landT = 0; rumble(0.25, 0.3, 80); sfx('whoosh'); }   // à pleine vitesse : roulade qui absorbe l'élan
      else if (impact < -9) { P.landHard = false; P.landDur = P.landT = 0.24; rumble(0.2, 0.3, 60); }
      if (P.airTime > 1.2) cam.shake = Math.max(cam.shake, 0.15);
    }
    P.coyote = 0.12; P.airTime = 0;
  } else if (P.state === 'ground') {
    P.coyote -= dt; if (P.coyote <= 0) P.state = 'air';
  }
  if (wallRes && (P.state === 'air' || P.state === 'swing' || P.state === 'ground')) {
    if (tryWall(wallRes, preVel)) { if (P.wings) P.wings = false; }
  }
  if (P.state === 'air') P.airTime += dt;
}
function respawnNear() {
  let best = null, bd = 1e9;
  for (const b of roofs) { const d = Math.hypot((b.x0 + b.x1) / 2 - P.pos.x, (b.z0 + b.z1) / 2 - P.pos.z); if (d < bd) { bd = d; best = b; } }
  P.pos.set(best.x0 + 2, best.y1 + 0.5, best.z0 + 2); P.vel.set(0, 0, 0); P.state = 'air'; P.wings = false;
}
function ropeConstraint(sdt) {
  const d = _c.subVectors(P.pos, P.pivot); const L = d.length();
  if (L < 1e-3) return;
  d.divideScalar(L);
  const vr = P.vel.dot(d);
  // toile toujours tendue : si on se rapproche du pivot, elle se raccourcit avec nous
  // (sinon : chute libre, puis la toile se tend d'un coup → cassure dans la trajectoire)
  if (L < P.ropeLen && L > (P.ropeMin || 0) && vr < 0) P.ropeLen = L;
  if (L > P.ropeLen) {
    // toile élastique (ressort amorti, ~0,15 s) au lieu d'une barre rigide : la courbe reste lisse
    const ex = L - P.ropeLen;
    if (ex > 2.5) {
      P.pos.copy(P.pivot).addScaledVector(d, P.ropeLen + 2.5);
      if (vr > 0) P.vel.addScaledVector(d, -vr);
    } else P.vel.addScaledVector(d, -(TUNE.ropeK * ex * sdt + Math.min(1, TUNE.ropeC * sdt) * vr));
  }
}
function groundMove(dt) {
  P.perchIdle = flatLen(P.vel) < 0.8 && inputMove.l < 0.1 ? P.perchIdle + dt : 0;
  if (P.landT > 0 && P.landHard) { P.vel.x *= 0.85; P.vel.z *= 0.85; P.vel.y -= G * dt; return; }
  if (P.rollT > 0) {
    // roulade : l'élan est absorbé en une demi-seconde (plus de glissade), la direction suit le stick
    const hs = flatLen(P.vel), target = held.swing ? 21 : 11;
    if (hs > target) { const k = Math.max(target, hs - 60 * dt) / hs; P.vel.x *= k; P.vel.z *= k; }
    if (inputMove.l > 0.2 && hs > 1) rotY(P.vel, clamp(angDiff(Math.atan2(P.vel.x, P.vel.z), Math.atan2(inputMove.w.x, inputMove.w.z)), -3 * dt, 3 * dt));
    P.vel.y -= G * dt;
    if (pressed.jump) {                       // ✕ pendant la roulade : on repart aussitôt (récupération rapide)
      P.rollT = 0; P.vel.y = 15; P.state = 'air'; P.coyote = 0; P.relType = 'flip'; P.relDur = P.relT = 0.55; sfx('whoosh');
    }
    return;
  }
  const sprint = held.swing;
  const max = sprint ? 21 : 10.5;
  const tx = inputMove.w.x * max, tz = inputMove.w.z * max;
  const acc = (inputMove.l > 0.1 ? 70 : 45) * dt;
  const over = flatLen(P.vel) > max + 1;
  P.vel.x = moveToward(P.vel.x, tx, acc * (over ? 0.8 : 1));
  P.vel.z = moveToward(P.vel.z, tz, acc * (over ? 0.8 : 1));
  P.vel.y -= G * dt;
  // saut (chargé si maintenu) / lancement depuis un point d'ancrage
  if (pressed.jump) {
    if (P.perchT > 0) { pointLaunch(P.perchT > 0.2); return; }
    if (held.swing) P.jumpHold = 0;                                   // R2 + ✕ maintenu : saut chargé
    else { P.vel.y = 11.5; P.state = 'air'; P.jumpHold = -1; P.coyote = 0; return; }   // ✕ seul : saut immédiat
  }
  if (P.jumpHold >= 0) {
    P.jumpHold += dt;
    if (!held.jump || P.jumpHold > 0.45) {
      const ch = clamp((P.jumpHold - 0.12) / 0.33, 0, 1);
      P.vel.y = 11.5 + ch * 11; P.state = 'air'; P.jumpHold = -1; P.coyote = 0;
      if (ch > 0.9) { pop('SAUT CHARGÉ', '#fff'); sfx('whoosh'); }
    }
  }
}
function pointLaunch(perfect) {
  const f = _a.copy(camF);
  P.vel.set(f.x * (perfect ? 26 : 20), perfect ? 26 : 20, f.z * (perfect ? 26 : 20));
  P.state = 'air'; P.perchT = 0; P.swingCD = 0.35; P.jumpHold = -1;
  pop(perfect ? 'LANCEMENT PARFAIT' : 'LANCEMENT', '#9fe8ff'); sfx('whoosh'); rumble(0.3, 0.5, 90);
  P.relType = 'flip'; P.relDur = P.relT = 0.7;
  if (perfect) P.style += 15;
}
function airMove(dt) {
  // AILES — pensées pour être faciles et flottantes, comme dans le jeu PS5 :
  //  · stick gauche/droite = on vire directement (courbe douce au centre, vif en butée) ; l'inclinaison n'est que visuelle ;
  //  · stick vers le haut = remonter doucement (on perd un peu de vitesse), vers le bas = piquer (on en gagne) — option « style avion » pour inverser ;
  //  · plage de tangage limitée, pas de décrochage brutal : en dessous de ~18 m/s le nez redescend tout seul ;
  //  · on descend lentement (≈3 m/s) à vitesse de croisière (≈28 m/s) : on garde le contrôle longtemps ;
  //  · courants d'air = on est aspiré, guidé et accéléré le long du tube ; colonnes = air ascendant ; ricochet sur l'eau.
  if (P.wings) {
    const sx = inputMove.l > 0.1 ? inputMove.mx : 0;
    let sz = inputMove.l > 0.1 ? inputMove.mz : 0; if (!invWings) sz = -sz;   // par défaut : pousser = monter
    let s = P.wSpeed;
    const tt = clock;
    const gustR = (Math.sin(tt * 1.3) * 0.6 + Math.sin(tt * 2.9 + 1.3) * 0.4), gustP = (Math.sin(tt * 1.9 + 0.7) * 0.6 + Math.sin(tt * 3.7 + 0.2) * 0.4);
    // virage : vitesse de lacet directe, lissée pour ne pas être sec
    const ex = Math.sign(sx) * (0.35 * Math.abs(sx) + 0.65 * sx * sx);
    const maxRate = 1.55 + clamp((40 - s) / 40, 0, 0.5);
    P.wTurn += (-ex * maxRate - P.wTurn) * Math.min(1, dt * 7);
    let tunnelK = 0;
    // courants d'air : capture large, on est guidé le long du tube
    for (const tn of tunnels) {
      const ap = _b.subVectors(P.pos, tn.a); const t = ap.dot(tn.dir);
      if (t < -6 || t > tn.len + 6) continue;
      const cp = _c.copy(tn.a).addScaledVector(tn.dir, clamp(t, 0, tn.len)), d = cp.distanceTo(P.pos);
      if (d < 14) {
        const k = clamp(1.25 - d / 14, 0, 1);
        const ty = Math.atan2(tn.dir.x, tn.dir.z);
        if (Math.cos(angDiff(P.wYaw, ty)) > 0.2) {               // seulement si on va à peu près dans le sens du courant
          tunnelK = Math.max(tunnelK, k);
          s += (62 - s) * Math.min(1, dt * 1.6 * k);
          P.wYaw += angDiff(P.wYaw, ty) * Math.min(1, dt * 4 * k);
          P.wPitch += (Math.asin(clamp(tn.dir.y, -1, 1)) - P.wPitch) * Math.min(1, dt * 3 * k);
          P.pos.lerp(cp, Math.min(1, dt * 2.2 * k));
          if (Math.random() < dt * 2) showHintTimed('Courant d\'air !', 1); rumble(0.05, 0.25 * k, 60);
        }
      }
    }
    P.wYaw += P.wTurn * dt * (1 - tunnelK * 0.6);
    P.wBank += (-P.wTurn / 1.6 * 0.85 + gustR * 0.03 - P.wBank) * Math.min(1, dt * 6);
    // tangage
    let pt = sz > 0 ? -0.07 - sz * 0.83 : -0.07 - sz * 0.32;            // −0.9 (piqué) … +0.25 (remontée)
    if (s < 20) pt = Math.min(pt, -0.07 - (20 - s) * 0.05);              // trop lent : le nez retombe tout doucement
    P.wPitch += (pt - P.wPitch) * Math.min(1, dt * 3.2 * (1 - tunnelK * 0.8)) + gustP * 0.12 * dt;
    // vitesse : on gagne en piquant, on en perd un peu en remontant, on revient vers ~28 m/s à plat
    const sp = Math.sin(P.wPitch);
    s += (sp < 0 ? -24 * sp : -15 * sp) * dt - 0.0021 * s * s * dt - Math.abs(P.wTurn) * 0.8 * dt;
    if (tunnelK <= 0 && s < 26 && P.wPitch > -0.15 && P.wPitch < 0.05) s += (26 - s) * dt * 0.5;   // croisière douce
    let lift = 0;
    for (const u of updrafts) { const d = Math.hypot(P.pos.x - u.x, P.pos.z - u.z); if (d < u.r + 4 && P.pos.y < u.top) { lift = 22 * clamp(1 - (d - u.r) / 4, 0, 1); if (Math.random() < dt * 2) showHintTimed('Courant ascendant !', 1); } }
    s = clamp(s, 14, 80); P.wSpeed = s;
    const sink = 1.3 + 3 * clamp((24 - s) / 10, 0, 1);
    const cpi = Math.cos(P.wPitch);
    P.vel.set(Math.sin(P.wYaw) * cpi * s, sp * s - sink * (1 - tunnelK) + gustP * 0.5 + lift, Math.cos(P.wYaw) * cpi * s);
    // au ras de l'eau avec de la vitesse : ricochet au lieu de plonger
    const overWater = Math.abs(P.pos.x) > EDGE || Math.abs(P.pos.z) > EDGE;
    if (overWater && P.pos.y < 1.2 && s > 24) { P.pos.y = 1.2; P.vel.y = Math.max(P.vel.y, 2); P.wPitch = Math.max(P.wPitch, 0.0); P.wSpeed *= 1 - 0.25 * dt; if (Math.random() < dt * 8) sparks(P.pos.clone(), '#cfeeff', 3, 4); }
    // en frôlant une façade on est dévié le long du mur au lieu de s'y coller (pardonnant)
    repelWalls(dt); P.wYaw += angDiff(P.wYaw, Math.atan2(P.vel.x, P.vel.z));
    if (P.wDodge && P.wDodge.t > 0) {               // ○ en vol : écart sur le côté (sans changer de cap), qui s'amortit
      const k = P.wDodge.t / 0.32, rx = -Math.cos(P.wYaw), rz = Math.sin(P.wYaw);
      P.pos.x += rx * P.wDodge.side * 22 * k * dt; P.pos.z += rz * P.wDodge.side * 22 * k * dt; P.wBank = -P.wDodge.side * 0.9 * k; P.wDodge.t -= dt;
    }
    if (held.swing && P.swingCD <= 0) P.wings = false;           // R2 : on referme et on repart en toile
    else if (pressed.jump) P.wings = false;                      // ✕ : tire-toile
    else return;
  }
  // gravité plus douce au sommet (temps suspendu), plongeon = forte accélération
  const apex = Math.abs(P.vel.y) < 5 ? 0.7 : 1;
  const g = P.diving ? G * 2.4 : G * apex;
  P.vel.y -= g * dt;
  P.vel.y = Math.max(P.vel.y, P.diving ? -90 : -55);
  if (P.diving) { const D = swingDir(); P.vel.x += D.x * 10 * dt; P.vel.z += D.z * 10 * dt; }
  // contrôle aérien : on oriente l'élan, on n'accélère pas (pas de « vol »)
  const hs = flatLen(P.vel);
  if (inputMove.l > 0.1) {
    if (hs < 9) { P.vel.x += inputMove.w.x * 12 * dt; P.vel.z += inputMove.w.z * 12 * dt; }
    else {
      const want = Math.atan2(inputMove.w.x, inputMove.w.z), cur = Math.atan2(P.vel.x, P.vel.z);
      const da = clamp(angDiff(cur, want), -1.9 * dt, 1.9 * dt);
      rotY(P.vel, da);
    }
  }
  repelWalls(dt);
  // tire-toile (saut en l'air) : petit élan vers l'avant
  if (pressed.jump && P.zipCD <= 0) {
    const D = swingDir();
    const fw = Math.max(hs, 20) + 7;
    P.vel.set(D.x * fw, Math.max(P.vel.y, 0) + 5, D.z * fw);
    P.zipCD = 0.6; P.diving = false; P.airTime = 0;
    setLine(webLine2, P.pos.clone().add(V(0, 1.6, 0)), P.pos.clone().addScaledVector(D, 28).add(V(0, 6, 0))); webFlash = 0.12;
    P.relType = 'zip'; P.relDur = P.relT = 0.4;
    sfx('thwip'); rumble(0.1, 0.4, 60);
  }
  // TOILE maintenue : nouvelle toile dès qu'on redescend (ou après un court vol)
  if (held.swing && P.swingCD <= 0 && P.slingT < 0 && (P.vel.y < 4 || P.airTime > 0.8 || (P.chainSwing && P.airTime > 0.12))) {   // on se raccroche vers le sommet du saut (toile tendue, pas de chute puis à-coup)
    const a = findAnchor();
    if (a) { startSwing(a); return; }
    noAnchorT += dt;
    if (noAnchorT > 0.6) showHintTimed('Rien où accrocher ici : descends vers les immeubles ou déploie les ailes (' + L('wings') + ')', 1.2);
  } else noAnchorT = 0;
}
/* Virage autour d'un coin d'immeuble : en tournant fort près d'une intersection, la toile se
   prend sur l'arête et on tourne autour en gardant toute sa vitesse (comme dans les jeux PS5). */
function tryCorner(dA, want) {
  const D = P.swingD, R = V(-D.z, 0, D.x), sgn = Math.sign(dA);
  let best = null, bd = 1e9;
  forCells(P.pos.x - 26, P.pos.z - 26, P.pos.x + 26, P.pos.z + 26, ci => {
    for (const b of cells[ci]) {
      if (b.kind !== 'bld' || b.y1 < P.pos.y + 3 || b.y0 > P.pos.y) continue;
      for (const [cx, cz] of [[b.x0, b.z0], [b.x0, b.z1], [b.x1, b.z0], [b.x1, b.z1]]) {
        const rx = cx - P.pos.x, rz = cz - P.pos.z;
        const ahead = rx * D.x + rz * D.z, lat = rx * R.x + rz * R.z;
        if (ahead < -6 || ahead > 22 || lat * sgn > 0 || Math.abs(lat) < 2.5 || Math.abs(lat) > 20) continue;
        // le coin doit dépasser vers la rue (l'immeuble est à l'intérieur du virage)
        const ix = (cx === b.x0 ? 1 : -1), iz = (cz === b.z0 ? 1 : -1);
        if ((ix * R.x + iz * R.z) * -sgn < 0.3 || (ix * D.x + iz * D.z) > 0.3) continue;
        const d = Math.hypot(rx, rz); if (d < bd) { bd = d; best = V(cx, Math.min(b.y1 - 1, P.pos.y + 6), cz); }
      }
    }
  });
  if (!best || !losClear(_c.set(P.pos.x, P.pos.y + 1.4, P.pos.z), best, 1.5)) return false;
  P.corner = { c: best, sign: sgn, want, turned: 0 };
  P.anchor = best; P.webHand = sgn > 0 ? 'L' : 'R';
  sfx('thwip'); rumble(0.15, 0.45, 90);
  return true;
}
function cornerMove(dt) {
  const c = P.corner, hs = Math.max(flatLen(P.vel), 20);
  const rx = P.pos.x - c.c.x, rz = P.pos.z - c.c.z, r = Math.max(3, Math.hypot(rx, rz));
  const ux = rx / r, uz = rz / r;
  const tx = uz * c.sign, tz = -ux * c.sign;                      // tangente du cercle autour du coin
  P.vel.x = tx * hs; P.vel.z = tz * hs; P.vel.y += (0.5 - P.vel.y) * Math.min(1, dt * 4);
  P.pivot = V(c.c.x, P.pos.y + 0.6, c.c.z); P.ropeLen = Math.max(3, r - 2.5 * dt);
  c.turned += hs / r * dt;
  P.swingD.set(tx, 0, tz);
  const heading = Math.atan2(tx, tz);
  if (!held.swing) { endSwing(false); return; }
  if (Math.abs(angDiff(heading, c.want)) < 0.14 || c.turned > 2.0 || pressed.jump) {
    P.corner = null; P.vel.x += tx * 4; P.vel.z += tz * 4;      // petite relance en sortie de virage
    if (pressed.jump) { endSwing(true); return; }
    const a = findAnchor();
    if (a) startSwing(a); else endSwing(false, true);
  }
}
function swingMove(dt) {
  P.swingT += dt;
  if (P.corner) { cornerMove(dt); return; }
  const D = P.swingD, R = _d.set(-D.z, 0, D.x);
  // gravité continue (pas de saut de valeur au bas de l'arc) : un peu plus forte en descente, un peu plus douce en remontée
  P.vel.y -= (TUNE.swingG - 5 * Math.tanh(P.vel.y / 8)) * dt;
  // virage serré près d'un coin : on tourne autour de l'arête
  if (inputMove.l > 0.5 && P.swingT > 0.1 && flatLen(P.vel) > 14) {
    const want = Math.atan2(inputMove.w.x, inputMove.w.z), dA = angDiff(Math.atan2(D.x, D.z), want);
    if (Math.abs(dA) > 0.95 && tryCorner(dA, want)) return;
  }
  // virage : le stick fait tourner l'axe du balancement (et l'élan avec)
  if (inputMove.l > 0.15) {
    const want = Math.atan2(inputMove.w.x, inputMove.w.z), cur = Math.atan2(D.x, D.z);
    let da = clamp(angDiff(cur, want), -1.35 * dt, 1.35 * dt);
    // une même toile ne fait tourner que d'environ 70° : au-delà, c'est la toile suivante qui prend le relais
    // (sinon on tournerait sur soi-même avec la toile en main et elle s'enroulerait autour du corps)
    da = clamp(da, -1.2 - P.swingTurn, 1.2 - P.swingTurn); P.swingTurn += da;
    if (da) {
      rotY(D, da); rotY(P.vel, da);
      const off = _a.subVectors(P.pivot, P.pos); rotY(off, da); P.pivot.copy(P.pos).add(off);
      const offA = _a.subVectors(P.anchor, P.pos); rotY(offA, da); P.anchor = P.anchor.clone ? P.anchor.copy(P.pos).add(offA) : P.anchor;   // le point d'accroche suit (reste du même côté)
      R.set(-D.z, 0, D.x);
    }
  }
  // la toile reste dans la main du côté du point d'accroche : elle ne croise jamais le corps
  { const ax = P.anchor.x - P.pos.x, az = P.anchor.z - P.pos.z, latR = -(ax * Math.cos(P.yaw) - az * Math.sin(P.yaw));
    if (Math.abs(latR) > 2.5 && (latR > 0 ? 'R' : 'L') !== P.webHand) P.webHand = latR > 0 ? 'R' : 'L'; }
  // le pivot reste dans l'axe de la course (pas d'attraction latérale)
  const lat = (P.pivot.x - P.pos.x) * R.x + (P.pivot.z - P.pos.z) * R.z;
  P.pivot.x -= R.x * lat * Math.min(1, TUNE.pivotRecenter * dt); P.pivot.z -= R.z * lat * Math.min(1, TUNE.pivotRecenter * dt);
  const vl = P.vel.x * R.x + P.vel.z * R.z;
  P.vel.x -= R.x * vl * Math.min(1, 3.5 * dt); P.vel.z -= R.z * vl * Math.min(1, 3.5 * dt);
  // assistance : vitesse minimale le long de l'arc (augmente quand on enchaîne)
  const r = _a.subVectors(P.pos, P.pivot).normalize();
  const t = _b.copy(D).addScaledVector(r, -D.dot(r));
  if (t.lengthSq() > 1e-4) {
    t.normalize();
    // l'assistance ne pousse que dans la descente et au bas de l'arc : en remontée, c'est l'élan seul qui monte
    const vt = P.vel.dot(t), vmin = TUNE.assistMin + Math.min(P.chain, 6) * 1.8, ka = clamp((0.35 - t.y) / 0.35, 0, 1);
    if (vt < vmin) P.vel.addScaledVector(t, (vmin - vt) * Math.min(1, 3 * dt) * ka);
    P.vel.addScaledVector(t, 5 * dt * ka);
    if (P.kick > 0) { const k = Math.min(P.kick, P.kick * 8 * dt + 0.5); P.vel.addScaledVector(t, k); P.kick -= k; }
  }
  const sp = P.vel.length(), cap = TUNE.speedCap + Math.min(P.chain, 6) * 2;
  if (sp > cap) P.vel.multiplyScalar(1 - Math.min(1, (sp - cap) / sp * 2 * dt));
  repelWalls(dt);
  // assistance : on ne racle jamais la rue
  // (progressivement : la toile se raccourcit en douceur au lieu de nous remonter d'un coup)
  { const lim = P.pivot.y - 2.2; if (P.ropeLen > lim) P.ropeLen = Math.max(3, P.ropeLen - Math.min(P.ropeLen - lim, 14 * dt)); }
  if (pressed.jump) { endSwing(true); return; }
  if (!held.swing) { endSwing(false); return; }
  const ph = swingPhase();
  if (P.lastPh < 0 && ph >= 0 && sp > 24) { sfx('whoosh'); rumble(0.25, 0.2, 80); }   // bas de l'arc
  P.lastPh = ph;
  // fin d'arc automatique : en regardant vers le haut, on laisse l'arc monter plus loin (on gagne de la hauteur)
  const phMax = 0.64 + clamp((cam.pitch + 0.1) * 0.7, -0.1, 0.28);
  // (on ne lâche plus juste après le bas de l'arc : seulement si l'arc est vraiment fini ou qu'on retombe en arrière)
  if ((ph > phMax && P.vel.y > 0) || (ph > 0.1 && P.vel.y < -1.5) || (P.swingT > 0.5 && sp < 11) || P.pos.y > P.pivot.y + 0.5 || P.swingT > 3) { endSwing(false, true); return; }
}
function wallMove(dt) {
  const n = P.wallN, b = P.wallB;
  // pendant que la caméra tourne autour d'un coin, on lit le stick comme si elle avait déjà fini de tourner
  const camF = cam.turn ? rotY(_w1.copy(camFw), cam.turn) : camFw;
  const iw = cam.turn ? rotY(_w2.copy(inputMove.w), cam.turn) : inputMove.w;
  const tan = V(-n.z, 0, n.x);
  const camRw = cam.turn ? rotY(_w3.copy(camR), cam.turn) : camR;
  const fwdInto = -(camF.x * n.x + camF.z * n.z);
  // stick relatif à l'écran : face au mur, haut = monter, côtés = longer la façade ;
  // caméra dans l'axe du mur, haut = avancer le long du mur
  let mx = inputMove.l > 0.1 ? inputMove.mx : 0, mz = inputMove.l > 0.1 ? inputMove.mz : 0;
  const cfT = camF.dot(tan), crT = camRw.dot(tan), aT = Math.min(1, Math.abs(cfT) * 1.2);
  let wUp = mz * (1 - aT), wSide = mz * cfT * aT / Math.max(0.01, Math.abs(cfT)) + mx * crT;
  const wl = Math.hypot(wUp, wSide); if (wl > 1) { wUp /= wl; wSide /= wl; }
  // stick seul = on rampe à plat (araignée, lent) · R2 maintenu = on court dans la direction du stick (vers le haut si on ne le touche pas)
  const run = held.swing;
  let vUp, vSide;
  if (run) {
    if (wl < 0.2) { vUp = TUNE.wallRun; vSide = 0; }
    else { const k = 1 / Math.max(wl, 0.01); vUp = wUp * k * TUNE.wallRun; vSide = wSide * k * TUNE.wallRun * 0.83; }
  } else { vUp = wUp * 6.5; vSide = wSide * 5.5; }
  // l'élan de l'arrivée se transforme en course verticale qui s'essouffle
  if (P.wallUp > 0) { vUp = Math.max(vUp, P.wallUp); P.wallUp = Math.max(0, P.wallUp - 16 * dt); }
  if (Math.abs(P.wallSide) > 0.5) { vSide += P.wallSide; P.wallSide = moveToward(P.wallSide, 0, 14 * dt); }
  P.vel.set(tan.x * vSide, vUp, tan.z * vSide);
  P.pos.addScaledVector(P.vel, dt);
  // rester collé à la face
  if (n.x < 0) P.pos.x = b.x0 - PR; else if (n.x > 0) P.pos.x = b.x1 + PR;
  if (n.z < 0) P.pos.z = b.z0 - PR; else if (n.z > 0) P.pos.z = b.z1 + PR;
  // hors de la face (coin) -> chute
  const along = n.x !== 0 ? P.pos.z : P.pos.x;
  const lo = n.x !== 0 ? b.z0 : b.x0, hi = n.x !== 0 ? b.z1 : b.x1;
  if (along < lo - 0.05 || along > hi + 0.05) {
    const out = along > hi ? 1 : -1;
    // la façade continue sur l'immeuble collé à côté : on y passe sans rien faire
    const nb = bldAt(P.pos.x - n.x * (PR + 0.3), P.pos.y, P.pos.z - n.z * (PR + 0.3), b);
    if (nb) { P.wallB = nb; return; }
    const ex = n.x !== 0 ? V(0, 0, out) : V(out, 0, 0);          // normale de la face d'à côté
    const wrap = run ? held.dodge : inputMove.l > 0.2;
    if (wrap && !bldAt(P.pos.x + (n.x !== 0 ? 0 : out) * 0.6, P.pos.y, P.pos.z + (n.z !== 0 ? 0 : out) * 0.6, b) && P.pos.y > 0.5) {
      const cx = n.x !== 0 ? (n.x > 0 ? b.x1 : b.x0) : (out > 0 ? b.x1 : b.x0);
      const cz = n.z !== 0 ? (n.z > 0 ? b.z1 : b.z0) : (out > 0 ? b.z1 : b.z0);
      const sp = Math.abs(vSide);
      P.pos.x = cx + ex.x * PR - n.x * 0.3; P.pos.z = cz + ex.z * PR - n.z * 0.3;
      const tan2 = V(-ex.z, 0, ex.x);
      P.wallSide = run ? Math.sign(-(n.x * tan2.x + n.z * tan2.z)) * Math.max(sp, 8) : 0;   // l'élan continue sur la nouvelle face
      cam.turn = (cam.turn || 0) + angDiff(Math.atan2(-n.x, -n.z), Math.atan2(-ex.x, -ex.z));                 // la caméra tourne avec nous
      P.wallN = ex; if (run) sfx('whoosh');
      return;
    }
    // pas de virage : on s'arrête au bord
    if (n.x !== 0) P.pos.z = clamp(P.pos.z, b.z0, b.z1); else P.pos.x = clamp(P.pos.x, b.x0, b.x1);
    P.wallSide = 0;
  }
  if (P.pos.y >= b.y1 - 0.15 && vUp > 0 && !(run || P.wallUp > 0.5)) { // sommet en rampant : on se hisse sur le toit
    P.pos.y = b.y1 + 0.2; P.pos.addScaledVector(n, -1.0); P.vel.set(-n.x * 2.5, 2, -n.z * 2.5);
    P.state = 'air'; P.wallCD = 0.4; P.wallUp = 0; return;
  }
  if (P.pos.y >= b.y1 - 0.15 && vUp > 0) { // sommet en courant : rétablissement avec élan
    P.pos.y = b.y1 + 0.3; P.pos.addScaledVector(n, -1.2);
    P.vel.set(-n.x * 7, 9 + (held.swing ? 5 : 0) + vUp * 0.35, -n.z * 7); P.wallUp = 0;
    P.state = 'air'; P.wallCD = 0.3; sfx('whoosh'); P.relType = 'flip'; P.relDur = P.relT = 0.55; return;
  }
  if (P.pos.y <= 0) { P.pos.y = 0; P.state = 'ground'; P.wallCD = 0.4; return; }
  const awayV = V(n.x, 0, n.z);
  const wantsOff = camF.dot(awayV) > 0.2;
  // ✕ en course murale = élan (« wall run boost ») ; ✕ en rampant = on saute du mur
  const running = run || P.wallUp > 0.5 || Math.abs(P.wallSide) > 4;
  // ✕ en course murale (comme dans le tuto) : on s'élance du mur dans le sens de la course, avec un élan en plus,
  // et si R2 est toujours maintenu la toile suivante part aussitôt (on enchaîne sur un balancement)
  if (pressed.jump && running) {
    const sideways = Math.abs(vSide) > 3 && Math.abs(vSide) > vUp * 0.6;
    if (wantsOff) { const h = _w1.set(camF.x, 0, camF.z).normalize(); P.vel.set(h.x * 18, 9, h.z * 18); }
    else if (sideways) { const sp = Math.max(Math.abs(vSide), 14) + 6, sg = Math.sign(vSide); P.vel.set(tan.x * sg * sp + n.x * 9, 9, tan.z * sg * sp + n.z * 9); }
    else P.vel.set(n.x * 13, Math.max(vUp * 0.6, 11), n.z * 13);
    P.state = 'air'; P.wallCD = 0.35; P.airTime = 0; P.wallUp = 0; P.wallSide = 0;
    P.chainSwing = held.swing; P.swingCD = Math.min(P.swingCD, 0.12);
    P.relType = 'flip'; P.relDur = P.relT = 0.5; sfx('whoosh'); rumble(0.2, 0.4, 70); return;
  }
  if (pressed.jump) {
    const f = camF; const away = awayV;
    const d = f.dot(away) > 0.2 ? f : away;
    P.vel.set(d.x * 13, 11, d.z * 13).addScaledVector(away, 4);
    P.state = 'air'; P.wallCD = 0.35; sfx('whoosh'); return;
  }
  if (pressed.dodge && !run) { P.state = 'air'; P.wallCD = 0.5; P.vel.copy(n).multiplyScalar(3); return; }   // ○ en rampant : se décrocher
  if (held.swing && fwdInto < -0.5 && P.swingCD <= 0) { // dos au mur + TOILE -> repartir en balancement
    P.pos.addScaledVector(n, 0.6); const a = findAnchor();
    if (a) { P.wallCD = 0.4; P.vel.set(n.x * 8, 4, n.z * 8); startSwing(a); } else P.pos.addScaledVector(n, -0.6);
  }
  P.yaw = Math.atan2(-n.x, -n.z);
}
function zipMove(dt) {
  const z = P.zip; z.t += dt / z.dur;
  if (pressed.jump) P.launchQ = true;
  const t = Math.min(1, z.t);
  P.pos.lerpVectors(z.from, z.to, t); P.pos.y += Math.sin(t * Math.PI) * 1.5;
  P.vel.subVectors(z.to, z.from).divideScalar(z.dur);
  if (t >= 1) {
    P.pos.copy(z.to); P.vel.set(0, 0, 0); P.state = 'ground'; P.coyote = 0.2; P.perchT = P.zipKill ? 0 : 0.45; P.zip = null;
    if (P.launchQ && !P.zipKill) pointLaunch(true);
  }
}
function slamLand() {
  P.slam = false; ring(P.pos, 6, '#ffffff'); cam.shake = 0.4; sfx('big');
  for (const e of enemies) if (!e.dead && e.pos.distanceTo(P.pos) < 5.5) hitEnemy(e, 22, { knock: 9, stun: 1, slam: true });
}

/* ================= Combat du joueur ================= */
function updateCombat(dt) {
  if (P.dead > 0) return;
  const inAir = P.state === 'air';
  const dirV = inputMove.l > 0.1 ? inputMove.w : camF;
  // Neutralisation discrète
  let stealthT = null, perchT2 = null;
  for (const e of enemies) {
    if (e.dead || e.aware) continue;
    const d = e.pos.distanceTo(P.pos);
    _a.subVectors(P.pos, e.pos);
    const behind = (_a.x * Math.sin(e.yaw) + _a.z * Math.cos(e.yaw)) < 0;
    if (d < 3 && (behind || P.camoT > 0 || P.pos.y > e.pos.y + 1.5)) stealthT = e;
    else if (P.state === 'ground' && P.pos.y - e.pos.y > 4 && flatLen(_a) < 26 && d < 32) {
      const toE = _b.subVectors(e.pos, P.pos).normalize(); camDir(_c);
      if (toE.dot(_c) > 0.85) perchT2 = e;
    }
  }
  if (stealthT) showHint('[' + L('atk') + '] Neutralisation discrète');
  else if (perchT2) showHint('[' + L('atk') + '] Neutralisation depuis le perchoir');

  // Attaque : frappe à l'appui, maintien = projection / écrasement
  const target = pickTarget(inAir ? 9 : 11, dirV);
  if (pressed.attack) {
    P.atkHold = 0;
    if (P.atkCD <= 0) {
      if (stealthT) { lungeTo(stealthT); stealthT.hp = 0; defeat(stealthT, 'NEUTRALISÉ'); sparks(stealthT.pos.clone().setY(stealthT.pos.y + 1), '#9fe8ff', 12, 8); sfx('big'); gainXP(20); P.atkCD = 0.5; P.atkHold = -1; }
      else if (perchT2 && !target) {
        P.zip = { from: P.pos.clone(), to: perchT2.pos.clone(), t: 0, dur: Math.max(0.25, P.pos.distanceTo(perchT2.pos) / 55) };
        P.state = 'zip'; P.launchQ = false; P.zipKill = perchT2; sfx('thwip'); P.atkHold = -1;
      }
      else if (target) {
        lungeTo(target);
        P.atkCD = 0.22;
        const fin = P.combo > 0 && (P.combo + 1) % 5 === 0;
        hitEnemy(target, fin ? 20 : 11, { knock: fin ? 9 : 0, stun: fin ? 1 : 0.4 });
        punchAnim = 0.18; punchSide = -punchSide;
        if (inAir) { P.vel.y = Math.max(P.vel.y, 1.6); P.vel.x *= 0.3; P.vel.z *= 0.3; }
      } else if (inAir && P.trickT <= 0 && !P.wings) airTrick(); // figure aérienne
    }
  }
  if (P.atkHold >= 0) {
    P.atkHold += dt;
    if (!held.attack) P.atkHold = -1;
    else if (P.atkHold > 0.32) {
      P.atkHold = -1;
      if (inAir && !P.slam && !nearestEnemy(P.pos, 14)) P.trickChain = true;
      else if (inAir && !P.slam) { P.slam = true; P.wings = false; P.vel.set(0, -42, 0); pop('ÉCRASEMENT', '#fff'); sfx('whoosh'); }
      else if (!inAir && target && target.pos.distanceTo(P.pos) < 4 && target.type !== 'costaud') { // projection
        lungeTo(target);
        hitEnemy(target, 10, { launch: 15 });
        if (target.air) { P.vel.y = 15.5; P.state = 'air'; P.coyote = 0; pop('PROJECTION', '#fff'); }
      }
    }
  }
  // Toile : tir (R1 / R) — maintenir = frappe-toile · △ près d'un ennemi = frappe-toile directe
  if (pressed.strike) { const t2 = pickTarget(32, camF); if (t2) webStrike(t2); else showHintTimed('Aucune cible pour la frappe-toile', 1); }
  if (pressed.web) P.webHold = 0;
  if (P.webHold >= 0) {
    P.webHold += dt;
    const t2 = pickTarget(32, camF);
    if (P.webHold > 0.3 && held.web) {
      P.webHold = -1;
      if (t2) webStrike(t2);
    } else if (!held.web) {
      P.webHold = -1;
      if (t2 && P.webAmmo > 0) {
        P.webAmmo--; sfx('thwip');
        shoot(P.pos.clone().add(V(0, 1.4, 0)), t2, () => { webEnemy(t2, 1); t2.stun = Math.max(t2.stun, 0.4); });
      } else if (!t2) showHintTimed('Aucune cible pour la toile', 1);
      else showHintTimed('Cartouches de toile vides — elles se rechargent', 1.2);
    }
  }
  // figures enchaînées tant que la touche de frappe est maintenue en l'air
  if (P.trickChain) { if (!held.attack || !inAir || P.wings) P.trickChain = false; else if (P.trickT <= 0) airTrick(); }
  // Esquive
  if (pressed.dodge && P.dodgeCD <= 0 && P.state !== 'zip' && P.state !== 'wall') {
    let threat = null;
    for (const e of enemies) if (!e.dead && e.state === 'windup' && e.t < 0.38 && e.pos.distanceTo(P.pos) < (e.d.atk === 'gun' ? 50 : 6)) threat = e;
    const dir = inputMove.l > 0.1 ? inputMove.w.clone() : (threat ? _a.subVectors(P.pos, threat.pos).setY(0).normalize().clone() : camF.clone().negate());
    if (P.wings) { const side = inputMove.l > 0.1 ? (inputMove.mx >= 0 ? 1 : -1) : P.dodgeSide2 = -(P.dodgeSide2 || 1); P.wDodge = { side, t: 0.32 }; }
    else { P.vel.x = dir.x * 15; P.vel.z = dir.z * 15; if (P.state === 'ground') P.vel.y = 3; }
    P.iframe = 0.42; P.dodgeCD = 0.32; P.dodgeT = 0.3; P.dodgeSide = dir.dot(camR) > 0 ? -1 : 1; sfx('whoosh');
    if (P.state === 'swing') endSwing(false);
    if (threat) {
      slowmo(0.7, 0.3); pop('ESQUIVE PARFAITE', '#9fe8ff');
      P.focus = Math.min(3, P.focus + 0.3); if (P.hero === 1) P.bio = Math.min(4, P.bio + 0.3);
      if (threat.type === 'costaud') { threat.stun = 2.2; threat.state = 'idle'; showHintTimed('Le costaud est épuisé : frappe-le !', 2); }
    }
  }
  // Parade
  if (pressed.parry && P.parryCD <= 0) {
    let best = null;
    for (const e of enemies) if (!e.dead && e.state === 'windup' && e.t < 0.45 && e.pos.distanceTo(P.pos) < 4.5 * e.scale) best = e;
    if (best && best.d.atk === 'y') {
      best.state = 'idle'; best.stun = 2.4; best.cd = 2.5; releaseToken(best);
      best.vel.copy(_a.subVectors(best.pos, P.pos).setY(0).normalize().multiplyScalar(5));
      slowmo(0.45, 0.35); pop('PARADE', '#ffd23f'); sfx('parry'); sparks(best.pos.clone().setY(best.pos.y + 1.3), '#ffd23f', 12, 9);
      P.focus = Math.min(3, P.focus + 0.5);
    } else if (best) { pop('IMPARABLE : ESQUIVE !', '#ff5a4a'); P.parryCD = 0.6; }
    else { P.parryCD = 0.45; }
  }
  // Concentration : soin / coup final
  if (pressed.heal) {
    if (P.focus >= 1 && P.hp < P.maxHp) { P.focus -= 1; P.hp = Math.min(P.maxHp, P.hp + 45); pop('SOIN', '#7dff9a'); sfx('pickup'); }
    else showHintTimed(P.focus < 1 ? 'Concentration insuffisante' : 'Santé déjà pleine', 1);
  }
  if (pressed.finisher) {
    const t3 = pickTarget(11, dirV);
    const cost = t3 && t3.type === 'costaud' ? 2 : 1;
    if (t3 && P.focus >= cost) {
      P.focus -= cost; lungeTo(t3); slowmo(0.8, 0.25); cam.shake = 0.5;
      t3.hp = 0; defeat(t3, 'COUP FINAL'); sparks(t3.pos.clone().setY(t3.pos.y + 1.2), HEROES[P.hero].accent, 20, 12); sfx('big');
      t3.vel.set(0, 10, 0).addScaledVector(_a.subVectors(t3.pos, P.pos).setY(0).normalize(), 12); t3.air = true;
    } else showHintTimed(t3 ? 'Concentration insuffisante' : 'Aucune cible', 1);
  }
  // Pouvoirs
  for (let k = 0; k < 4; k++) if (pressed['p' + (k + 1)]) usePower(k, dirV);
  if (pressed.switch) {
    P.hero = 1 - P.hero; if (P.camoT > 0) P.camoT = 0; setHeroLook(); buildPowerUI();
    pop(HEROES[P.hero].name.toUpperCase(), HEROES[P.hero].accent); sparks(P.pos.clone().setY(P.pos.y + 1), HEROES[P.hero].accent, 14, 6);
  }
}
let punchAnim = 0, punchSide = 1, webFlash = 0;
const TRICKS = [['SALTO', 0], ['TOUPIE', 1], ['ROUE', 2], ['VRILLE', 3]];
function airTrick() {
  // le stick choisit la figure : avant = salto, côtés = roue, arrière = vrille, rien = toupie
  let k = 1;
  if (inputMove.l > 0.3) { const f = inputMove.mz, sd = Math.abs(inputMove.mx); k = sd > Math.abs(f) ? 2 : f > 0 ? 0 : 3; }
  const pts = Math.round(10 + Math.min(40, P.airTime * 6));
  P.trickT = 0.55; P.trickKind = TRICKS[k][1]; P.style += pts;
  pop(TRICKS[k][0] + ' +' + pts, '#ffd23f'); gainXP(3); sfx('whoosh');
}
function webStrike(t2) {
  setLine(webLine2, P.pos.clone().add(V(0, 1.5, 0)), t2.pos.clone().add(V(0, 1.2, 0))); webFlash = 0.2;
  const dd = _a.subVectors(t2.pos, P.pos).setY(0).normalize();
  P.pos.copy(t2.pos).addScaledVector(dd, -1.3); P.pos.y = Math.max(P.pos.y, t2.pos.y);
  P.vel.set(0, 3, 0); if (P.state === 'swing') endSwing(false); P.state = 'air';
  hitEnemy(t2, 22, { knock: 12, breakShield: true, stun: 1 }); pop('FRAPPE-TOILE', '#fff'); sfx('thwip'); rumble(0.5, 0.4, 90);
  punchAnim = 0.18; P.yaw = Math.atan2(dd.x, dd.z);
}
function lungeTo(e) {
  const d = _d.subVectors(e.pos, P.pos); const L = flatLen(d);
  if (L > 1.6 && L < 14) {
    d.y = 0; d.normalize();
    // déplacement rapide vers la cible (sans traverser les murs : collision ensuite)
    P.pos.x = e.pos.x - d.x * 1.4; P.pos.z = e.pos.z - d.z * 1.4;
    if (Math.abs(e.pos.y - P.pos.y) < 6) P.pos.y = Math.max(P.pos.y, e.pos.y);
    collideBody(P.pos, P.vel, P.pos.y + 0.5);
  }
  P.yaw = Math.atan2(e.pos.x - P.pos.x, e.pos.z - P.pos.z);
  if (P.state === 'swing') endSwing(false);
}
function usePower(k, dirV) {
  const pos = P.pos;
  const near = r => enemies.filter(e => !e.dead && e.pos.distanceTo(pos) < r);
  if (P.hero === 0) {
    if (k < 3 && P.cds[k] > 0) { showHintTimed('Pouvoir en recharge', 0.8); return; }
    if (k === 0) { // Vrilles
      P.cds[0] = POWERS[0][0].cd;
      for (let a = 0; a < 10; a++) { const ang = a / 10 * Math.PI * 2; fxLine([pos.clone().setY(pos.y + 1.2), pos.clone().add(V(Math.cos(ang) * 6, rnd(0, 3), Math.sin(ang) * 6))], '#2a0a0a', 0.35); }
      ring(pos, 6.5, '#8b1a1a'); cam.shake = 0.3; sfx('big');
      near(6.5).forEach(e => hitEnemy(e, 30, { launch: 13, breakShield: true, power: true, color: '#c0262b' }));
      pop('VRILLES', '#e8443a');
    } else if (k === 1) { // Toile-bombe
      P.cds[1] = POWERS[0][1].cd;
      const t = pickTarget(25, dirV); const c = t ? t.pos.clone() : pos.clone().addScaledVector(dirV, 6);
      ring(c, 7, '#ffffff', 0.6); sparks(c.clone().setY(c.y + 1), '#fff', 20, 10); sfx('thwip');
      enemies.filter(e => !e.dead && e.pos.distanceTo(c) < 7).forEach(e => { webEnemy(e, 3); e.stun = Math.max(e.stun, 1); });
      pop('TOILE-BOMBE', '#fff');
    } else if (k === 2) { // Fouet
      P.cds[2] = POWERS[0][2].cd;
      near(16).forEach(e => {
        fxLine([pos.clone().setY(pos.y + 1.3), e.pos.clone().setY(e.pos.y + 1.2)], '#2a0a0a', 0.3);
        _a.subVectors(pos, e.pos).setY(0).normalize(); e.vel.x = _a.x * 14; e.vel.z = _a.z * 14; e.air = true; e.vel.y = 5;
        hitEnemy(e, 15, { breakShield: true, power: true, stun: 1.2 });
      });
      pop('FOUET', '#e8443a'); sfx('whoosh');
    } else { // Déferlement
      if (P.surge < 1) { showHintTimed('Jauge de déferlement pas encore pleine', 1.2); return; }
      P.surge = 0; P.surgeT = 9; slowmo(0.5, 0.3); ring(pos, 9, '#c0262b', 0.7); cam.shake = 0.5; sfx('big');
      near(8).forEach(e => hitEnemy(e, 25, { knock: 12, power: true, breakShield: true, color: '#c0262b' }));
      pop('DÉFERLEMENT !', '#ff3b2f');
    }
  } else {
    if (k < 3 && P.bio < 1) { showHintTimed('Bio-électricité insuffisante : frappe ou esquive pour la remplir', 1.4); return; }
    if (k === 0) { // Coup de foudre
      const t = pickTarget(13, dirV); if (!t) { showHintTimed('Aucune cible', 0.8); return; }
      P.bio -= 1; lungeTo(t);
      bolt(pos.clone().setY(pos.y + 1.3), t.pos.clone().setY(t.pos.y + 1.2));
      hitEnemy(t, 40, { stun: 2.2, breakShield: true, power: true, color: '#fff36a', knock: 6 });
      enemies.filter(e => e !== t && !e.dead && e.pos.distanceTo(t.pos) < 7).slice(0, 2).forEach(e => { bolt(t.pos.clone().setY(t.pos.y + 1.2), e.pos.clone().setY(e.pos.y + 1.2)); hitEnemy(e, 15, { stun: 1.5, power: true, color: '#fff36a' }); });
      pop('COUP DE FOUDRE', '#ffd23f'); sfx('zap');
    } else if (k === 1) { // Bond électrique
      P.bio -= 1; P.vel.y = 16; P.state = 'air';
      ring(pos, 5.5, '#fff36a'); sfx('zap');
      near(5.5).forEach(e => { bolt(pos.clone().setY(pos.y + 0.5), e.pos.clone().setY(e.pos.y + 1)); if (e.type === 'costaud') hitEnemy(e, 25, { power: true, stun: 1.5 }); else hitEnemy(e, 18, { launch: 15, power: true, color: '#fff36a', breakShield: true }); });
      pop('BOND ÉLECTRIQUE', '#ffd23f');
    } else if (k === 2) { // Onde de choc
      P.bio -= 1;
      if (P.state === 'air') { P.vel.set(0, -50, 0); P.slam = true; }
      const r = P.state === 'air' ? 9 : 7;
      ring(pos, r, '#fff36a', 0.6); cam.shake = 0.45; sfx('zap'); sfx('big');
      near(r).forEach(e => { bolt(pos.clone().setY(pos.y + 0.3), e.pos.clone().setY(e.pos.y + 1)); hitEnemy(e, 30, { knock: 11, power: true, breakShield: true, color: '#fff36a', stun: 1.2 }); });
      pop('ONDE DE CHOC', '#ffd23f');
    } else { // Camouflage
      if (P.camoT > 0) { P.camoT = 0; setHeroLook(); return; }
      if (P.camo < 1) { showHintTimed('Camouflage en recharge', 1); return; }
      P.camo = 0; P.camoT = 8; setHeroLook(); sfx('zap');
      for (const e of enemies) if (!e.dead && e.aware) { e.state = 'idle'; releaseToken(e); if (e.laser) { scene.remove(e.laser); e.laser = null; } }
      pop('CAMOUFLAGE', '#8fd3ff');
      showHintTimed('Invisible : les ennemis te perdent — frappe de dos pour neutraliser', 2.5);
      for (const e of enemies) if (!e.dead) { e.aware = false; e.sus = 0; }
    }
  }
}

/* ================= Animation du héros =================
   Poses procédurales mélangées en douceur (comme les fondus d'animation des jeux Insomniac) :
   chaque état donne une pose cible, la pose affichée la rejoint progressivement.
   Les saltos / vrilles s'ajoutent par-dessus sans lissage. Tout passe par des
   angles d'articulations : un vrai modèle 3D riggé pourra reprendre les mêmes valeurs. */
let animT = 0, runPh = 0, prevYaw = 0, bank = 0;
const _qa = new T.Quaternion(), _mb = new T.Matrix4(), _w1 = V(), _w2 = V(), _w3 = V();
const POSE_KEYS = ['figX', 'figZ', 'figY', 'figH', 'bodyX', 'bodyY', 'bodyZ', 'headX', 'aLx', 'aLy', 'aLz', 'fL', 'aRx', 'aRy', 'aRz', 'fR', 'lLx', 'lLz', 'kL', 'lRx', 'lRz', 'kR'];
const pose = {}, tp = {};
for (const k of POSE_KEYS) pose[k] = tp[k] = 0;
const smooth = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const bell = (x, c, w) => smooth(1 - Math.abs(x - c) / w);
const _hw = [V(), V(), V(), V(), V(), V()];
function basePose() {
  for (const k of POSE_KEYS) tp[k] = 0;
  tp.fL = tp.fR = -0.2; tp.kL = tp.kR = 0.08; tp.aLz = -0.08; tp.aRz = 0.08;
}
function webHandPos(out) {
  const hd = P.webHand === 'L' ? hero.handL : hero.handR;
  return hd.getWorldPosition(out);
}
function animateHero(dt) {
  const h = hero, s = P.state;
  animT += dt;
  hero.root.position.copy(P.pos);
  const sp = flatLen(P.vel);
  if (s === 'ground' || s === 'air') { if (sp > 1.5 && P.trickT <= 0) P.yaw += angDiff(P.yaw, Math.atan2(P.vel.x, P.vel.z)) * Math.min(1, dt * 12); }
  if (s === 'swing') P.yaw += angDiff(P.yaw, Math.atan2(P.swingD.x, P.swingD.z)) * Math.min(1, dt * 10);
  if (s === 'zip' && P.zip) { const d = _a.subVectors(P.zip.to, P.zip.from); if (flatLen(d) > 1) P.yaw += angDiff(P.yaw, Math.atan2(d.x, d.z)) * Math.min(1, dt * 14); }
  if (P.wings) P.yaw += angDiff(P.yaw, Math.atan2(P.vel.x, P.vel.z)) * Math.min(1, dt * 8);
  // inclinaison dans les virages (vitesse de rotation)
  const yawRate = dt > 0 ? angDiff(prevYaw, P.yaw) / dt : 0; prevYaw = P.yaw;
  bank = lerp(bank, clamp(-yawRate * 0.22, -0.7, 0.7) * clamp(sp / 20, 0, 1), Math.min(1, dt * 6));
  // orientation du corps entier : normale (lacet) ou pieds sur la façade pendant la course murale
  const wallRun = s === 'wall' && P.wallN && (held.swing || P.wallUp > 0.5 || Math.abs(P.wallSide) > 4);
  if (wallRun) {
    const up = _w1.copy(P.wallN), fwd = _w2.copy(P.vel);
    fwd.addScaledVector(up, -fwd.dot(up)); if (fwd.lengthSq() < 1) fwd.set(0, 1, 0); fwd.normalize();
    const x = _w3.crossVectors(up, fwd).normalize();
    _mb.makeBasis(x, up, fwd); _qa.setFromRotationMatrix(_mb);
    hero.root.position.addScaledVector(P.wallN, -0.4);
  } else if (s === 'wall' && P.wallN) {
    const n = P.wallN, d = _w2.copy(P.vel);
    d.addScaledVector(n, -d.dot(n)); const still = d.lengthSq() < 0.5; if (still) { if (P.crawlD && P.crawlD.y < -0.3) d.set(-n.z, 0, n.x); else d.copy(UP); } d.normalize();
    P.crawlD = (P.crawlD || V(0, 1, 0)).lerp(d, Math.min(1, dt * (still ? 1.2 : 6))).normalize();   // à l'arrêt, on se remet tête en haut
    const zf = _w1.copy(n).negate(), x = _w3.crossVectors(P.crawlD, zf).normalize();
    _mb.makeBasis(x, P.crawlD, zf); _qa.setFromRotationMatrix(_mb);
    hero.root.position.addScaledVector(n, -0.15).addScaledVector(P.crawlD, -1.25);
  } else _qa.setFromAxisAngle(UP, P.yaw);
  hero.root.quaternion.slerp(_qa, 1 - Math.exp(-(s === 'ground' ? 20 : 11) * dt));
  basePose();
  let rate = 14, fx = 0, fy = 0, fz = 0;
  const vy = P.vel.y;

  if (s === 'ground') {
    rate = 16;
    if (P.rollT > 0) {                      // roulade avant
      const k = smooth(1 - P.rollT / P.rollDur);
      fx = k * Math.PI * 2;
      tp.figH = -0.45 * bell(k, 0.5, 0.7); tp.bodyX = 1.0; tp.headX = 0.6;
      tp.lLx = tp.lRx = -1.6; tp.kL = tp.kR = 2.2; tp.aLx = tp.aRx = -0.9; tp.fL = tp.fR = -1.5;
      rate = 30;
    } else if (P.landT > 0) {                      // réception
      const k = smooth(P.landT / P.landDur);
      if (P.landHard) {                       // réception « super-héros » : genou à terre, poing au sol
        tp.figH = -0.55 * k; tp.figX = 0.45 * k; tp.bodyX = 0.35 * k;
        tp.lLx = -1.45 * k; tp.kL = 2.1 * k; tp.lRx = 0.35 * k; tp.kR = 1.9 * k;
        tp.aRx = -0.25 * k; tp.aRz = 0.15; tp.fR = -0.05; tp.aLx = 0.7 * k; tp.aLz = -1.0 * k; tp.fL = -0.3;
        tp.headX = -0.45 * k;
      } else {
        tp.figH = -0.3 * k; tp.figX = 0.25 * k; tp.lLx = tp.lRx = -0.7 * k; tp.kL = tp.kR = 1.3 * k;
        tp.aLz = -0.7 * k; tp.aRz = 0.7 * k; tp.aLx = tp.aRx = -0.3 * k; tp.headX = -0.2 * k;
      }
      rate = 30;
    } else if (P.jumpHold >= 0 || P.slingT >= 0) {   // saut chargé / lance-pierre
      const c = P.slingT >= 0 ? clamp(P.slingT, 0, 1) : clamp(P.jumpHold / 0.45, 0, 1);
      tp.figH = -0.25 - 0.3 * c; tp.lLx = tp.lRx = -0.8 - 0.4 * c; tp.kL = tp.kR = 1.4 + 0.7 * c; tp.figX = 0.35;
      if (P.slingT >= 0) { tp.figX = -0.25 * c; tp.aLx = tp.aRx = -2.1; tp.fL = tp.fR = -0.15; tp.aLz = -0.25; tp.aRz = 0.25; tp.headX = 0.2; fx = Math.sin(animT * 60) * 0.02 * c; }
      else { tp.aLx = tp.aRx = 0.5; tp.fL = tp.fR = -0.4; tp.bodyX = 0.3; }
      rate = 18;
    } else if (sp < 0.8) {
      const onRoof = P.ground && P.ground !== 'ground' && P.ground !== 'car';
      const br = Math.sin(animT * 2.1);
      if (onRoof && P.perchIdle > 0.6) {        // accroupi façon araignée sur les toits
        tp.figH = -0.5; tp.figX = 0.55; tp.lLx = -1.3; tp.lRx = -1.0; tp.lLz = -0.35; tp.lRz = 0.35; tp.kL = 2.0; tp.kR = 1.8;
        tp.aLx = -0.6; tp.aRx = -0.3; tp.aLz = -0.35; tp.aRz = 0.2; tp.fL = -0.4; tp.fR = -0.6; tp.headX = -0.5 + br * 0.03;
        tp.bodyX = 0.15 + br * 0.02;
      } else {
        tp.bodyX = 0.03 + br * 0.015; tp.aLz = -0.13 - br * 0.02; tp.aRz = 0.13 + br * 0.02; tp.fL = tp.fR = -0.3;
        tp.lLz = -0.05; tp.lRz = 0.05; tp.headX = br * 0.02;
      }
      rate = 6;
    } else {                                  // course
      const sprint = held.swing && sp > 12;
      const f = clamp(0.5 + sp / 14, 0.55, 1.35);         // même en marchant, les jambes font de vrais pas
      runPh += dt * Math.PI * 2 * Math.max(sp, 1.6) / (2.0 + sp * 0.16);   // une foulée par ~3-5 m : les pieds suivent le sol
      const sn = Math.sin(runPh), cs = Math.cos(runPh);
      tp.lLx = sn * 0.95 * f; tp.lRx = -sn * 0.95 * f;
      tp.kL = 0.15 + Math.max(0, -cs) * 1.5 * f; tp.kR = 0.15 + Math.max(0, cs) * 1.5 * f;
      tp.aLx = -sn * 0.85 * f; tp.aRx = sn * 0.85 * f; tp.fL = tp.fR = sprint ? -1.6 : -1.15;
      tp.aLz = -0.12; tp.aRz = 0.12;
      tp.figX = (sprint ? 0.32 : 0.12) * f; tp.bodyY = sn * 0.18 * f; tp.figZ = bank * 0.8;
      tp.figH = Math.abs(cs) * 0.07 * f - 0.05; tp.headX = -tp.figX * 0.6;
      if (sprint) { tp.aLx = 0.55 - sn * 0.4; tp.aRx = 0.55 + sn * 0.4; tp.fL = tp.fR = -0.5; } // bras en arrière (sprint parkour)
      rate = 22;
    }
  } else if (s === 'swing' && P.pivot) {
    // le corps entier s'aligne sur la corde
    const rp = _a.subVectors(P.pivot, P.pos);
    const fwd = rp.x * Math.sin(P.yaw) + rp.z * Math.cos(P.yaw);
    const lat = rp.x * Math.cos(P.yaw) - rp.z * Math.sin(P.yaw);
    tp.figX = clamp(Math.atan2(fwd, rp.y), -1.25, 1.25);
    tp.figZ = clamp(-Math.atan2(lat, rp.y) * 0.5, -0.5, 0.5) + bank * 0.6;
    tp.headX = -tp.figX * 0.55;
    const ph = swingPhase();                    // -0.8 (derrière) … +0.6 (fin d'arc)
    const dn = smooth((-ph - 0.05) / 0.5), bot = bell(ph, 0, 0.45), up = smooth((ph - 0.05) / 0.45);
    // bras de la toile : tendu le long de la corde
    const W = P.webHand === 'L', side = W ? -1 : 1;
    const wa = W ? 'aL' : 'aR', fa = W ? 'aR' : 'aL';
    tp[wa + 'x'] = -Math.PI + 0.12; tp[wa + 'z'] = side * 0.12; tp[W ? 'fL' : 'fR'] = -0.05;
    // bras libre : en arrière à la descente, vers l'avant (prêt pour la toile suivante) en fin d'arc
    tp[fa + 'x'] = 0.5 * dn - 0.3 * bot - 1.5 * up; tp[fa + 'z'] = -side * (0.9 - 0.4 * up); tp[W ? 'fR' : 'fL'] = -0.4 - 0.6 * bot;
    const v = P.swingVar;
    if (v === 0) {        // classique : jambes en arrière, groupées en bas, tendues devant en fin d'arc
      tp.lLx = 0.35 * dn - 1.1 * bot - 1.25 * up; tp.kL = 0.5 * dn + 1.6 * bot + 0.25 * up;
      tp.lRx = 0.15 * dn - 0.5 * bot - 0.85 * up; tp.kR = 0.25 * dn + 1.1 * bot + 0.5 * up;
    } else if (v === 1) { // deux mains sur la toile, jambes en ciseaux
      tp[fa + 'x'] = -2.85; tp[fa + 'z'] = side * 0.25; tp[W ? 'fR' : 'fL'] = -0.35;
      tp.lLx = -0.9 * bot - 1.3 * up + 0.5 * dn; tp.kL = 0.3 + 0.8 * bot;
      tp.lRx = 0.6 * bot - 0.4 * up + 0.2 * dn; tp.kR = 0.9 * bot + 0.6 * up;
    } else if (v === 2) { // boulet : genoux contre la poitrine au bas de l'arc
      tp.lLx = tp.lRx = 0.2 * dn - 1.7 * bot - 1.0 * up; tp.kL = tp.kR = 0.4 * dn + 2.3 * bot + 0.9 * up;
      tp[fa + 'x'] = -1.0 * bot - 1.4 * up; tp[W ? 'fR' : 'fL'] = -1.7 * bot - 0.3;
    } else {              // superman : corps à l'horizontale, jambes serrées en arrière
      tp.figX += 0.25 * (dn + bot);
      tp.lLx = tp.lRx = 0.3 * (dn + bot) - 0.9 * up; tp.kL = tp.kR = 0.1 + 0.6 * up; tp.lLz = -0.06; tp.lRz = 0.06;
      tp[fa + 'x'] = -1.7 * (dn + bot) - 1.4 * up; tp[W ? 'fR' : 'fL'] = -0.1;
    }
    rate = 11;
  } else if (s === 'wall' && P.wallN) {
    const mv = P.vel.length();
    if (wallRun) {                             // course sur la façade : comme une course au sol, pieds sur le mur
      runPh += dt * Math.PI * 2 * mv / (2.6 + mv * 0.12);
      const sn = Math.sin(runPh), cs = Math.cos(runPh), f = clamp(mv / 9, 0.4, 1.3);
      tp.lLx = sn * 0.95 * f; tp.lRx = -sn * 0.95 * f;
      tp.kL = 0.15 + Math.max(0, -cs) * 1.5 * f; tp.kR = 0.15 + Math.max(0, cs) * 1.5 * f;
      tp.aLx = 0.5 - sn * 0.4; tp.aRx = 0.5 + sn * 0.4; tp.fL = tp.fR = -0.6; tp.aLz = -0.2; tp.aRz = 0.2;
      tp.figX = 0.3; tp.headX = -0.3; tp.figH = Math.abs(cs) * 0.06 - 0.04;
      rate = 20;
    } else {                                   // à plat contre le mur, à quatre pattes (araignée)
      if (mv > 0.5) runPh += dt * Math.PI * 2 * mv / 2.2;
      const sn = Math.sin(runPh), cs = Math.cos(runPh), m = mv > 0.5 ? 1 : 0;
      tp.headX = -1.05;
      tp.aLx = -2.35 + sn * 0.55 * m; tp.aRx = -2.35 - sn * 0.55 * m; tp.aLz = -0.75; tp.aRz = 0.75;
      tp.fL = -1.0 - Math.max(0, cs) * 0.5 * m; tp.fR = -1.0 - Math.max(0, -cs) * 0.5 * m;
      tp.lLx = -0.75 - sn * 0.45 * m; tp.lRx = -0.75 + sn * 0.45 * m; tp.lLz = -0.65; tp.lRz = 0.65;
      tp.kL = 1.5 + Math.max(0, -cs) * 0.5 * m; tp.kR = 1.5 + Math.max(0, cs) * 0.5 * m;
      tp.figH = -0.15;
      rate = 14;
    }
  } else if (s === 'zip' && P.zip) {
    const t = P.zip.t, d = _a.subVectors(P.zip.to, P.zip.from);
    const pitch = Math.atan2(flatLen(d), d.y);
    if (t < 0.78) {                            // tiré par les deux toiles, bras devant
      tp.figX = clamp(pitch, 0.2, 1.4); tp.aLx = tp.aRx = -Math.PI + 0.25; tp.aLz = 0.2; tp.aRz = -0.2; tp.fL = tp.fR = -0.05;
      tp.lLx = 0.35; tp.lRx = 0.15; tp.kL = 0.7; tp.kR = 0.4; tp.headX = -tp.figX * 0.6;
    } else {                                   // regroupé pour se poser
      tp.figX = 0.3; tp.lLx = tp.lRx = -1.5; tp.kL = tp.kR = 2.0; tp.aLx = tp.aRx = 0.3; tp.aLz = -0.9; tp.aRz = 0.9;
    }
    rate = 18;
  } else {                                     // en l'air
    if (P.wings) {
      const pitch = Math.atan2(-vy, Math.max(1, sp));
      tp.figX = clamp(1.35 + pitch * 0.5, 1.0, 2.2); tp.figZ = P.wBank * 1.1;
      const fl = Math.sin(animT * 17) * 0.05 * clamp(sp / 30, 0.3, 1.3);   // les membranes vibrent au vent
      tp.aLz = -1.5 - fl - P.wBank * 0.25; tp.aRz = 1.5 + fl - P.wBank * 0.25; tp.aLx = tp.aRx = 0.12 + Math.max(0, -P.wPitch) * 0.3; tp.fL = tp.fR = 0;
      tp.lLz = -0.14; tp.lRz = 0.14; tp.kL = tp.kR = 0.05; tp.headX = -1.0;
      fz = Math.sin(animT * 9) * 0.02 * clamp(sp / 40, 0, 1);    // vibration au vent
      rate = 8;
    } else if (P.diving || P.slam) {
      tp.figX = 2.75; tp.aLx = tp.aRx = 0.25; tp.aLz = -0.12; tp.aRz = 0.12; tp.fL = tp.fR = 0;
      tp.lLz = -0.04; tp.lRz = 0.04; tp.headX = -0.6;
      if (P.slam) { tp.aLx = tp.aRx = -0.3; tp.fL = tp.fR = -0.2; }
      fz = Math.sin(animT * 13) * 0.04;
      rate = 9;
    } else if (P.trickT > 0) {                 // figures aériennes
      const k = smooth(1 - P.trickT / 0.55);
      const kind = P.trickKind || 0;
      if (kind === 0) { fx = k * Math.PI * 2; tp.lLx = tp.lRx = -1.6; tp.kL = tp.kR = 2.1; tp.aLx = tp.aRx = -1.0; tp.fL = tp.fR = -1.6; }
      else if (kind === 1) { fy = k * Math.PI * 2; tp.aLz = -1.5; tp.aRz = 1.5; tp.lLz = -0.9; tp.lRz = 0.9; tp.fL = tp.fR = 0; }
      else if (kind === 2) { fz = k * Math.PI * 2; tp.aLz = -2.6; tp.aRz = 2.6; tp.lLz = -0.7; tp.lRz = 0.7; tp.fL = tp.fR = 0; }
      else { fx = -k * Math.PI * 2; fy = k * Math.PI; tp.lLx = -1.3; tp.lRx = 0.9; tp.kL = 0.3; tp.aLx = -2.8; tp.aRx = 0.6; }
      rate = 20;
    } else if (P.relT > 0) {                   // lâcher de toile : salto, vrille…
      const k = smooth(1 - P.relT / P.relDur), ty = P.relType;
      if (ty === 'flip') {
        fx = k * Math.PI * 2;
        tp.lLx = tp.lRx = -1.5 * bell(k, 0.5, 0.6); tp.kL = tp.kR = 2.0 * bell(k, 0.5, 0.6);
        tp.aLx = tp.aRx = -1.0; tp.fL = tp.fR = -1.4; tp.aLz = -0.4; tp.aRz = 0.4;
      } else if (ty === 'cork') {
        fy = k * Math.PI * 2 * P.relDir; tp.figX = 0.5;
        tp.aLx = -2.6; tp.aRx = 0.4; tp.aRz = 0.3; tp.lLx = -0.3; tp.lRx = 0.4; tp.kL = 0.5; tp.kR = 0.2;
      } else if (ty === 'zip') {               // tire-toile : tiré vers l'avant, puis jambes qui fouettent
        tp.figX = 0.7; tp.aLx = tp.aRx = -2.6 + 1.6 * k; tp.fL = tp.fR = -0.1 - 0.8 * k;
        tp.lLx = 0.5 - 1.4 * k; tp.lRx = 0.3 - 0.6 * k; tp.kL = 0.4 + 0.8 * k; tp.kR = 0.9;
      } else {                                  // petit regroupé
        tp.lLx = -1.2 * bell(k, 0.4, 0.6); tp.lRx = -0.6; tp.kL = 1.6 * bell(k, 0.4, 0.6); tp.kR = 0.9;
        tp.aLz = -0.9; tp.aRz = 0.9; tp.aLx = tp.aRx = -0.5; tp.figX = 0.35;
      }
      rate = 18;
    } else {                                   // chute libre / élan
      const rise = smooth(vy / 8), fall = smooth(-vy / 10), fast = smooth((sp - 16) / 14);
      const bk = Math.sin(animT * 7);
      // montée : un genou haut, un bras vers le ciel · descente : étoile, jambes qui pédalent
      tp.lLx = -1.2 * rise - 0.55 * fall + bk * 0.25 * fall; tp.kL = 1.6 * rise + 0.9 * fall;
      tp.lRx = 0.25 * rise + 0.35 * fall - bk * 0.25 * fall; tp.kR = 0.4 * rise + 0.6 * fall;
      tp.aLx = -2.2 * rise - 0.6 * fall; tp.aRx = 0.35 * rise - 0.6 * fall; tp.aLz = -0.3 - 0.9 * fall; tp.aRz = 0.6 * rise + 1.1 * fall;
      tp.fL = -0.3; tp.fR = -0.5;
      tp.lLz = -0.25 * fall; tp.lRz = 0.25 * fall;
      tp.figX = clamp(0.15 * fall + 0.55 * fast, 0, 0.8); tp.figZ = bank; tp.headX = -tp.figX * 0.6;
      rate = 9;
    }
  }
  // coups (bras tendu, coude droit) et coups de pied en alternance
  if (punchAnim > 0) {
    punchAnim -= dt;
    const k = bell(punchAnim / 0.18, 0.5, 0.6);
    if (P.combo % 3 === 2) { tp.lRx = -1.6 * k; tp.kR = 0.1; tp.figX = -0.25 * k; tp.aLz = -0.9; tp.aRz = 0.9; }
    else { const R = punchSide > 0; tp[R ? 'aRx' : 'aLx'] = -1.55; tp[R ? 'aRz' : 'aLz'] = 0; tp[R ? 'fR' : 'fL'] = 0; tp.bodyY = (R ? -0.45 : 0.45) * k; }
    rate = 30;
  }
  if (P.dodgeT > 0 && s !== 'swing') { const k = smooth(1 - P.dodgeT / 0.3); fz += k * Math.PI * 2 * (P.dodgeSide || 1); tp.lLx = tp.lRx = -1.0; tp.kL = tp.kR = 1.5; }
  if (P.hurtT > 0) { tp.bodyX = -0.35; tp.headX = 0.3; }
  // mélange vers la pose cible
  const a = 1 - Math.exp(-rate * dt);
  for (const k of POSE_KEYS) pose[k] += (tp[k] - pose[k]) * a;
  h.fig.position.y = 1.0 + pose.figH;
  h.fig.rotation.set(pose.figX + fx, fy, pose.figZ + fz);
  h.body.rotation.set(pose.bodyX, pose.bodyY, pose.bodyZ);
  h.neck.rotation.x = pose.headX;
  h.armL.rotation.set(pose.aLx, pose.aLy, pose.aLz); h.foreL.rotation.x = pose.fL;
  h.armR.rotation.set(pose.aRx, pose.aRy, pose.aRz); h.foreR.rotation.x = pose.fR;
  h.legL.rotation.set(pose.lLx, 0, pose.lLz); h.shinL.rotation.x = pose.kL;
  h.legR.rotation.set(pose.lRx, 0, pose.lRz); h.shinR.rotation.x = pose.kR;
  hero.root.updateMatrixWorld(true);
  if (s === 'ground') {
    let lo = 1e9;
    for (const ft of [h.footL, h.footR, h.neck]) {
      ft.getWorldPosition(_a);
      const g = heightAt(_a.x, _a.z, P.pos.y + 0.6), gap = _a.y - g - (ft === h.neck ? 0.45 : 0.04);
      if (gap < 0.7 && gap < lo) lo = gap;
    }
    const planted = sp < 0.8 || P.landT > 0 || P.jumpHold >= 0 || P.slingT >= 0;
    if (lo < 1e8 && (lo < 0 || (planted && lo > 0))) { h.fig.position.y -= lo; hero.root.updateMatrixWorld(true); }
  }
  // membranes des ailes (épaule, main, hanche de chaque côté)
  wings.visible = !!P.wings;
  if (P.wings) {
    const pa = wingGeo.attributes.position;
    h.armL.getWorldPosition(_hw[0]); h.handL.getWorldPosition(_hw[1]); h.legL.getWorldPosition(_hw[2]);
    h.armR.getWorldPosition(_hw[3]); h.handR.getWorldPosition(_hw[4]); h.legR.getWorldPosition(_hw[5]);
    h.shinL.getWorldPosition(_a); h.shinR.getWorldPosition(_b);
    const pts = [_hw[0], _hw[1], _hw[2], _hw[3], _hw[4], _hw[5]];
    // côté gauche : épaule-main-hanche, puis hanche-main-genou ; idem à droite
    const L1 = [pts[0], pts[1], pts[2], pts[2], pts[1], _a], R1 = [pts[3], pts[4], pts[5], pts[5], pts[4], _b];
    [...L1, ...R1].forEach((v, k) => pa.setXYZ(k, v.x, v.y, v.z));
    pa.needsUpdate = true;
  }
  // ligne de toile depuis la vraie main
  if (P.slingT >= 0) {                         // lance-pierre : deux toiles tendues vers l'avant
    const f = _w1.set(Math.sin(cam.yaw), 0, Math.cos(cam.yaw)), rr = _w2.set(-f.z, 0, f.x), pull = clamp(P.slingT, 0, 1) * 1.5;
    setLine(webLine, h.handL.getWorldPosition(_b), _w3.copy(P.pos).addScaledVector(f, 6 + pull).addScaledVector(rr, 3).setY(P.pos.y + 3));
    setLine(webLine2, h.handR.getWorldPosition(_c), _w3.copy(P.pos).addScaledVector(f, 6 + pull).addScaledVector(rr, -3).setY(P.pos.y + 3)); webFlash = 0.03;
  } else if (s === 'swing' && P.anchor) setLine(webLine, webHandPos(_b), P.anchor);
  else if (s === 'zip' && P.zip) { setLine(webLine, h.handL.getWorldPosition(_b), P.zip.to); setLine(webLine2, h.handR.getWorldPosition(_c), P.zip.to); webFlash = Math.max(webFlash, 0.02); }
  else hideLine(webLine);
  if (webFlash > 0) webFlash -= dt; else hideLine(webLine2);
  // ombre
  const gy = heightAt(P.pos.x, P.pos.z, P.pos.y + 0.2);
  blob.position.set(P.pos.x, gy + 0.05, P.pos.z);
  const hd = P.pos.y - gy; blob.scale.setScalar(clamp(1 - hd / 40, 0.25, 1)); blob.material.opacity = clamp(0.4 - hd / 120, 0.08, 0.4);
  hero.root.visible = !(P.camoT > 0 && Math.sin(clock * 30) > 0.6);
}

/* ================= Point d'ancrage : recherche ================= */
function scanPoints() {
  camDir(lookD);
  let best = null, bs = 1e9;
  const eye = _a.copy(P.pos); eye.y += 1.4;
  const list = [];
  forCells(P.pos.x - 85, P.pos.z - 85, P.pos.x + 85, P.pos.z + 85, ci => {
    for (const q of pcells[ci]) {
      const dx = q.p.x - eye.x, dy = q.p.y - eye.y, dz = q.p.z - eye.z;
      const d = Math.hypot(dx, dy, dz); if (d < 7 || d > 85) continue;
      const wx = q.p.x - camera.position.x, wy = q.p.y - camera.position.y, wz = q.p.z - camera.position.z;
      const wl = Math.hypot(wx, wy, wz);
      const dot = (wx * lookD.x + wy * lookD.y + wz * lookD.z) / wl;
      if (dot < 0.94) continue;
      const s = (1 - dot) * 500 + d * 0.12 + (q.p.y < P.pos.y - 10 ? 8 : 0);
      list.push({ q, s, d });
    }
  });
  list.sort((a, b) => a.s - b.s);
  for (let k = 0; k < Math.min(4, list.length); k++) {
    const q = list[k].q;
    const tgt = _b.copy(q.p); tgt.y += 0.6;
    if (losClear(eye.clone(), tgt, 1.6)) { best = q; break; }
  }
  pointTarget = best;
}

/* ================= HUD & superposition ================= */
const W = { w: 1, h: 1 };
function project(p, out) {
  _c.copy(p).project(camera);
  out.x = (_c.x * 0.5 + 0.5) * W.w; out.y = (-_c.y * 0.5 + 0.5) * W.h; out.z = _c.z;
  out.front = _c.z < 1 && _d.subVectors(p, camera.position).dot(lookD) > 0;
  return out;
}
const sp2 = {};
const minimapBg = document.createElement('canvas');
{
  minimapBg.width = minimapBg.height = 900;
  const c = minimapBg.getContext('2d'); const k = 900 / (EDGE * 2);
  c.fillStyle = '#2d5368'; c.fillRect(0, 0, 900, 900);
  c.fillStyle = '#4b4c50'; c.fillRect(0, 0, 900, 900);
  for (const s of sidewalks) if (s.park) { c.fillStyle = '#4c7a3a'; c.fillRect((s.x - LOT / 2 + EDGE) * k, (s.z - LOT / 2 + EDGE) * k, LOT * k, LOT * k); }
  for (const b of boxes) if (b.kind === 'bld') { const v = clamp(b.y1 / 160, 0, 1); c.fillStyle = `rgb(${120 + v * 100},${120 + v * 95},${125 + v * 90})`; c.fillRect((b.x0 + EDGE) * k, (b.z0 + EDGE) * k, (b.x1 - b.x0) * k, (b.z1 - b.z0) * k); }
  c.strokeStyle = 'rgba(127,227,255,.8)'; c.lineWidth = 4;
  for (const t of tunnels) { c.beginPath(); c.moveTo((t.a.x + EDGE) * k, (t.a.z + EDGE) * k); c.lineTo((t.b.x + EDGE) * k, (t.b.z + EDGE) * k); c.stroke(); }
}
function drawMinimap() {
  const c = ui.mm.getContext('2d'); const S = ui.mm.width; const k = 900 / (EDGE * 2);
  const view = 320, m = S / view; // mètres visibles
  const cs = Math.cos(cam.yaw), sn = Math.sin(cam.yaw);
  c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#2d5368'; c.fillRect(0, 0, S, S);
  const A = -cs * m / k, B = -sn * m / k, C = sn * m / k, D = -cs * m / k;
  const u0 = (P.pos.x + EDGE) * k, v0 = (P.pos.z + EDGE) * k;
  c.setTransform(A, B, C, D, S / 2 - (A * u0 + C * v0), S / 2 - (B * u0 + D * v0));
  c.drawImage(minimapBg, 0, 0);
  c.setTransform(1, 0, 0, 1, 0, 0);
  const toMM = (x, z) => {
    const dx = x - P.pos.x, dz = z - P.pos.z;
    let X = S / 2 + (-cs * dx + sn * dz) * m, Y = S / 2 + (-sn * dx - cs * dz) * m;
    const out = X < 6 || Y < 6 || X > S - 6 || Y > S - 6;
    return { X: clamp(X, 6, S - 6), Y: clamp(Y, 6, S - 6), out };
  };
  for (const t of tokens) { if (!t.visible) continue; const p = toMM(t.position.x, t.position.z); if (p.out) continue; c.fillStyle = '#ffd23f'; c.fillRect(p.X - 2.5, p.Y - 2.5, 5, 5); }
  for (const e of enemies) { if (e.dead) continue; const p = toMM(e.pos.x, e.pos.z); if (p.out) continue; c.fillStyle = e.aware ? '#ff4a3a' : '#ffffff'; c.fillRect(p.X - 2, p.Y - 2, 4, 4); }
  for (const cr of crimes) { const p = toMM(cr.pos.x, cr.pos.z); c.fillStyle = '#ff3b2f'; c.beginPath(); c.moveTo(p.X, p.Y - 7); c.lineTo(p.X + 6, p.Y + 5); c.lineTo(p.X - 6, p.Y + 5); c.fill(); }
  c.fillStyle = HEROES[P.hero].accent; c.strokeStyle = '#000'; c.lineWidth = 1.5;
  c.save(); c.translate(S / 2, S / 2); c.rotate(cam.yaw - P.yaw); c.beginPath(); c.moveTo(0, -7); c.lineTo(5, 5); c.lineTo(0, 2); c.lineTo(-5, 5); c.closePath(); c.fill(); c.stroke(); c.restore();
}
function drawOverlay(rdt) {
  g2.clearRect(0, 0, W.w, W.h);
  const sp = P.vel.length();
  // lignes de vitesse
  if (sp > 32 && P.state !== 'ground') {
    const a = clamp((sp - 32) / 40, 0, 0.45);
    g2.strokeStyle = `rgba(255,255,255,${a})`; g2.lineWidth = 1.5;
    const cx = W.w / 2, cy = W.h / 2, R = Math.min(W.w, W.h);
    for (let k = 0; k < 26; k++) {
      const an = Math.random() * Math.PI * 2, r0 = R * rnd(0.38, 0.6), r1 = r0 + R * rnd(0.1, 0.3);
      g2.beginPath(); g2.moveTo(cx + Math.cos(an) * r0, cy + Math.sin(an) * r0); g2.lineTo(cx + Math.cos(an) * r1, cy + Math.sin(an) * r1); g2.stroke();
    }
  }
  // réticule du point d'ancrage
  if (pointTarget && P.state !== 'zip') {
    const p = project(pointTarget.p, sp2);
    if (p.front) {
      g2.strokeStyle = '#fff'; g2.lineWidth = 2;
      g2.beginPath(); g2.arc(p.x, p.y, 13, 0, Math.PI * 2); g2.stroke();
      g2.beginPath(); g2.arc(p.x, p.y, 3, 0, Math.PI * 2); g2.fillStyle = '#fff'; g2.fill();
      g2.font = '700 12px system-ui'; g2.textAlign = 'center'; g2.fillText(isTouch ? 'ANCRAGE' : 'E', p.x, p.y - 18);
    }
  }
  // crimes
  for (const c of crimes) {
    if (c.state === 'active') continue;
    const top = V(c.pos.x, c.pos.y + 3, c.pos.z);
    const p = project(top, sp2);
    let x = p.x, y = p.y;
    if (!p.front) { x = W.w - x; y = W.h - 30; }
    x = clamp(x, 30, W.w - 30); y = clamp(y, 40, W.h - 30);
    g2.fillStyle = '#ff3b2f';
    g2.beginPath(); g2.moveTo(x, y - 9); g2.lineTo(x + 8, y + 5); g2.lineTo(x - 8, y + 5); g2.fill();
    g2.font = '800 12px system-ui'; g2.textAlign = 'center'; g2.fillStyle = '#fff';
    g2.fillText(Math.round(Math.hypot(c.pos.x - P.pos.x, c.pos.z - P.pos.z)) + ' m', x, y + 19);
  }
  // ennemis : signaux du sixième sens, barres de vie, détection
  let senseAlert = null;
  const target = pickTarget(11, inputMove.l > 0.1 ? inputMove.w : camF);
  for (const e of enemies) {
    if (e.dead) continue;
    const head = _d.copy(e.pos); head.y += 2.4 * e.scale;
    const p = project(head, sp2);
    const d = e.pos.distanceTo(P.pos);
    if (e.state === 'windup') {
      const k = 1 - e.t / e.tMax;
      const col = e.d.atk === 'y' ? '#ffd23f' : '#ff2a2a';
      if (!senseAlert || e.t < senseAlert.t) senseAlert = e;
      if (p.front && d < 60) {
        g2.strokeStyle = col; g2.lineWidth = 3;
        const r = 16 - k * 9;
        g2.beginPath(); g2.arc(p.x, p.y, r, 0, Math.PI * 2); g2.stroke();
        if (e.t < 0.38) { g2.fillStyle = col; g2.beginPath(); g2.arc(p.x, p.y, 5, 0, Math.PI * 2); g2.fill(); }
      } else if (!p.front || p.x < 0 || p.x > W.w) {
        // indicateur hors écran
        const ang = Math.atan2(e.pos.x - P.pos.x, e.pos.z - P.pos.z) - cam.yaw;
        const cx = W.w / 2 - Math.sin(ang) * 110, cy = W.h / 2 - Math.cos(ang) * 110;
        g2.fillStyle = col; g2.beginPath(); g2.arc(cx, cy, 7, 0, Math.PI * 2); g2.fill();
      }
    }
    if (!p.front || d > 45) continue;
    if (e.aware && (e.hp < e.maxHp || d < 20)) {
      g2.fillStyle = 'rgba(0,0,0,.6)'; g2.fillRect(p.x - 22, p.y + 18, 44, 5);
      g2.fillStyle = e.type === 'costaud' ? '#ff8a3a' : '#ff4a3a'; g2.fillRect(p.x - 22, p.y + 18, 44 * clamp(e.hp / e.maxHp, 0, 1), 5);
      if (e.webs > 0) { g2.fillStyle = '#fff'; for (let w = 0; w < e.webs; w++) g2.fillRect(p.x - 22 + w * 8, p.y + 25, 6, 3); }
      if (e.shield) { g2.fillStyle = '#d9c25a'; g2.fillRect(p.x + 26, p.y + 16, 6, 9); }
    }
    if (!e.aware) {
      g2.font = '900 18px system-ui'; g2.textAlign = 'center';
      if (e.sus > 0.05) { g2.fillStyle = `rgba(255,${200 - e.sus * 150},60,1)`; g2.fillText('?', p.x, p.y + 10); g2.fillRect(p.x - 12, p.y + 16, 24 * e.sus, 3); }
      else { g2.fillStyle = 'rgba(255,255,255,.75)'; g2.fillText('•', p.x, p.y + 10); }
    }
    if (e === target && combatNear) { g2.fillStyle = '#fff'; g2.beginPath(); g2.moveTo(p.x, p.y + 2); g2.lineTo(p.x - 6, p.y - 7); g2.lineTo(p.x + 6, p.y - 7); g2.fill(); }
  }
  // sixième sens autour de la tête du joueur
  if (senseAlert && senseAlert.t < 0.6) {
    const hp = project(_d.copy(P.pos).setY(P.pos.y + 2.2), sp2);
    if (hp.front) {
      const col = senseAlert.d.atk === 'y' ? '255,210,63' : '255,42,42';
      g2.strokeStyle = `rgba(${col},${0.5 + Math.sin(clock * 40) * 0.5})`; g2.lineWidth = 3;
      for (let k = 0; k < 6; k++) { const a = -Math.PI / 2 + (k - 2.5) * 0.35; g2.beginPath(); g2.moveTo(hp.x + Math.cos(a) * 14, hp.y + Math.sin(a) * 14); g2.lineTo(hp.x + Math.cos(a) * 26, hp.y + Math.sin(a) * 26); g2.stroke(); }
    }
  }
  // collectibles proches
  for (const t of tokens) {
    if (!t.visible) continue;
    const d = t.position.distanceTo(P.pos); if (d > 90 || d < 4) continue;
    const p = project(t.position, sp2); if (!p.front) continue;
    g2.fillStyle = 'rgba(255,210,63,.9)'; g2.font = '700 11px system-ui'; g2.textAlign = 'center'; g2.fillText(Math.round(d) + ' m', p.x, p.y - 12);
  }
  // point de visée discret
  if (!pointTarget) { g2.fillStyle = 'rgba(255,255,255,.55)'; g2.fillRect(W.w / 2 - 1.5, W.h / 2 - 1.5, 3, 3); }
}
const cache = {};
function setText(el, key, val) { if (cache[key] !== val) { cache[key] = val; el.textContent = val; } }
function setStyle(el, key, prop, val) { const k = key + prop; if (cache[k] !== val) { cache[k] = val; el.style[prop] = val; } }
function updateHUD(rdt) {
  const airC = P.state === 'air' || P.state === 'swing';
  const fightC = enemies.some(e => !e.dead && e.pos.distanceTo(P.pos) < 45);
  if (cache.airC !== airC) { cache.airC = airC; document.body.classList.toggle('ctxair', airC); }
  if (cache.fightC !== fightC) { cache.fightC = fightC; document.body.classList.toggle('ctxfight', fightC); }
  setStyle(ui.hp, 'hp', 'width', (clamp(P.hp / P.maxHp, 0, 1) * 100).toFixed(1) + '%');
  ui.focus.forEach((f, k) => setStyle(f, 'f' + k, 'width', (clamp(P.focus - k, 0, 1) * 100).toFixed(0) + '%'));
  if (P.hero === 0) setStyle(ui.meterSegs[0], 'm0', 'width', (P.surge * 100).toFixed(0) + '%'), setStyle(ui.meterSegs[0], 'm0c', 'background', P.surgeT > 0 ? '#ff3b2f' : '#e8443a');
  else { for (let k = 0; k < 4; k++) { setStyle(ui.meterSegs[k], 'm' + k, 'width', (clamp(P.bio - k, 0, 1) * 100).toFixed(0) + '%'); setStyle(ui.meterSegs[k], 'mc' + k, 'background', '#ffd23f'); } setStyle(ui.meterSegs[4], 'm4', 'width', ((P.camoT > 0 ? P.camoT / 8 : P.camo) * 100).toFixed(0) + '%'); }
  POWERS[P.hero].forEach((pw, k) => {
    const el = document.getElementById('pw' + k); if (!el) return;
    let frac = 0, ok = true;
    if (P.hero === 0) { if (k < 3) { frac = P.cds[k] / pw.cd; ok = frac <= 0; } else { frac = 1 - P.surge; ok = P.surge >= 1; } }
    else { if (k < 3) { ok = P.bio >= 1; frac = ok ? 0 : 1 - (P.bio % 1); } else { ok = P.camo >= 1 || P.camoT > 0; frac = ok ? 0 : 1 - P.camo; } }
    setStyle(el.lastChild, 'pwc' + k, 'height', (frac * 100).toFixed(0) + '%');
    const cls = 'pw ' + (ok ? 'ok' : 'no') + (touchHeld.has('p' + (k + 1)) ? ' on' : ''); if (cache['pwcls' + k] !== cls) { cache['pwcls' + k] = cls; el.className = cls; }
  });
  setText(ui.speed.firstChild, 'spd', String(Math.round(P.vel.length() * 3.6)));
  if (P.combo > 1) { setText(ui.comboN, 'cb', '×' + P.combo); setStyle(ui.combo, 'cbo', 'opacity', '1'); } else setStyle(ui.combo, 'cbo', 'opacity', '0');
  setText(ui.lvl, 'lvl', 'Niveau ' + P.level);
  setStyle(ui.xpb, 'xp', 'width', (P.xp / xpNext * 100).toFixed(0) + '%');
  setText(ui.stats, 'st', `Jetons ${P.tokens}/30 · Crimes ${P.crimesDone} · Style ${Math.round(P.style)} · Toile ${P.webAmmo}/5`);
  // crime en cours
  const ac = crimes.find(c => c.state === 'active');
  if (ac) {
    const left = ac.enemies.filter(e => !e.dead).length;
    setStyle(ui.crime, 'crd', 'display', 'block');
    setText(ui.crime, 'crt', `${ac.def.n} — ennemis restants : ${left}${ac.stealth ? (ac.alerted ? ' · repéré' : ' · non repéré') : ''}`);
  } else setStyle(ui.crime, 'crd', 'display', 'none');
  // notifications
  if (notifT > 0) { notifT -= rdt; if (notifT <= 0) ui.notif.classList.remove('on'); }
  // vignette de dégâts
  setStyle(ui.vig, 'vig', 'boxShadow', P.hurtT > 0 || P.hp < P.maxHp * 0.25 ? `inset 0 0 160px 40px rgba(220,0,0,${P.hurtT > 0 ? 0.55 : 0.3})` : 'inset 0 0 160px 40px rgba(220,0,0,0)');
  // conseils
  let h = '';
  if (hintTimedT > 0) { hintTimedT -= rdt; h = hintTimed; }
  else if (ctxHint) h = ctxHint;
  else if (P.state === 'ground' && P.perchT > 0) h = L('jump') + ' maintenant : lancement parfait';
  else if (P.state === 'wall') { const o = padActive ? '○' : isTouch ? 'ESQUIVE' : 'clic droit'; h = held.swing ? (padActive ? 'R2' : isTouch ? 'TOILE' : 'Maj') + ' + stick = courir dans cette direction · ' + o + ' maintenu = passer le coin · ' + L('jump') + ' élan vers le haut' : (padActive ? 'Stick = ramper (coins passés tout seuls) · R2 = courir' : isTouch ? 'Joystick = ramper · TOILE = courir' : 'ZQSD = ramper · Maj = courir') + ' · ' + L('jump') + ' sauter · ' + o + ' se décrocher'; }
  else if (pointTarget && P.state !== 'zip' && !combatNear) h = '[' + L('point') + '] Point d\'ancrage';
  else if (hintIdx < hintQueue.length) { hintT += rdt; h = hintQueue[hintIdx](); if (hintT > 7) { hintT = 0; hintIdx++; } }
  if (cache.hintW !== h) { cache.hintW = h; ui.hint.innerHTML = h ? '<span></span>' : ''; if (h) ui.hint.firstChild.textContent = h; }
  ctxHint = '';
}

/* ================= Boucle ================= */
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  const dpr = Math.min(devicePixelRatio || 1, 2);
  ov.width = w * dpr; ov.height = h * dpr; g2.setTransform(dpr, 0, 0, dpr, 0, 0); W.w = w; W.h = h;
}
addEventListener('resize', resize); resize();
const menu = document.getElementById('menu');
function setPaused(v) {
  paused = v; menu.style.display = v ? 'flex' : 'none';
  document.getElementById('go').textContent = running ? 'Reprendre' : 'Jouer';
  if (v && document.pointerLockElement) { try { document.exitPointerLock(); } catch (e) {} }
}
document.getElementById('back').addEventListener('click', () => {
  location.href = '../index.html';
});
document.getElementById('go').addEventListener('click', () => {
  audioInit(); if (AC && AC.state === 'suspended') AC.resume();
  running = true; setPaused(false);
  if (isTouch) {
    try { const r = document.documentElement.requestFullscreen && document.documentElement.requestFullscreen(); if (r && r.then) r.then(() => { try { screen.orientation.lock('landscape').catch(() => {}); } catch (e) {} }).catch(() => {}); } catch (e) {}
  } else { try { const r = canvas.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch (e) {} }
});
document.getElementById('sens').addEventListener('input', e => { sens = +e.target.value; });
document.getElementById('inv').addEventListener('change', e => { invY = e.target.checked; });
document.getElementById('invw').addEventListener('change', e => { invWings = e.target.checked; });
document.getElementById('snd').addEventListener('change', e => { soundOn = e.target.checked; if (windGain) windGain.gain.value = 0; });
try { const s = JSON.parse(localStorage.getItem('tisseur-opts') || '{}'); if (s.sens) { sens = s.sens; document.getElementById('sens').value = s.sens; } if (s.invY) { invY = true; document.getElementById('inv').checked = true; } if (s.invWings) { invWings = true; document.getElementById('invw').checked = true; } } catch (e) {}
addEventListener('beforeunload', () => { try { localStorage.setItem('tisseur-opts', JSON.stringify({ sens, invY, invWings })); } catch (e) {} });

// départ : sur un toit du centre
{
  let best = roofs[0];
  for (const b of roofs) if (b.y1 > 45 && b.y1 < 70 && Math.hypot((b.x0 + b.x1) / 2 - 60, (b.z0 + b.z1) / 2 + 20) < Math.hypot((best.x0 + best.x1) / 2 - 60, (best.z0 + best.z1) / 2 + 20)) best = b;
  P.pos.set(best.x0 + 2, best.y1 + 0.1, best.z0 + 2);
  P.state = 'ground'; P.coyote = 0.2;
}
setHeroLook(); buildPowerUI();
let last = performance.now(), frame = 0;
function loop(now) {
  requestAnimationFrame(loop);
  const rdt = Math.min(0.05, (now - last) / 1000); last = now;
  if (simHold) return;
  tick(rdt, true);
}
let simHold = false;
function tick(rdt, draw) {
  frame++;
  const inp = pollInput(rdt);
  if (pressed.pause && running) setPaused(!paused);
  if (pressed.help) setPaused(true);
  if (!running || paused) {
    if (frame % 6 === 0) padTestUI();
    if (padActive && pressed.jump && menu.style.display !== 'none') document.getElementById('go').click();
    renderer.render(scene, camera); return;
  }
  if (slowT > 0) { slowT -= rdt; if (slowT <= 0) timeScale = 1; }
  const dt = rdt * timeScale;
  clock += dt;
  updateCamera(rdt, inp);
  if (frame % 2 === 0) scanPoints();
  updateCombat(dt);
  updatePlayer(dt, inp);
  if (P.zipKill && P.state !== 'zip') { const e = P.zipKill; P.zipKill = null; if (!e.dead) { e.hp = 0; defeat(e, 'NEUTRALISÉ'); ring(e.pos, 3, '#9fe8ff'); sfx('big'); gainXP(25); } }
  updateEnemies(dt);
  updateShots(dt);
  updateCrimes(dt);
  updateCars(dt);
  updateFx(dt);
  for (const t of tunnels) t.rings.forEach((r, k) => { const s = ((k * 40 + clock * 30) % t.len); r.position.copy(t.a).addScaledVector(t.dir, s); });
  for (const u of updrafts) u.rings.forEach((r, k) => r.position.set(u.x, (k * 34 + clock * 22) % u.top, u.z));
  for (const t of tokens) {
    if (!t.visible) continue;
    t.rotation.y += dt * 2; t.position.y += Math.sin(clock * 3 + t.id) * 0.01;
    if (t.position.distanceTo(P.pos) < 3.2) { t.visible = false; P.tokens++; gainXP(40); sfx('pickup'); pop('JETON ' + P.tokens + '/30', '#ffd23f'); }
  }
  animateHero(dt);
  if (windGain && soundOn) { const s = P.vel.length(); windGain.gain.value = P.wings ? clamp((s - 6) / 55, 0.05, 0.28) * (1 + 0.35 * Math.sin(clock * 2.3) * Math.sin(clock * 0.9)) : clamp((s - 12) / 70, 0, 0.22); AC.windF.frequency.value = 300 + s * 18 + (P.wings ? 120 * Math.sin(clock * 3.1) : 0); }
  if (!draw) return;
  renderer.render(scene, camera);
  drawOverlay(rdt);
  if (frame % 3 === 0) drawMinimap();
  updateHUD(rdt);
}
document.getElementById('load').remove();
camDir(lookD);
updateCamera(0.016, { cx: 0, cy: 0 });
requestAnimationFrame(loop);
// accès de débogage pour les tests
window.__jeu = { sim(n, dt = 1 / 60, draw = false) { simHold = true; for (let k = 0; k < n; k++) tick(dt, draw && k === n - 1); }, resume() { simHold = false; }, P, cam, enemies, crimes, spawnCrime, activateCrime, get frame() { return frame; }, get pt() { return pointTarget; }, boxes, roofs, cars, carBox, tunnels, hero, get state() { return P.state; } };
})();
