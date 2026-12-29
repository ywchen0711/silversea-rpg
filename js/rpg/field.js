// 場景探索的資料：每場任務一張長地圖（下方出發，上方是目標），寶箱、隨機遇敵的敵人編隊、最後的關鍵戰。
import { buildMission, enemyKit, rng } from '../mapgen.js?v=46';
import { TERRAIN } from '../data.js?v=46';
import { FACTIONS } from '../campaign.js?v=46';

export const passable = (map, x, y) => !!map[y]?.[x] && !TERRAIN[map[y][x]].block && !TERRAIN[map[y][x]].water;

// the field of a mission: a longer map of its setting
export function makeField(M, seed = M.seed || 1) {
  const fac = FACTIONS[M.faction || 'alliance'];
  const W = Math.max(14, (M.size?.[0] || 14) + 2), H = Math.max(24, (M.size?.[1] || 11) * 2 + 4);
  const b = buildMission({ ...M, seed, size: [W, H], slots: 1, paint: fac.paint, pilot: (cls, R) => fac.pilot(R), obj: 'all', n: (M.n || 5) + 2 });
  const map = b.map, R = rng(seed * 7 + 3);
  const start = b.p[0] || [Math.floor(W / 2), H - 1];
  // the goal: the commander's square, or the far end
  const boss = b.foes.find((f) => f.boss) || null;
  const named = b.foes.filter((f) => !f.boss && f.lv > (M.lv || 1) + 1);
  const grunts = b.foes.filter((f) => !f.boss && !named.includes(f));
  let goal = boss ? [boss.x, boss.y] : null;
  if (!goal) { for (let y = 0; y < 4 && !goal; y++) for (let k = 0; k < W && !goal; k++) { const x = (Math.floor(W / 2) + (k % 2 ? -1 : 1) * Math.ceil(k / 2) + W) % W; if (passable(map, x, y)) goal = [x, y]; } }
  // the key battle at the goal: the commander and the officers, or the strongest of the rest
  const keyTeam = boss ? [boss, ...named].slice(0, 3) : [...named, ...grunts.sort((a, c) => c.lv - a.lv)].slice(0, 3);
  // 隨機遇敵的敵人池：任務本身的雜兵再加一批同陣營、同世代的（另一個種子），湊到六到八種，野外不會一直是同三台
  const pool = grunts.length ? [...grunts] : b.foes.filter((f) => !f.boss);
  const sig = (f) => [f.cls, f.body, f.wR, f.wL, f.sh, f.legs].join('/');
  for (let k = 1; k <= 3 && pool.length < 6; k++) {
    const b2 = buildMission({ ...M, seed: seed * 13 + k * 101, size: [W, H], slots: 1, paint: fac.paint, pilot: (cls, R2) => fac.pilot(R2), obj: 'all', n: (M.n || 5) + 2, boss: null, named: null });
    for (const f of b2.foes) if (!f.boss && f.lv <= (M.lv || 1) + 1 && pool.length < 8 && !pool.some((o) => sig(o) === sig(f))) pool.push(f);
  }
  // supply crates: off the straight way up
  const chests = [];
  for (let k = 0; k < 200 && chests.length < 3; k++) {
    const x = Math.floor(R() * W), y = Math.floor(3 + R() * (H - 6));
    if (!passable(map, x, y) || Math.abs(x - start[0]) < 3 || chests.some((c) => Math.abs(c.x - x) + Math.abs(c.y - y) < 6) || (goal && Math.abs(goal[0] - x) + Math.abs(goal[1] - y) < 4)) continue;
    chests.push({ x, y, open: false });
  }
  return { map, start, goal, keyTeam, pool, chests, W, H, fac, tier: M.tier || 1, lv: M.lv || 1, boss: !!boss };
}
// a random group: two to four from the pool, at the mission's level
export function formation(F, R = Math.random) {
  const n = Math.min(4, 2 + Math.floor(R() * R() * 3));
  const out = [];
  for (let k = 0; k < n; k++) { const f = F.pool[Math.floor(R() * F.pool.length)]; out.push({ ...f, lv: Math.max(1, f.lv - 2 + Math.floor(R() * 2)) }); }
  return out;
}
// what is in a crate
export function crateLoot(F, R = Math.random) {
  const r = R();
  if (r < 0.35) return { item: 'kit', n: 2 };
  if (r < 0.5) return { item: F.tier >= 3 ? 'revive' : 'ammo', n: 1 };
  if (r < 0.65) return { item: 'ammo', n: 1 };
  if (r < 0.8) { const k = enemyKit('wanzer', Math.min(10, F.tier + 1), R); const id = [k.wR, k.sh, k.body].filter(Boolean)[Math.floor(R() * 2)]; return id ? { part: id } : { money: 300 * F.tier }; }
  return { money: 250 * F.tier + Math.floor(R() * 200) };
}
// a path over the field (breadth first), for walking to a tapped square
export function pathTo(map, from, to, blocked = () => false) {
  const W = map[0].length, H = map.length, key = (x, y) => y * W + x, prev = new Map([[key(from.x, from.y), null]]), q = [[from.x, from.y]];
  while (q.length) {
    const [x, y] = q.shift(); if (x === to.x && y === to.y) break;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H || prev.has(key(nx, ny)) || !passable(map, nx, ny) || blocked(nx, ny)) continue; prev.set(key(nx, ny), key(x, y)); q.push([nx, ny]); }
  }
  if (!prev.has(key(to.x, to.y))) return null;
  const path = []; let k = key(to.x, to.y);
  while (k !== key(from.x, from.y)) { path.unshift({ x: k % W, y: Math.floor(k / W) }); k = prev.get(k); }
  return path;
}
