// FF6 式側面戰鬥的 3D 舞台：我方四台在右邊斜排，敵人在左邊。天空、地面、遠景沿用 battle3d.js 的畫法。
import * as THREE from '../lib/three.module.min.js';
import { buildMech, poseMech, idleStyle, GFX, makeEnv, refineCanvas } from '../mech3d.js?v=46';
import * as W3 from '../world3d.js?v=46';
import { P, hash } from '../render.js?v=46';
import { PART_ZH } from './atb.js?v=46';
import { buildStage, disposeStage } from './stage3d.js?v=46';
import * as FX from './atbfx.js?v=46';
import { ITEM } from '../data.js?v=46';
const ITEM_CAT = (id) => ITEM[id]?.cat;

let scn = null, cmr = null, sun = null, groundMesh = null;
function pixTex(w, h, paint, fine) {
  let c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'), w, h);
  if (fine && GFX.hi) c = refineCanvas(c, w + h);
  const t = new THREE.CanvasTexture(c); t.magFilter = GFX.hi ? THREE.LinearFilter : THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
// the ground: one quiet colour with a few soft patches of a second, nothing more
function groundTex(ch) {
  const pal = ch === 'd' ? P.sand : ch === 'c' ? P.snow : ch === 'r' ? P.asph : ch === ',' || ch === 'x' ? P.conc : ch === 'f' ? P.forest : ch === 'h' || ch === 'H' ? P.dirt : P.grass;
  return pixTex(32, 32, (g, w, h) => {
    g.fillStyle = pal[0]; g.fillRect(0, 0, w, h); void hash;
  }, true);
}
const SKY = {
  clear: { sky: ['#4e6e96', '#5e7ea4', '#7090b2', '#86a2c0', '#a0b6cc', '#bccad4'], fog: '#b4c2ca', near: 24, far: 62, hemi: 1.45, sun: 2.7, col: '#fff4e0' },
  dusk: { sky: ['#1e2430', '#262c36', '#30343c', '#3c3e42', '#4a4844', '#565246'], fog: '#565246', near: 24, far: 62, hemi: 1.25, sun: 2.6, col: '#ffe8c8' },
  night: { sky: ['#05070c', '#080c14', '#0c111c', '#111724', '#171d2c', '#1e2434'], fog: '#1a2030', near: 24, far: 62, hemi: 0.75, sun: 1.3, col: '#a8b8e0', stars: true },
  rain: { sky: ['#363c44', '#40464e', '#4a5058', '#545a62', '#5e646a', '#686e74'], fog: '#5e646a', near: 24, far: 62, hemi: 1.1, sun: 1.4, col: '#d8dce0' },
  fog: { sky: ['#6e7274', '#767a7c', '#7e8284', '#868a8c', '#8e9292', '#969a9a'], fog: '#909494', near: 24, far: 62, hemi: 1.3, sun: 1.2, col: '#e8e8e4' },
  snow: { sky: ['#848c96', '#929aa2', '#a0a8ae', '#aeb4ba', '#bcc2c6', '#cacfd2'], fog: '#c4c8cc', near: 24, far: 62, hemi: 1.5, sun: 1.8, col: '#f4f6f8' },
  sand: { sky: ['#84643c', '#947244', '#a4804e', '#b48e58', '#c29c64', '#cea870'], fog: '#c2a06a', near: 24, far: 62, hemi: 1.3, sun: 2.2, col: '#ffe0b0' },
};
const shadeHex = (c, k) => '#' + [1, 3, 5].map((i) => Math.max(0, Math.min(255, Math.round(parseInt(c.slice(i, i + 2), 16) * k))).toString(16).padStart(2, '0')).join('');
let hemi = null, far = null, skyKey = '', stage = null, stageKey = '';
function init() {
  scn = new THREE.Scene();
  if (GFX.hi) scn.environment = makeEnv(W3.glRenderer());
  hemi = new THREE.HemisphereLight('#c8ccd4', '#3a342a', 1.25); scn.add(hemi);
  sun = new THREE.DirectionalLight('#ffe8c8', 2.6); sun.position.set(-2.2, 4.2, 3.4); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.012;
  Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 0.5, far: 12 }); sun.shadow.camera.updateProjectionMatrix();
  scn.add(sun);
  cmr = new THREE.PerspectiveCamera(28, 16 / 9, 1, 60);
}
// the far scenery: a line of hills, a city's skyline, a forest, dunes, mountains, or the sea's flat edge
function farTex(theme, col) {
  return pixTex(160, 24, (g, w, h) => {
    g.fillStyle = col;
    for (let x = 0; x < w; x++) {
      let top;
      if (theme === 'city') { const b = x >> 3; top = 6 + Math.round(hash(b, 1, 4) * 12) * (hash(b, 2, 4) > 0.25 ? 1 : 0.4); }
      else if (theme === 'forest') top = 12 - Math.round(Math.abs(((x % 7) - 3)) * -1.4 + 4 + hash(x >> 3, 3, 5) * 3);
      else if (theme === 'desert') top = 16 + Math.round(Math.sin(x * 0.05) * 2 + Math.sin(x * 0.11 + 2) * 1.2);
      else if (theme === 'snow' || theme === 'mountain') top = 4 + Math.round(Math.abs(Math.sin(x * 0.045)) * 8 + Math.abs(Math.sin(x * 0.12 + 1)) * 5);
      else if (theme === 'sea') top = 19;
      else top = 10 + Math.round(Math.sin(x * 0.07) * 3 + Math.sin(x * 0.17 + 1) * 1.5);
      top = Math.max(1, Math.min(h - 1, top));
      g.fillRect(x, top, 1, h - top);
      if ((theme === 'snow' || theme === 'mountain') && top < 9) { g.fillStyle = '#e8ecee'; g.fillRect(x, top, 1, 2); g.fillStyle = col; }
    }
    if (theme === 'city') { g.fillStyle = shadeHex(col, 1.6); for (let j = 0; j < 40; j++) g.fillRect(Math.floor(hash(j, 5, 6) * w), 10 + Math.floor(hash(j, 6, 6) * 12), 1, 1); }
   }, false);
}
function setSky(weather, theme) {
  const key = weather + theme; if (key === skyKey) return; skyKey = key;
  const S = SKY[weather] || SKY.dusk, sky = S.sky;
  scn.background = pixTex(1, 96, (g, w, h) => { for (let y = 0; y < h; y++) { const k = y / h * sky.length, i = Math.floor(k), f = k - i; g.fillStyle = sky[Math.min(sky.length - 1, i + (f > 0.8 && y % 2 ? 1 : 0))]; g.fillRect(0, y, 1, 1); } });
  if (S.stars) { const st = pixTex(256, 64, (g, w, h) => { for (let j = 0; j < 90; j++) { g.fillStyle = hash(j, 2, 3) > 0.7 ? '#e8ecff' : '#8890a8'; g.fillRect(Math.floor(hash(j, 0, 3) * w), Math.floor(hash(j, 1, 3) * h * 0.8), 1, 1); } }); scn.background = st; scn.background.repeat.set(1, 1); scn.userData.night = true; }
  scn.fog = new THREE.Fog(S.fog, S.near, S.far);
  hemi.intensity = S.hemi; sun.intensity = S.sun; sun.color.set(S.col);
  if (far) scn.remove(far);
  far = new THREE.Mesh(new THREE.PlaneGeometry(64, 9.6), new THREE.MeshBasicMaterial({ map: farTex(theme, shadeHex(S.fog, 0.5)), transparent: true, fog: false, depthWrite: false }));
  far.position.set(0, 1.4, -22); scn.add(far);
}


// ---------------------------------------------------------------- the ATB stage
// Party on the right in a staggered line (FF6), enemies on the left. Every machine idles; an action is a short
// timeline played by play(step): step out, fire (tracers, missiles, blows), the targets flinch, numbers float up.
const PARTY_AT = (i) => ({ x: 2.2 + i * 0.55, z: -2.5 + i * 1.75 });
const FOE_AT = (j, n) => ({ x: -2.3 - (j % 2) * 1.3, z: (n === 1 ? 0 : -2.3 + j * (4.6 / Math.max(1, n - 1))) });
let units = [], groundKey2 = '', fxList = [], startT = 0;
// a clock that runs faster at ×2 / ×4, so every animation speeds up together
let SPEED = 1, vt = 0, lastP = performance.now() / 1000;
export const setSpeed = (k) => { now(); SPEED = k; };
const now = () => { const p = performance.now() / 1000; vt += (p - lastP) * SPEED; lastP = p; return vt; };
export function start(B, opt = {}) {
  if (!scn) { init(); Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 0.5, far: 24 }); sun.shadow.camera.updateProjectionMatrix(); sun.position.set(-3, 7, 5); }
  const wx = opt.weather === 'fog' || !opt.weather ? 'clear' : opt.weather; // 霧拿掉了
  setSky(wx, opt.theme || 'hills');
  // 背景的建築、樹、山丘、電線桿、箱子……照隊伍站的那一格周圍的地圖擺
  const at = opt.at || null, sk = [at?.x, at?.y, opt.theme, wx, opt.ground].join();
  if (sk !== stageKey) { stageKey = sk; if (stage) { scn.remove(stage); disposeStage(stage); } stage = buildStage(opt.map, at, at, opt.theme, wx === 'night', opt.ground, { clearX: 6.4, clearZ: -5, z0: -5.2, z1: -21, x1: 16 }); scn.add(stage); }
  const gk = opt.ground || '.';
  if (groundKey2 !== gk) {
    groundKey2 = gk; if (groundMesh) scn.remove(groundMesh);
    const t = groundTex(gk); t.repeat.set(16, 16);
    groundMesh = new THREE.Mesh(new THREE.PlaneGeometry(44, 44), (GFX.hi ? new THREE.MeshStandardMaterial({ map: t, roughness: 0.95, metalness: 0 }) : new THREE.MeshToonMaterial({ map: t, gradientMap: W3.TOON })));
    groundMesh.rotation.x = -Math.PI / 2; groundMesh.receiveShadow = true; scn.add(groundMesh);
  }
  for (const u of units) scn.remove(u.m.holder);
  units = [];
  const place = (u, at, side) => {
    const m = buildMech(u), holder = new THREE.Group(); holder.add(m.group); m.holder = holder; m.bar.visible = m.star.visible = m.mark.visible = false;
    if (u.boss) holder.scale.setScalar(1.25);
    holder.position.set(at.x, 0, at.z); scn.add(holder);
    units.push({ u, m, home: at, side, off: 0, aim: 0, muzzle: 0, flinch: -9, swing: 0, guard: 0, dead: up(u) ? 0 : 1, ph: Math.random() * 6, idle: idleStyle(u), hpS: { ...u.hp }, hitPart: 'body' });
    u.hpShow = u.hpN;
  };
  B.party.forEach((u, i) => place(u, PARTY_AT(i), 'p'));
  B.foes.forEach((u, j) => place(u, FOE_AT(j, B.foes.length), 'e'));
  fxList = []; FX.clear(); startT = now();
}
const up = (u) => u.hpN > 0;
const V = (u) => units.find((x) => x.u === u);
const lerp = (a, b, k) => a + (b - a) * k;
const sm = (k) => k * k * (3 - 2 * k);
const wait = (s) => new Promise((r) => setTimeout(r, s * 1000 / SPEED));
// how long a shot flies, by the look of the weapon
const flyT = (w) => ({ bullet: 0.1, pellets: 0.09, shell: 0.12, rail: 0.06, rocket: 0.3, missile: 0.5, grenade: 0.4, flame: 0.18, artillery: 0.7, flak: 0.14 })[w?.fx] ?? (w?.cat === 'long' ? 0.5 : 0.12);

// play one step of an action; resolves when it is over
export async function play(st) {
  if (st.kind === 'attack' && st.w) return playAttack(st);
  if (st.kind === 'burn') { const v = V(st.u); if (v) { v.flinch = now(); pop(st.u, '-' + st.dmg, '#d08040'); st.u.hpShow = st.u.hpN; } return wait(0.6); }
  if (st.kind === 'defend') { const v = V(st.a); if (v) v.guard = 1; pop(st.a, '防禦', '#a8c0d8'); return wait(0.5); }
  if (st.kind === 'item') { const tg = st.target || st.a; for (const u of units.map((x) => x.u)) if (u.hpShow !== u.hpN && u.hpN > u.hpShow) { pop(u, '+' + (u.hpN - u.hpShow), '#90c890'); u.hpShow = u.hpN; const v = V(u); if (v && up(u)) v.dead = 0; } for (const v of units) v.hpS = { ...v.u.hp }; void tg; return wait(0.6); }
  if (st.kind === 'sp') { const v = V(st.a); if (v) { v.off = 0.3; fxList.push({ kind: 'ring', u: st.a, t0: now(), dur: 0.8 }); } await wait(0.9); for (const u of units.map((x) => x.u)) if (u.hpN > u.hpShow) { pop(u, '+' + (u.hpN - u.hpShow), '#90c890'); u.hpShow = u.hpN; const vv = V(u); if (vv && up(u)) vv.dead = 0; } for (const vv of units) vv.hpS = { ...vv.u.hp }; if (v) v.off = 0; return; }
  if (st.kind === 'flee') return wait(0.6);
  return wait(0.2);
}
async function playAttack(st) {
  const a = V(st.a); if (!a) return;
  const w = st.w.w, melee = w.cat === 'melee', dir = a.side === 'p' ? -1 : 1;
  if (st.cover) { const c = V(st.cover.who), f = V(st.cover.for); if (c && f) { c.cover = { to: f.home, t0: now() }; await wait(0.35); } }
  const targets = [...new Set(st.hits.map((h) => h.d))];
  if (!st.hits.length) { a.off = 0.35; a.aim = 1; await wait(0.5); a.off = 0; a.aim = 0; return; }
  if (melee) {
    // run in, strike, come back
    const tv = V(targets[0]);
    a.dash = { from: a.home, to: { x: tv.home.x - dir * 0.85, z: tv.home.z }, t0: now(), dur: 0.32 }; await wait(0.34);
    for (const [i, h] of st.hits.entries()) { a.swing = now(); await wait(0.12); impact(h, w, dir); await wait(i < st.hits.length - 1 ? 0.16 : 0.3); }
    a.dash = { from: a.dash.to, to: a.home, t0: now(), dur: 0.3 }; await wait(0.32); a.dash = null;
  } else {
    a.off = 0.35; a.aim = 1; await wait(0.25);
    const type = FX.typeOf(w), fly = FX.flyOf(type), gap = type === 'missile' || type === 'rocket' ? 0.16 : type === 'artillery' || type === 'grenade' ? 0.22 : type === 'rail' ? 0.3 : st.hits.length > 6 ? 0.06 : 0.1;
    for (const [i, h] of st.hits.entries()) {
      setTimeout(() => { a.muzzle = now(); fxList.push({ kind: 'shot', type, from: st.a, slot: st.w.slot, to: h.d, part: h.part, t0: now(), dur: fly, miss: h.miss, dir }); }, i * gap * 1000 / SPEED);
      setTimeout(() => impact(h, w, dir), (i * gap + fly) * 1000 / SPEED);
    }
    await wait((st.hits.length - 1) * gap + fly + 0.45);
    a.aim = 0; a.off = 0;
  }
  for (const d of targets) if (!up(d)) { const v = V(d); if (v && !v.dyingAt) { v.dyingAt = now(); fxList.push({ kind: 'wreck', u: d, t0: now(), dur: 1.2, bits: Array.from({ length: 14 }, () => ({ vx: (Math.random() - 0.5) * 320, vy: -150 - Math.random() * 240, r: Math.random() * 6, s: 3 + Math.random() * 6 })) }); shakeT = now(); } }
  if (targets.some((d) => !up(d))) await wait(0.6);
}
function impact(h, w, dir = 1) {
  const v = V(h.d); if (!v) return;
  const type = w.cat === 'melee' ? 'melee' : FX.typeOf(w);
  if (h.miss) { pop(h.d, 'Miss', '#c8c8b8'); v.dodge = now(); if (type !== 'melee') fxList.push({ kind: 'hit', type: 'miss', u: h.d, t0: now(), dur: 0.1, dir }); return; }
  v.flinch = now(); v.hitPart = h.part || 'body'; v.heavy = w.cat !== 'short' || h.crit; h.d.hpShow = Math.max(h.d.hpN, h.d.hpShow - h.dmg);
  if (h.hp) v.hpS = { ...h.hp };
  fxList.push({ kind: 'hit', type, u: h.d, part: v.hitPart, t0: now(), dur: 0.1, big: !!h.crit, dir });
  if (FX.blasts(type) && (h.crit || type === 'artillery' || type === 'missile')) shakeT = Math.max(shakeT, now() - 0.15);
  pop(h.d, String(h.dmg), h.crit ? '#e8c060' : '#e8e0c8', h.crit);
  // a part torn off: a bigger blast, pieces flying, and it keeps smoking
  if (h.broke) {
    fxList.push({ kind: 'break', u: h.d, part: h.part, t0: now(), dur: 1.3, bits: Array.from({ length: 10 }, () => ({ vx: (Math.random() - 0.5) * 260, vy: -120 - Math.random() * 200, r: Math.random() * 6, s: 3 + Math.random() * 5 })) });
    pops.push({ u: h.d, text: h.crash ? '墜落！' : `${PART_ZH(h.d, h.part)}破壞！`, col: '#e0a060', big: true, t0: now() + 0.05, dx: 0, dy: -26 });
    shakeT = now();
  }
}
const pops = []; let shakeT = -9;
function pop(u, text, col, big) { pops.push({ u, text, col, big, t0: now(), dx: (Math.random() - 0.5) * 24 }); }

// pose everything, render, then draw the flat effects on the 2D canvas g (w × h css px)
const v3 = new THREE.Vector3();
export function render(g, W, H, opt = {}) {
  if (!scn) return;
  const t = now(), { w, h } = W3.viewSize(), aspect = w / h;
  cmr.aspect = aspect; cmr.fov = 30;
  const d = Math.max(12.5, 10 / (2 * Math.tan(THREE.MathUtils.degToRad(15)) * aspect));
  const sk = t - shakeT < 0.35 ? (1 - (t - shakeT) / 0.35) * 0.09 : 0;
  cmr.position.set(0.4 + (Math.random() - 0.5) * sk, d * 0.34 + (Math.random() - 0.5) * sk, d); cmr.lookAt(0.2, 0.35, 0.5); cmr.updateProjectionMatrix();
  for (const v of units) {
    const u = v.u, f = v.side === 'p' ? -1 : 1;
    v.offS = (v.offS || 0) + (v.off - (v.offS || 0)) * Math.min(1, (t - (v.lt ?? t)) * 9); // 往前踏一步，不是瞬間移動
    let x = v.home.x + f * v.offS, z = v.home.z, walk = 0, phase = t * 8 + v.ph, crouch = 0, lean = 0, guard = v.guard ? 0.6 : 0;
    if (v.dash) { const k = sm(Math.min(1, (t - v.dash.t0) / v.dash.dur)); x = lerp(v.dash.from.x, v.dash.to.x, k); z = lerp(v.dash.from.z, v.dash.to.z, k); }
    if (v.cover) { const k = Math.min(1, (t - v.cover.t0) / 0.3), back = t - v.cover.t0 > 1.6 ? Math.min(1, (t - v.cover.t0 - 1.6) / 0.3) : 0; const tx = v.cover.to.x + f * 0.7, tz = v.cover.to.z; x = lerp(lerp(v.home.x, tx, sm(k)), v.home.x, sm(back)); z = lerp(lerp(v.home.z, tz, sm(k)), v.home.z, sm(back)); guard = 1; if (back >= 1) v.cover = null; }
    const fl = t - v.flinch, env = fl < 0.45 ? Math.sin(Math.min(1, fl / 0.08) * Math.PI / 2) * (1 - fl / 0.45) : 0, amp = (v.heavy ? 1 : 0.35) * env;
    const flinch = v.hitPart === 'body' ? (fl < 0.35 ? Math.sin(fl * 40) * (1 - fl / 0.35) : 0) : 0;
    const kick = { kickR: v.hitPart === 'armR' ? amp * 1.1 : 0, kickL: v.hitPart === 'armL' ? amp * 1.1 : 0, headKick: v.hitPart === 'body' ? amp * 0.9 : 0, legHit: v.hitPart === 'legs' ? amp * 0.8 : 0 };
    if (fl < 0.3) x -= f * 0.12 * (1 - fl / 0.3);
    const dg = t - (v.dodge || -9); if (dg < 0.4) { z += Math.sin(dg / 0.4 * Math.PI) * 0.35; }
    const sw = t - (v.swing || -9), swing = sw < 0.3 ? Math.sin(sw / 0.3 * Math.PI) : 0;
    const dying = v.dyingAt ? Math.min(1, (t - v.dyingAt) / 0.9) : (up(u) ? 0 : v.dead);
    if (up(u)) { v.dyingAt = 0; v.dead = 0; } else if (dying >= 1) v.dead = 1;
    // low on strength: it kneels (FF6)
    if (up(u) && u.hpN < u.mhp * 0.25) crouch = 0.35;
    // 移動時真的邁步：步伐跟著實際走的距離，停下來就回到架式
    { const dt2 = Math.max(1e-3, t - (v.lt ?? t)), dd = v.lx == null ? 0 : Math.hypot(x - v.lx, z - v.lz); v.lx = x; v.lz = z; v.lt = t;
      const want = Math.min(1, (dd / dt2) / 1.6); v.walkS = (v.walkS || 0) + (want - (v.walkS || 0)) * (want > (v.walkS || 0) ? 0.5 : 0.18); v.stride = (v.stride || 0) + dd * 6.5;
      if (v.walkS > 0.06) { walk = v.walkS; phase = v.stride; } }
    const air = v.m.air ? 1.0 + Math.sin(t * 1.7 + v.ph) * 0.05 - dying * 0.9 : 0;
    v.m.holder.position.set(x, air - dying * (v.m.vehicle ? 0.1 : 0.2), z);
    v.m.holder.rotation.y = f * (Math.PI / 2) + (v.side === 'p' ? 0.28 : -0.28);
    v.m.group.rotation.x = v.m.air ? dying * 0.5 : -dying * dying * 1.0;
    const mz = t - (v.muzzle || -9) < 0.06;
    poseMech(v.m, { ...u, hp: { ...v.hpS, body: up(u) || dying < 0.3 ? Math.max(1, v.hpS.body) : 0 } }, { t: t + v.ph * 1.7, idle: v.idle, walk, phase, aim: v.aim, muzzle: mz, recoil: mz ? 1 : 0, flinch, swing: swing > 0.001 ? -2.4 + 1.9 * swing : null, swingL: ITEM_CAT(u.wR) !== 'melee' && ITEM_CAT(u.wL) === 'melee', stance: dying ? 0 : 1, sway: Math.sin(t * v.idle.rate * 1.3 + v.ph) * 0.45, twist: 0.25 + (kick.kickR - kick.kickL) * 0.4, look: 0, lean: lean - kick.headKick * 0.34, guard, crouch: Math.min(1, crouch + kick.legHit), kickR: kick.kickR, kickL: kick.kickL, headKick: kick.headKick, roll: (kick.kickR - kick.kickL) * 0.08 });
    // 被打中的部件閃紅：約半秒，一明一暗
    { const fh = t - v.flinch, lit = fh >= 0 && fh < 0.5 && Math.floor(fh * 14) % 2 === 0; if (v.m.flash) for (const p of ['body', 'armL', 'armR', 'legs']) v.m.flash(p, lit && p === v.hitPart, !!v.m['dead' + p]); }
    v.m.fade(dying > 0.6 ? 1 - (dying - 0.6) / 0.4 * 0.85 : 1);
    v.m.holder.visible = !(dying >= 1 && v.side === 'e');
  }
  W3.renderWith(scn, cmr);
  // flat effects
  const k = W / w;
  const P = (u, dy = 0.55) => { const v = V(u); if (!v) return { x: 0, y: 0 }; v.m.holder.updateWorldMatrix(true, false); v3.set(0, dy * (u.boss ? 1.25 : 1), 0).applyMatrix4(v.m.holder.matrixWorld).project(cmr); return { x: (v3.x + 1) / 2 * W, y: (1 - v3.y) / 2 * H }; };
  const MZ = (u, slot) => { const v = V(u); if (!v) return { x: 0, y: 0 }; const m = v.m, obj = slot === 'sh' ? m.parts.launcher || m.parts.muzzlewR : m.parts['muzzle' + slot] || m.parts.muzzlewR; if (!obj) return P(u, 0.62); obj.updateWorldMatrix(true, false); v3.set(0, 0, 0).applyMatrix4(obj.matrixWorld).project(cmr); return { x: (v3.x + 1) / 2 * W, y: (1 - v3.y) / 2 * H }; };
  const PP = (u, part) => {
    const v = V(u); if (!v) return { x: 0, y: 0 }; const m = v.m;
    const obj = part === 'armL' ? m.armL?.el : part === 'armR' ? m.armR?.el : part === 'legs' ? (m.legL?.knee || m.rotor || null) : m.torso;
    if (!obj) return P(u, part === 'legs' ? 0.2 : 0.55);
    obj.updateWorldMatrix(true, false); v3.set(0, part === 'body' ? 0.2 : 0, 0).applyMatrix4(obj.matrixWorld).project(cmr); return { x: (v3.x + 1) / 2 * W, y: (1 - v3.y) / 2 * H };
  };
  g.clearRect(0, 0, W, H);
  // wrecked parts keep smoking (muted grey), with a spark now and then
  for (const v of units) {
    if (v.side === 'e' && !up(v.u) && !v.dyingAt) continue;
    for (const part of ['armR', 'armL', 'legs']) {
      if (!(v.hpS[part] <= 0) || !v.m.holder.visible) continue;
      const C = PP(v.u, part);
      for (let i = 0; i < 4; i++) { const q = ((t * 0.6 + i / 4 + (part.length * 0.13)) % 1); g.globalAlpha = 0.7 * (1 - q); g.fillStyle = i % 2 ? '#34302c' : '#46423c'; g.beginPath(); g.arc(C.x + Math.sin(t * 2 + i) * 6 * k + q * 14 * k, C.y - q * 60 * k, (7 + q * 16) * k, 0, 7); g.fill(); }
      g.globalAlpha = 1;
      if (Math.sin(t * 7 + part.length) > 0.93) { g.fillStyle = '#d89a48'; g.beginPath(); g.arc(C.x + (Math.random() - 0.5) * 10 * k, C.y + (Math.random() - 0.5) * 8 * k, 2.2 * k, 0, 7); g.fill(); }
    }
  }
  fxList = fxList.filter((e) => t - e.t0 < e.dur + 0.4);
  for (const e of fxList) {
    const q = (t - e.t0) / e.dur;
    if (e.kind === 'shot') {
      // a shot in flight: from the gun (or the shoulder launcher) to the part it hits, or past the target and into the ground
      const A = MZ(e.from, e.slot); let Bp = PP(e.to, e.part || 'body');
      if (e.miss) { const fl = P(e.to, 0); Bp = { x: Bp.x + e.dir * 80 * k, y: fl.y + 12 * k }; }
      FX.drawShot(g, e, A, Bp, t, k);
    } else if (e.kind === 'hit') {
      if (e.done || t < e.t0) continue; e.done = true;
      const fl = P(e.u, 0), at = e.type === 'miss' ? { x: PP(e.u, 'body').x + e.dir * 80 * k, y: fl.y + 12 * k } : PP(e.u, e.part || 'body');
      FX.hit(e.type, at, e.type === 'miss' ? fl.y + 14 * k : fl.y + 6 * k, e.dir, k, t, e.big);
    } else if (e.kind === 'break' || e.kind === 'wreck') {
      const C = e.kind === 'break' ? PP(e.u, e.part) : PP(e.u, 'body'), q2 = (t - e.t0) / e.dur; if (q2 > 1) continue;
      const blasts = e.kind === 'wreck' ? [[0, 0, 0], [0.25, -18, 10], [0.5, 16, -14], [0.75, -6, -22]] : [[0, 0, 0], [0.18, 8, -6]];
      for (const [dt0, ox, oy] of blasts) { const qq = (t - e.t0 - dt0 * e.dur * 0.6) / 0.45; if (qq < 0 || qq > 1) continue; const r = (e.kind === 'wreck' ? 40 : 30) * k * (0.35 + qq); g.globalAlpha = 1 - qq; g.fillStyle = '#b8683a'; g.beginPath(); g.arc(C.x + ox * k, C.y + oy * k, r, 0, 7); g.fill(); g.fillStyle = '#d8a050'; g.beginPath(); g.arc(C.x + ox * k, C.y + oy * k, r * 0.5, 0, 7); g.fill(); g.fillStyle = '#4e4a44'; g.beginPath(); g.arc(C.x + ox * k, C.y + oy * k - r * 0.7, r * 0.75, 0, 7); g.fill(); }
      g.globalAlpha = 1;
      const tt = t - e.t0;
      for (const b of e.bits) { const x = C.x + b.vx * tt * k, y = C.y + (b.vy * tt + 420 * tt * tt) * k; g.save(); g.translate(x, y); g.rotate(b.r + tt * 8); g.fillStyle = '#3a3632'; g.globalAlpha = Math.max(0, 1 - q2); g.fillRect(-b.s * k / 2, -b.s * k / 3, b.s * k, b.s * k * 0.66); g.restore(); }
      g.globalAlpha = 1;
    } else if (e.kind === 'ring') {
      const C = P(e.u, 0.5), r = 60 * k * q; g.strokeStyle = '#90a8c8'; g.globalAlpha = Math.max(0, 1 - q); g.lineWidth = 4 * k; g.beginPath(); g.ellipse(C.x, C.y + 30 * k, r * 1.6, r * 0.5, 0, 0, 7); g.stroke(); g.globalAlpha = 1;
    }
  }
  FX.draw(g, t);
  // numbers
  for (let i = pops.length - 1; i >= 0; i--) { if (t - pops[i].t0 > 1.1) pops.splice(i, 1); }
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const p of pops) {
    if (t < p.t0) continue; const C = P(p.u, 0.9), q = (t - p.t0) / 1.1, y = C.y - 20 * k - Math.min(1, q * 4) * 18 * k + (p.dy || 0) * k;
    g.globalAlpha = q > 0.75 ? (1 - q) / 0.25 : 1; g.font = `bold ${Math.round((p.big ? 26 : 20) * k)}px "Noto Sans TC", sans-serif`;
    g.lineWidth = 4 * k; g.strokeStyle = '#1a1814'; g.strokeText(p.text, C.x + p.dx * k, y); g.fillStyle = p.col; g.fillText(p.text, C.x + p.dx * k, y); g.globalAlpha = 1;
  }
  // the cursor over the unit being chosen or acting
  for (const [u, col] of [[opt.cursor, '#e0c070'], [opt.acting, '#90b0d0']]) {
    if (!u || !V(u)) continue; const C = P(u, 1.35), b = Math.sin(t * 6) * 4 * k;
    g.fillStyle = col; g.strokeStyle = '#1a1814'; g.lineWidth = 2 * k; g.beginPath(); g.moveTo(C.x, C.y + b); g.lineTo(C.x - 9 * k, C.y - 12 * k + b); g.lineTo(C.x + 9 * k, C.y - 12 * k + b); g.closePath(); g.fill(); g.stroke();
  }
}
// which unit is under a click (css px on the stage)
export function unitAt(cx, cy, W, H) {
  let best = null, bd = 60 * (W / 960 + 0.5);
  for (const v of units) { if (!up(v.u) && v.side === 'e') continue; v.m.holder.updateWorldMatrix(true, false); v3.set(0, 0.55, 0).applyMatrix4(v.m.holder.matrixWorld).project(cmr); const x = (v3.x + 1) / 2 * W, y = (1 - v3.y) / 2 * H, dd = Math.hypot(x - cx, y - cy); if (dd < bd) { bd = dd; best = v.u; } }
  return best;
}
export const _units = () => units; // 測試用
