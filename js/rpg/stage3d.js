// 銀海戰記 RPG 版：ATB 戰鬥的背景，取自隊伍站的那一格周圍的野外地圖（從戰棋版 js/stage3d.js 複製，加上舞台大小參數）。
// The battle scene's surroundings, taken from the real map around the fight.
// The scene's x axis runs along the line between the two units; everything behind them (−z) is sampled from the map
// squares on one side of that line, about two scene units per square: a building square becomes a warehouse or a
// block of flats, a forest square a few pines, a hill a grassy mound, a wall a rock outcrop, rubble a wreck, a road a
// strip of asphalt with poles beside it, concrete a pad with crates, water a dark pool, and so on. Off the map the
// theme decides. Nothing stands where the two machines fight or in front of the camera.
import * as THREE from '../lib/three.module.min.js';
import { GFX } from '../mech3d.js?v=45';
import { TOON } from '../world3d.js?v=45';
import { P, hash } from '../render.js?v=45';

const mats = new Map();
function mat(col, opt = {}) {
  const k = col + (opt.map ? opt.key : '');
  if (!mats.has(k)) mats.set(k, GFX.hi ? new THREE.MeshStandardMaterial({ color: col, roughness: 0.9, metalness: opt.metal || 0, map: opt.map || null })
    : new THREE.MeshToonMaterial({ color: col, gradientMap: TOON, map: opt.map || null }));
  return mats.get(k);
}
function canvasTex(w, h, paint) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
// a wall with rows of windows (a few lit at night)
const winTex = new Map();
function windows(base, night, v) {
  const k = base + night + v;
  if (!winTex.has(k)) winTex.set(k, canvasTex(16, 16, (g) => {
    g.fillStyle = base; g.fillRect(0, 0, 16, 16);
    for (let y = 2; y < 15; y += 5) for (let x = 2; x < 15; x += 4) { const lit = night && hash(x, y, v) > 0.6; g.fillStyle = lit ? '#c8a860' : '#2a2e34'; g.fillRect(x, y, 2, 3); }
  }));
  return winTex.get(k);
}
const box = (g, w, h, d, m, x, y, z, ry = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.rotation.y = ry; g.add(o); return o; };

function building(g, x, z, r, night) {
  const tall = r(1) < 0.35, w = 1.5 + r(2) * 0.5, d = 1.5 + r(3) * 0.4, h = tall ? 2.6 + r(4) * 1.6 : 1.2 + r(4) * 0.7;
  const wall = [P.wallA[0], P.wallB[1], '#6e7278', '#7a6a58'][Math.floor(r(5) * 4)];
  const body = box(g, w, h, d, mat(wall, { map: windows(wall, night, Math.floor(r(6) * 5)), key: 'win' + night + Math.floor(r(6) * 5) }), x, h / 2, z, (r(7) - 0.5) * 0.2);
  if (tall) box(g, w + 0.06, 0.08, d + 0.06, mat('#3e3a36'), x, h + 0.04, z, body.rotation.y);
  else { const roof = box(g, w + 0.12, 0.14, d + 0.12, mat(P.roof[0]), x, h + 0.07, z, body.rotation.y); if (r(8) < 0.5) box(g, 0.25, 0.4, 0.25, mat('#4a4642'), x + w * 0.25, h + 0.3, z, 0); void roof; }
}
function pine(g, x, z, s, snow) {
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.05 * s, 0.07 * s, 0.4 * s, 5), mat('#4a3424')); trunk.position.set(x, 0.2 * s, z); g.add(trunk);
  for (let k = 0; k < 3; k++) { const c = new THREE.Mesh(new THREE.ConeGeometry((0.55 - k * 0.14) * s, 0.7 * s, 7), mat(snow && k === 2 ? '#c8d0d4' : P.forest[k % 4])); c.position.set(x, (0.55 + k * 0.38) * s, z); c.rotation.y = k; g.add(c); }
}
function mound(g, x, z, r, high, col) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), mat(col)); m.scale.set(1.3 + r(1) * 0.5, high ? 1.1 + r(2) * 0.5 : 0.45 + r(2) * 0.25, 1.1 + r(3) * 0.4); m.position.set(x, 0, z); g.add(m);
  if (high && r(4) < 0.6) rock(g, x + 0.4, z + 0.3, 0.35);
}
function rock(g, x, z, s) { const o = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), mat('#6a645c')); o.position.set(x, s * 0.5, z); o.rotation.set(x, z, 0.3); o.scale.y = 0.7; g.add(o); }
function pole(g, x, z) {
  const m = mat('#5a544c'); box(g, 0.07, 2.4, 0.07, m, x, 1.2, z); box(g, 0.7, 0.05, 0.05, m, x, 2.2, z); box(g, 0.5, 0.05, 0.05, m, x, 1.95, z);
}
function crates(g, x, z, r) {
  const m = mat('#7a5e36'), n = 1 + Math.floor(r(1) * 3);
  for (let k = 0; k < n; k++) box(g, 0.42, 0.36, 0.42, m, x + (k % 2) * 0.46 - 0.2, 0.18 + (k === 2 ? 0.36 : 0), z + (k === 2 ? 0 : (r(k + 2) - 0.5) * 0.2), r(k + 4) * 0.5);
  if (r(9) < 0.5) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.44, 8), mat('#4e5a3e')); b.position.set(x + 0.7, 0.22, z + 0.1); g.add(b); }
}
function wreck(g, x, z, r) {
  const m = mat('#3e3a36'); box(g, 1.0, 0.4, 0.6, m, x, 0.2, z, r(1)).rotation.z = 0.25; box(g, 0.5, 0.3, 0.5, mat('#4a3a2a'), x + 0.5, 0.15, z + 0.3, r(2));
  rock(g, x - 0.6, z + 0.2, 0.22);
}
function patch(g, x, z, col, y = 0.004) { const o = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat(col)); o.rotation.x = -Math.PI / 2; o.position.set(x, y, z); g.add(o); return o; }

const THEME_CH = { city: 'b', forest: 'f', hills: 'h', mountain: 'H', snow: 'c', desert: 'd', river: 'w', industrial: ',', coast: 'w', harbor: ',', plains: '.' };
// map: the battle's rows; a, b: the left and right unit's squares
export function buildStage(map, a, b, theme, night, groundCh, o = {}) {
  const CX = o.clearX ?? 4.6, CZ = o.clearZ ?? -4.6, Z0 = o.z0 ?? -2.8, Z1 = o.z1 ?? -17, X1 = o.x1 ?? 13;
  const g = new THREE.Group();
  if (!map || !a || !b) return g;
  const H = map.length, W = map[0].length;
  let ux = b.x - a.x, uy = b.y - a.y; const L = Math.hypot(ux, uy) || 1; ux /= L; uy /= L; if (!(b.x - a.x) && !(b.y - a.y)) { ux = 1; uy = 0; }
  const vx = -uy, vy = ux, mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
  const off = THEME_CH[theme] || '.';
  for (let z = Z0; z > Z1; z -= 2) for (let x = -X1; x <= X1; x += 2) {
    const sx = x + (hash(x, z, 3) - 0.5) * 0.8, sz = z + (hash(x, z, 4) - 0.5) * 0.6;
    if (Math.abs(sx) < CX && sz > CZ) continue; // the stage itself
    const tx = Math.round(mx + (x / 2) * ux + (-z / 2) * vx), ty = Math.round(my + (x / 2) * uy + (-z / 2) * vy);
    const ch = map[ty]?.[tx] ?? off, r = (k) => hash(tx * 7 + x, ty * 13 + z, 20 + k);
    const snow = ch === 'c' || theme === 'snow';
    if (ch === 'b') building(g, sx, sz - 0.6, r, night);
    else if (ch === 'f') { pine(g, sx - 0.4, sz, 1 + r(1) * 0.4, snow); pine(g, sx + 0.5, sz - 0.5, 0.9 + r(2) * 0.5, snow); if (r(3) < 0.5) pine(g, sx + 0.1, sz + 0.5, 0.8, snow); }
    else if (ch === 'h') mound(g, sx, sz, r, false, snow ? '#c4ccd2' : P.grass[2]);
    else if (ch === 'H') mound(g, sx, sz, r, true, snow ? '#b8c0c6' : P.dirt[2]);
    else if (ch === '#') { rock(g, sx, sz, 0.6 + r(1) * 0.3); rock(g, sx + 0.6, sz - 0.3, 0.4); }
    else if (ch === 'x') { patch(g, sx, sz, P.rubble[1]); wreck(g, sx, sz, r); }
    else if (ch === 'w') patch(g, sx, sz, P.water[0], 0.003);
    else if (ch === 'r') { patch(g, sx, sz, P.asph[0], 0.005); if (r(1) < 0.16) pole(g, sx + 0.9, sz - 0.8); }
    else if (ch === ',') { patch(g, sx, sz, P.conc[0], 0.005); if (r(1) < 0.45) crates(g, sx, sz, r); }
    else if (ch === 'd') { if (r(1) < 0.15) rock(g, sx, sz, 0.3); }
    else if (ch === 'c') { if (r(1) < 0.2) pine(g, sx, sz, 0.9, true); }
    else { if (r(1) < 0.05) pole(g, sx, sz); else if (r(1) < 0.2) rock(g, sx, sz, 0.2); else if (r(1) < 0.3) crates(g, sx, sz, r); }
  }
  // a few things at the edges of the stage itself, by the ground under the defender
  const r0 = (k) => hash(a.x * 3 + b.x, a.y * 5 + b.y, 70 + k);
  if (groundCh === ',' || groundCh === 'r') crates(g, (r0(1) < 0.5 ? -1 : 1) * (CX + 0.4 + r0(2)), CZ + 1.4, r0);
  if (groundCh === 'f') { pine(g, -CX - 0.4, CZ + 1.6, 1.1); pine(g, CX + 0.4, CZ + 1.2, 1.2); }
  g.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } });
  return g;
}
export function disposeStage(g) { g?.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); }
