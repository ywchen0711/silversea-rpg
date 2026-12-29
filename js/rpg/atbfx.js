// ATB 戰鬥的攻擊特效（2D，畫在 3D 畫面上面，座標是畫布像素）。
//   每種武器有自己的樣子：
//     機槍／步槍  槍口火光、槍口煙、退出的彈殼、曳光彈（亮頭、漸淡的尾巴）
//     狙擊槍      更大的火光、細長的彈道，飛過後留下一條慢慢散掉的痕跡
//     霰彈槍      一團散開的彈丸
//     砲彈        粗曳光、槍口的衝擊波
//     軌道砲      一道光束，周圍有螺旋的光點
//     火箭        直飛，機身、噴焰、煙跡
//     飛彈        先往上竄、再彎向目標，搖晃，長長的煙跡
//     榴彈／砲擊  高拋物線落下
//     火焰        一股往前噴的火流，燒過的變成煙
//   命中：子彈是火花和小煙；爆炸是閃光、火球、往上冒的煙、飛散的碎片、地上揚起的塵土；沒打中時打在後面的地上。
//   顏色都壓暗（使用者不喜歡亮白、發光的東西）。
const parts = [];
const R = Math.random;
const C = { core: '#e6cc94', flash: '#d89a48', fire: '#c06a30', fireD: '#8a4024', smoke: '#4a4640', smokeL: '#6a665e', dust: '#86765a', dustD: '#5e523e',
  spark: '#e0b060', tracer: '#dcc078', rail: '#8ea4ba', railC: '#c4ced6', brass: '#b0904a', metal: '#3a3632', metalL: '#5a5650' };
const add = (p) => { if (parts.length < 900) parts.push(p); };
const lerp = (a, b, k) => a + (b - a) * k;

// what a weapon looks like when it fires
export function typeOf(w) {
  const fx = w.fx, fam = w.fam || '';
  if (fx === 'missile' || fam === 'missile' || fam === 'hmissile' || fam === 'atgm' || fam === 'cluster') return 'missile';
  if (fx === 'rocket' || fam === 'rocket' || fam === 'rocketpod') return 'rocket';
  if (fx === 'artillery' || fam === 'mortar') return 'artillery';
  if (fx === 'grenade' || fam === 'grenade') return 'grenade';
  if (fx === 'flame' || fam === 'flamer') return 'flame';
  if (fx === 'rail' || fam === 'rail') return 'rail';
  if (fx === 'pellets' || fam === 'shotgun') return 'pellets';
  if (fx === 'shell' || fam === 'bazooka' || fam === 'cannon') return 'shell';
  if (fam === 'sniper' || fam === 'amr') return 'sniper';
  if (w.cat === 'long') return 'missile';
  return 'bullet';
}
export const flyOf = (type) => ({ bullet: 0.09, sniper: 0.07, pellets: 0.08, shell: 0.14, rail: 0.05, rocket: 0.34, missile: 0.62, grenade: 0.46, artillery: 0.8, flame: 0.22 })[type] ?? 0.1;
export const blasts = (type) => ['shell', 'rocket', 'missile', 'grenade', 'artillery'].includes(type);

// ---------------------------------------------------------------- spawning
function muzzle(x, y, dir, type, t, k) {
  const big = type === 'shell' || type === 'sniper' ? 1.6 : type === 'rail' ? 1.2 : type === 'pellets' ? 1.35 : type === 'flame' ? 0 : type === 'rocket' || type === 'missile' || type === 'grenade' || type === 'artillery' ? 0.8 : 1;
  if (big) add({ kind: 'flash', x, y, dir, t0: t, life: big > 1 ? 0.09 : 0.06, s: big * k, rot: (R() - 0.5) * 0.5, spikes: type === 'pellets' ? 7 : 5, col: type === 'rail' ? C.rail : C.flash });
  const nS = type === 'missile' || type === 'rocket' ? 6 : big > 1 ? 4 : 2;
  for (let i = 0; i < nS; i++) add({ kind: 'smoke', x: x + dir * R() * 6 * k, y: y + (R() - 0.5) * 4 * k, vx: dir * (8 + R() * 26) * k, vy: -(8 + R() * 18) * k, t0: t + R() * 0.05, life: 0.55 + R() * 0.55, r: (2.5 + R() * 2.5) * k * Math.max(1, big), grow: 13 * k, col: R() < 0.5 ? C.smoke : C.smokeL, a: 0.42 });
  if (type === 'bullet' || type === 'sniper' || type === 'shell') add({ kind: 'casing', x, y: y + 2 * k, vx: -dir * (40 + R() * 50) * k, vy: -(70 + R() * 70) * k, t0: t, life: 0.7, rot: R() * 6, spin: 14 + R() * 10, s: (type === 'bullet' ? 2.2 : 3.2) * k, floor: y + (55 + R() * 15) * k });
  if (type === 'shell' || type === 'sniper') add({ kind: 'ring', x, y, t0: t, life: 0.22, r: 4 * k, grow: 70 * k, col: C.smokeL, a: 0.32, flat: 0.55 });
}
function sparks(x, y, dir, n, k, t, col = C.spark) {
  for (let i = 0; i < n; i++) { const a = (dir > 0 ? Math.PI : 0) + (R() - 0.5) * 2.4, v = (120 + R() * 220) * k; add({ kind: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60 * k, t0: t, life: 0.16 + R() * 0.22, g: 500 * k, col, w: (1 + R()) * k }); }
}
function puffs(x, y, n, k, t, o = {}) {
  for (let i = 0; i < n; i++) add({ kind: 'smoke', x: x + (R() - 0.5) * (o.spread || 14) * k, y: y + (R() - 0.5) * (o.spread || 14) * 0.6 * k, vx: (R() - 0.5) * 30 * k, vy: -(o.rise ?? 30) * (0.5 + R()) * k, t0: t + R() * (o.delay || 0.1), life: (o.life || 1.1) * (0.7 + R() * 0.6), r: (o.r || 6) * (0.7 + R() * 0.6) * k, grow: (o.grow || 22) * k, col: o.col || (R() < 0.5 ? C.smoke : C.smokeL), a: o.a ?? 0.55 });
}
function blast(x, y, floor, k, t, size = 1) {
  add({ kind: 'flash', x, y, dir: 1, t0: t, life: 0.08, s: 2.2 * size * k, rot: R(), spikes: 8, col: C.flash });
  for (let i = 0; i < 4 + size * 2; i++) add({ kind: 'fire', x: x + (R() - 0.5) * 16 * size * k, y: y + (R() - 0.5) * 12 * size * k, vx: (R() - 0.5) * 40 * k, vy: -(20 + R() * 40) * k, t0: t + R() * 0.08, life: 0.32 + R() * 0.25, r: (5 + R() * 5) * size * k, grow: (34 + R() * 20) * size * k });
  puffs(x, y - 6 * k, 5 + size * 3, k, t + 0.12, { r: 8 * size, grow: 30 * size, life: 1.5, rise: 40, spread: 22 * size, a: 0.6, delay: 0.2 });
  for (let i = 0; i < 6 + size * 4; i++) { const a = -Math.PI / 2 + (R() - 0.5) * 2.6, v = (140 + R() * 220) * k * Math.sqrt(size); add({ kind: 'debris', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t0: t, life: 0.9 + R() * 0.4, g: 700 * k, rot: R() * 6, spin: (R() - 0.5) * 20, s: (2 + R() * 4) * k, col: R() < 0.6 ? C.metal : C.metalL, floor }); }
  sparks(x, y, R() < 0.5 ? 1 : -1, 6 + size * 3, k, t);
  if (floor - y < 90 * k) { add({ kind: 'ring', x, y: floor, t0: t, life: 0.5, r: 10 * k, grow: 90 * size * k, col: C.dust, a: 0.5, flat: 0.28, fill: true }); puffs(x, floor - 4 * k, 4 + size * 2, k, t + 0.05, { col: C.dust, r: 7 * size, grow: 26, life: 1.0, rise: 12, spread: 50 * size, a: 0.5 }); }
}
function dirt(x, floor, k, t, n = 4) {
  puffs(x, floor - 3 * k, n, k, t, { col: C.dust, r: 5, grow: 20, life: 0.8, rise: 20, spread: 16, a: 0.55, delay: 0.02 });
  for (let i = 0; i < n + 2; i++) { const a = -Math.PI / 2 + (R() - 0.5) * 1.4, v = (90 + R() * 120) * k; add({ kind: 'debris', x: x + (R() - 0.5) * 8 * k, y: floor, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t0: t, life: 0.6, g: 700 * k, rot: R() * 6, spin: 10, s: (1.5 + R() * 2) * k, col: C.dustD, floor: floor + 2 * k }); }
}

// ---------------------------------------------------------------- a shot in flight
// e = { type, t0, dur, miss, dir, seed }; A = muzzle, B = where it lands (both canvas px); floorB = the ground under the target
function pathOf(e, A, B, k) {
  const ty = e.type, dir = e.dir;
  if (ty === 'missile') { const c1 = { x: A.x + dir * 30 * k, y: A.y - (110 + e.seed * 60) * k }, c2 = { x: B.x - dir * (60 + e.seed * 40) * k, y: B.y - 40 * k };
    return (q) => { const u = 1 - q; return { x: u * u * u * A.x + 3 * u * u * q * c1.x + 3 * u * q * q * c2.x + q * q * q * B.x + Math.sin(q * 18 + e.seed * 9) * 3 * k * (1 - q), y: u * u * u * A.y + 3 * u * u * q * c1.y + 3 * u * q * q * c2.y + q * q * q * B.y }; }; }
  const h = ty === 'artillery' ? 230 : ty === 'grenade' ? 110 : ty === 'rocket' ? 14 : 0;
  return (q) => ({ x: lerp(A.x, B.x, q), y: lerp(A.y, B.y, q) - Math.sin(q * Math.PI) * h * k });
}
export function drawShot(g, e, A, B, t, k) {
  const q = (t - e.t0) / e.dur; if (q < 0) return; if (q > 1.05 && e.type !== 'rail') return;
  if (!e.fired) { e.fired = true; e.seed = e.seed ?? R(); muzzle(A.x, A.y, e.dir, e.type, t, k); if (e.type === 'pellets') e.spread = Array.from({ length: 7 }, () => [(R() - 0.5) * 34 * k, R() * 0.15]); }
  const qq = Math.min(1, q), path = pathOf(e, A, B, k), p = path(qq);
  const ty = e.type;
  if (ty === 'bullet' || ty === 'sniper' || ty === 'shell') {
    const tail = path(Math.max(0, qq - (ty === 'sniper' ? 0.45 : 0.28))), w = (ty === 'shell' ? 3.2 : ty === 'sniper' ? 1.6 : 2) * k;
    const gr = g.createLinearGradient(tail.x, tail.y, p.x, p.y); gr.addColorStop(0, 'rgba(220,192,120,0)'); gr.addColorStop(1, 'rgba(220,192,120,0.85)');
    g.strokeStyle = gr; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(tail.x, tail.y); g.lineTo(p.x, p.y); g.stroke();
    g.fillStyle = C.core; g.beginPath(); g.arc(p.x, p.y, w * 0.75, 0, 7); g.fill();
    if (ty === 'sniper' && q >= 1 && !e.streak) { e.streak = true; add({ kind: 'streak', x: A.x, y: A.y, x2: p.x, y2: p.y, t0: t, life: 0.45, col: C.smokeL, w: 1.5 * k, a: 0.4 }); }
  } else if (ty === 'pellets') {
    for (const [off, lag] of e.spread) { const q2 = Math.min(1, Math.max(0, qq - lag)), pp = path(q2), tl = path(Math.max(0, q2 - 0.2)); const oy = off * q2; g.strokeStyle = 'rgba(220,192,120,0.75)'; g.lineWidth = 1.4 * k; g.beginPath(); g.moveTo(tl.x, tl.y + oy * 0.8); g.lineTo(pp.x, pp.y + oy); g.stroke(); }
  } else if (ty === 'rail') {
    const age = t - e.t0, life = 0.3; if (age > life) return; const a = 1 - age / life;
    g.globalAlpha = a * 0.55; g.strokeStyle = C.rail; g.lineWidth = (5 - age * 10) * k; g.lineCap = 'round'; g.beginPath(); g.moveTo(A.x, A.y); g.lineTo(B.x, B.y); g.stroke();
    g.globalAlpha = a * 0.8; g.strokeStyle = C.railC; g.lineWidth = 1.4 * k; g.beginPath(); g.moveTo(A.x, A.y); g.lineTo(B.x, B.y); g.stroke();
    const L = Math.hypot(B.x - A.x, B.y - A.y), n = Math.floor(L / (9 * k)); g.fillStyle = C.rail;
    for (let i = 0; i < n; i++) { const s = i / n, ph = s * 26 - age * 30; g.globalAlpha = a * 0.6; g.fillRect(lerp(A.x, B.x, s) - k, lerp(A.y, B.y, s) + Math.sin(ph) * 5 * k * (0.5 + age * 3) - k, 2 * k, 2 * k); }
    g.globalAlpha = 1;
  } else if (ty === 'rocket' || ty === 'missile') {
    const p2 = path(Math.max(0, qq - 0.02)), ang = Math.atan2(p.y - p2.y, p.x - p2.x);
    // the smoke trail: puffs dropped along the way, time-based
    const step = 0.012; e.lastQ = e.lastQ ?? 0;
    for (let s = e.lastQ; s < qq; s += step) { const ps = path(s); add({ kind: 'smoke', x: ps.x, y: ps.y, vx: (R() - 0.5) * 8 * k, vy: -(6 + R() * 8) * k, t0: t, life: ty === 'missile' ? 1.1 + R() * 0.5 : 0.7 + R() * 0.3, r: 2.2 * k, grow: 12 * k, col: R() < 0.6 ? C.smokeL : C.smoke, a: 0.45 }); }
    e.lastQ = qq;
    if (q > 1) return;
    g.save(); g.translate(p.x, p.y); g.rotate(ang);
    const L = (ty === 'missile' ? 11 : 9) * k, Wd = 2.6 * k, fl = 0.7 + Math.sin(t * 90) * 0.3;
    g.fillStyle = C.fire; g.beginPath(); g.moveTo(-L * 0.5, -Wd * 0.7); g.lineTo(-L * (0.9 + fl * 0.7), 0); g.lineTo(-L * 0.5, Wd * 0.7); g.closePath(); g.fill();
    g.fillStyle = C.core; g.beginPath(); g.moveTo(-L * 0.5, -Wd * 0.35); g.lineTo(-L * (0.7 + fl * 0.3), 0); g.lineTo(-L * 0.5, Wd * 0.35); g.closePath(); g.fill();
    g.fillStyle = C.metalL; g.fillRect(-L * 0.5, -Wd / 2, L, Wd);
    g.fillStyle = C.metal; g.beginPath(); g.moveTo(L * 0.5, -Wd / 2); g.lineTo(L * 0.85, 0); g.lineTo(L * 0.5, Wd / 2); g.closePath(); g.fill();
    g.fillRect(-L * 0.5, -Wd * 1.1, L * 0.22, Wd * 2.2); // fins
    g.restore();
  } else if (ty === 'grenade' || ty === 'artillery') {
    if (q > 1) return;
    const tl = path(Math.max(0, qq - 0.05)); g.strokeStyle = 'rgba(106,102,94,0.5)'; g.lineWidth = 2 * k; g.beginPath(); g.moveTo(tl.x, tl.y); g.lineTo(p.x, p.y); g.stroke();
    g.fillStyle = C.metal; g.beginPath(); g.arc(p.x, p.y, (ty === 'artillery' ? 4 : 3.2) * k, 0, 7); g.fill();
    g.fillStyle = C.flash; g.beginPath(); g.arc(p.x - 1 * k, p.y - 1 * k, 1.2 * k, 0, 7); g.fill();
  } else if (ty === 'flame') {
    if (q > 1) return;
    // a stream: fire blobs leave the nozzle and fly to the target
    e.lastT = e.lastT ?? e.t0;
    for (let s = e.lastT; s < t; s += 0.012) add({ kind: 'fire', x: A.x, y: A.y, vx: (B.x - A.x) / e.dur * (0.9 + R() * 0.2), vy: (B.y - A.y) / e.dur + (R() - 0.5) * 60 * k, t0: s, life: e.dur * (0.9 + R() * 0.3), r: 2.5 * k, grow: 26 * k });
    e.lastT = t;
  }
}

// ---------------------------------------------------------------- hits
// style: the weapon type; at: the part hit (canvas px); floor: the ground under the target; dir: the way the shot travelled
export function hit(type, at, floor, dir, k, t, big) {
  if (type === 'miss') { dirt(at.x, floor, k, t, 4); return; }
  if (type === 'melee') { add({ kind: 'flash', x: at.x, y: at.y, dir: -dir, t0: t, life: 0.07, s: 1.2 * k, rot: R(), spikes: 6, col: C.spark }); sparks(at.x, at.y, dir, 14, k, t); puffs(at.x, at.y, 3, k, t, { r: 4, grow: 14, life: 0.6, rise: 14, spread: 10, a: 0.45 }); if (big) blast(at.x, at.y, floor, k, t, 0.7); return; }
  if (type === 'bullet' || type === 'sniper') { add({ kind: 'flash', x: at.x, y: at.y, dir: -dir, t0: t, life: 0.05, s: (type === 'sniper' ? 1.1 : 0.7) * k, rot: R(), spikes: 4, col: C.spark }); sparks(at.x, at.y, dir, type === 'sniper' ? 10 : 5, k, t); puffs(at.x, at.y, 2, k, t, { r: 3, grow: 12, life: 0.5, rise: 16, spread: 6, a: 0.45 }); if (big) blast(at.x, at.y, floor, k, t, 0.6); return; }
  if (type === 'pellets') { for (let i = 0; i < 4; i++) { const x = at.x + (R() - 0.5) * 22 * k, y = at.y + (R() - 0.5) * 20 * k; sparks(x, y, dir, 3, k, t + i * 0.01); } puffs(at.x, at.y, 3, k, t, { r: 3, grow: 14, life: 0.6, rise: 14, spread: 14, a: 0.45 }); return; }
  if (type === 'rail') { add({ kind: 'ring', x: at.x, y: at.y, t0: t, life: 0.3, r: 4 * k, grow: 60 * k, col: C.rail, a: 0.6, flat: 1 }); sparks(at.x, at.y, dir, 12, k, t, C.rail); puffs(at.x, at.y, 3, k, t, { r: 4, grow: 16, life: 0.7, rise: 18, spread: 8, a: 0.45 }); return; }
  if (type === 'flame') { for (let i = 0; i < 8; i++) add({ kind: 'fire', x: at.x + (R() - 0.5) * 20 * k, y: at.y + (R() - 0.5) * 24 * k, vx: (R() - 0.5) * 20 * k, vy: -(20 + R() * 30) * k, t0: t + R() * 0.3, life: 0.4 + R() * 0.3, r: 4 * k, grow: 18 * k }); puffs(at.x, at.y - 10 * k, 5, k, t + 0.2, { r: 6, grow: 22, life: 1.4, rise: 40, spread: 16, a: 0.5, delay: 0.4 }); return; }
  blast(at.x, at.y, floor, k, t, type === 'artillery' ? 1.6 : type === 'missile' ? 1.25 : type === 'grenade' ? 1 : type === 'rocket' ? 1.1 : 0.9 + (big ? 0.3 : 0));
}

// ---------------------------------------------------------------- drawing every particle
export function draw(g, t) {
  for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; if (t - p.t0 > p.life) parts.splice(i, 1); }
  for (const p of parts) {
    const age = t - p.t0; if (age < 0) continue; const q = age / p.life;
    if (p.kind === 'smoke') {
      const x = p.x + p.vx * age, y = p.y + p.vy * age; g.globalAlpha = p.a * (1 - q) * Math.min(1, age / 0.06); g.fillStyle = p.col; g.beginPath(); g.arc(x, y, p.r + p.grow * Math.sqrt(age), 0, 7); g.fill();
    } else if (p.kind === 'fire') {
      const x = p.x + p.vx * age, y = p.y + p.vy * age, r = p.r + p.grow * Math.sqrt(age);
      g.globalAlpha = Math.max(0, 1 - q * q) * 0.9; g.fillStyle = q < 0.45 ? C.fire : C.fireD; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
      if (q < 0.35) { g.fillStyle = C.flash; g.beginPath(); g.arc(x, y, r * 0.55, 0, 7); g.fill(); }
      if (q > 0.6) { g.globalAlpha = (q - 0.6) * 1.2; g.fillStyle = C.smoke; g.beginPath(); g.arc(x, y - r * 0.3, r * 0.8, 0, 7); g.fill(); }
    } else if (p.kind === 'flash') {
      g.globalAlpha = 1 - q; g.save(); g.translate(p.x, p.y); g.rotate(p.rot + (p.dir < 0 ? Math.PI : 0)); const s = p.s * (1 + q * 0.6);
      g.fillStyle = p.col; g.beginPath();
      for (let j = 0; j < p.spikes * 2; j++) { const a = (j / (p.spikes * 2)) * Math.PI * 2, long = j % 2 === 0, fwd = Math.abs(Math.cos(a)) > 0.8 && Math.cos(a) > 0 ? 2.2 : 1, r = (long ? 9 * fwd : 3.4) * s; g.lineTo(Math.cos(a) * r, Math.sin(a) * r * 0.75); }
      g.closePath(); g.fill(); g.fillStyle = C.core; g.beginPath(); g.arc(0, 0, 3 * s, 0, 7); g.fill(); g.restore();
    } else if (p.kind === 'spark') {
      const x = p.x + p.vx * age, y = p.y + p.vy * age + 0.5 * p.g * age * age, vy = p.vy + p.g * age;
      g.globalAlpha = 1 - q; g.strokeStyle = p.col; g.lineWidth = p.w; g.beginPath(); g.moveTo(x, y); g.lineTo(x - p.vx * 0.03, y - vy * 0.03); g.stroke();
    } else if (p.kind === 'casing' || p.kind === 'debris') {
      let x = p.x + p.vx * age, y = p.y + p.vy * age + 0.5 * (p.g || 600) * age * age; const fl = p.floor ?? Infinity;
      if (y > fl) { y = fl; x = p.x + p.vx * Math.min(age, 0.3); }
      g.globalAlpha = q > 0.7 ? (1 - q) / 0.3 : 1; g.save(); g.translate(x, y); g.rotate(p.rot + (y < fl ? p.spin * age : 0));
      g.fillStyle = p.kind === 'casing' ? C.brass : p.col; g.fillRect(-p.s / 2, -p.s / 3, p.s, p.s * (p.kind === 'casing' ? 0.45 : 0.66)); g.restore();
    } else if (p.kind === 'ring') {
      const r = p.r + p.grow * Math.sqrt(q); g.globalAlpha = p.a * (1 - q);
      if (p.fill) { g.fillStyle = p.col; g.beginPath(); g.ellipse(p.x, p.y, r, r * p.flat, 0, 0, 7); g.fill(); }
      else { g.strokeStyle = p.col; g.lineWidth = 3 * (1 - q) + 1; g.beginPath(); g.ellipse(p.x, p.y, r, r * p.flat, 0, 0, 7); g.stroke(); }
    } else if (p.kind === 'streak') {
      g.globalAlpha = p.a * (1 - q); g.strokeStyle = p.col; g.lineWidth = p.w * (1 + q * 2); g.beginPath(); g.moveTo(p.x, p.y - q * 6); g.lineTo(p.x2, p.y2 - q * 6); g.stroke();
    }
  }
  g.globalAlpha = 1;
}
export const clear = () => { parts.length = 0; };
export const count = () => parts.length;
