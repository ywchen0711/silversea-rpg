// FF6 式的 ATB 戰鬥：純邏輯，不畫圖（atb3d.js 畫、main.js 接玩家的指令）。
// 每台機體一條時間槽，滿了就能行動。我方行動時時間停住（等待模式）。
// 數值沿用鋼魂戰線的零件：耐久是四個部位的總和，命中與傷害用 rules.js 的公式（駕駛能力、熟練度、裝甲、士氣都算）。
import { makeUnit, weaponsOf, hitChance, hitDamage, canHit, weight, power, loadEva, addWill, willOf, pickPart, isAir } from '../rules.js?v=46';
import { ITEM, PILOTS } from '../data.js?v=46';
import { statPts, profGroup } from '../pilotstats.js?v=46';

const MAP = [['.']]; // 戰鬥不看地形：所有人都站在同一格平地上
let rnd = Math.random;
export const setRandom = (f) => { rnd = f || Math.random; };
const pick = (a) => a[Math.floor(rnd() * a.length)];

// 範圍武器：打敵方全體，每個目標發數減半
export const AOE = new Set(['flamer', 'grenade', 'mortar', 'cluster', 'rocketpod', 'howitzer']);
export const isAoe = (w) => AOE.has(w.w.fam);

export const ITEMS = {
  kit: { zh: '修理包', price: 300, desc: '一台機體回復 40% 耐久。', target: 'ally' },
  kit2: { zh: '大型修理包', price: 900, desc: '一台機體回復全部耐久。', target: 'ally', tier: 4 },
  ammo: { zh: '彈藥箱', price: 400, desc: '一台機體的肩部武器彈藥補滿。', target: 'ally' },
  revive: { zh: '緊急重啟', price: 1200, desc: '讓大破的機體重新啟動，回復 30% 耐久。', target: 'down' },
  team: { zh: '野戰整備車', price: 2600, desc: '全體回復 30% 耐久。', target: 'none', tier: 3 },
};

// 戰鬥中的一台機體
export function fighter(kit, side, extra = {}) {
  const u = makeUnit(kit, side, 0, 0, extra);
  u.name = PILOTS[kit.pilot]?.zh || '敵機';
  const parts = ['body', 'armL', 'armR', 'legs'];
  const lvK = 1 + (u.lv - 1) * 0.05;
  u.mhp = Math.round(parts.reduce((s, p) => s + u.max[p], 0) * lvK * (extra.boss ? 1.45 : 1));
  u.hpN = extra.hpN != null ? Math.min(extra.hpN, u.mhp) : u.mhp;
  // arms and legs have their own strength (scaled like the whole); the body follows the whole machine
  for (const p of ['armL', 'armR', 'legs']) { u.max[p] = Math.round(u.max[p] * lvK * (extra.boss ? 1.45 : 1)); u.hp[p] = u.max[p]; }
  syncBody(u);
  if (extra.ammo != null) u.ammo = extra.ammo;
  u.maxAmmo = u.sh ? ITEM[u.sh].ammo + (ITEM[u.acc]?.ammo || 0) : 0;
  const legs = ITEM[u.legs] || {}, over = ITEM[u.body]?.power && weight(kit) > power(kit) ? 6 : 0;
  u.spd = Math.max(6, 8 + (legs.move || 3) * 2.4 + (legs.eva || 0) * 0.35 + statPts(u, 'ctl') * 0.45 + loadEva(kit) - over);
  u.atb = rnd() * 60;
  return u;
}
export const up = (u) => u.hpN > 0;
// the body part shows how worn the machine is; it is wrecked only when the machine is down
export function syncBody(u) { u.hp.body = u.hpN > 0 ? Math.max(1, Math.round(u.max.body * u.hpN / u.mhp)) : 0; }
// repairs mend the arms and legs too (a wrecked part comes back)
export function mend(u, frac) { for (const p of ['armL', 'armR', 'legs']) u.hp[p] = Math.min(u.max[p], u.hp[p] + Math.round(u.max[p] * frac)); syncBody(u); }
export const PART_ZH = (u, p) => (p === 'body' ? '機身' : p === 'legs' ? (isAir(u) ? '旋翼' : u.cls && u.cls !== 'wanzer' ? '驅動' : '腿部') : (u.cls && u.cls !== 'wanzer' ? (p === 'armL' ? '左武裝' : '右武裝') : p === 'armL' ? '左臂' : '右臂'));
export const brokenParts = (u) => ['armR', 'armL', 'legs'].filter((p) => u.hp[p] <= 0);

// 一次攻擊：每一發各自擲命中，傷害照 rules.js 算；回傳每一發的結果，給畫面演出
function shotsAt(a, w, d, mul = 1, opt = {}) {
  const out = [];
  if (!canHit(a, w, d)) return out;
  const n = Math.max(1, Math.ceil(w.w.shots * mul)) * (a.buf.twice ? 2 : 1);
  const pct = a.buf.sure ? 100 : hitChance(a, w, d, MAP);
  const crit0 = Math.max(1, 4 + (w.w.crit || 0) + (statPts(a, 'luk') - 8) * 0.5 - (statPts(d, 'luk') - 8) * 0.3);
  const pg = profGroup(w.w); if (a.prof && side(a) === 'p') a.prof[pg] = (a.prof[pg] || 0) + 3;
  for (let i = 0; i < n && up(d); i++) {
    if (rnd() * 100 >= pct) { out.push({ d, miss: true }); continue; }
    const crit = !!(a.buf.crit || rnd() * 100 < crit0);
    let dmg = hitDamage(a, w, d, 'body') * (0.9 + rnd() * 0.2) * (crit ? 1.5 : 1) * (opt.power || 1);
    if (d.guard) dmg *= 0.5;
    dmg = Math.max(1, Math.round(dmg));
    d.hpN = Math.max(0, d.hpN - dmg);
    // the shot lands on a part: an arm or the legs can be wrecked on their own
    const part = pickPart(d), h = { d, dmg, crit, part };
    if (part !== 'body') {
      const before = d.hp[part]; d.hp[part] = Math.max(0, before - dmg);
      if (before > 0 && d.hp[part] === 0) { h.broke = true; if (part === 'legs' && isAir(d)) { d.hpN = 0; h.crash = true; } }
    }
    syncBody(d); h.hp = { ...d.hp };
    if (w.w.burn && rnd() < w.w.burn) { d.st.burn = 2; h.burn = true; }
    if (w.w.stun && rnd() < w.w.stun) { d.st.stun = 1; h.stun = true; }
    out.push(h);
    if (a.prof && side(a) === 'p') a.prof[pg] += 1;
  }
  return out;
}
const side = (u) => u.side;

// the battle
export function newBattle(party, foes, opt = {}) {
  return { party, foes, all: [...party, ...foes], log: [], boss: !!opt.boss, bonds: opt.bonds || {}, over: null, t: 0 };
}
export const foesOf = (B, u) => (u.side === 'p' ? B.foes : B.party).filter(up);
export const friendsOf = (B, u) => (u.side === 'p' ? B.party : B.foes).filter(up);

// time passes: every gauge fills; returns the first unit that is ready (or null)
export function tick(B, dt) {
  B.t += dt;
  for (const u of B.all) {
    if (!up(u) || u.atb >= 100) continue;
    u.atb = Math.min(100, u.atb + u.spd * 1.8 * (u.hp.legs <= 0 ? 0.6 : 1) * dt * (u.st.stun ? 0.3 : 1) * (u.buf.haste ? 1.5 : 1));
  }
  return B.all.find((u) => up(u) && u.atb >= 100) || null;
}
// the start of a unit's turn: what lasted "until your next turn" wears off, fire burns
export function beginTurn(B, u) {
  u.guard = false; delete u.buf.rock; delete u.buf.aim; u.supported = false; u.covered = false;
  const ev = [];
  if (u.st.burn) { const d = Math.max(4, Math.round(u.mhp * 0.05)); u.hpN = Math.max(0, u.hpN - d); syncBody(u); u.st.burn--; if (!u.st.burn) delete u.st.burn; ev.push({ kind: 'burn', u, dmg: d }); }
  if (u.st.stun) { u.st.stun--; if (!u.st.stun) delete u.st.stun; }
  return ev;
}
const endTurn = (u) => { u.atb = 0; delete u.buf.haste; };

// a friend steps in front of someone badly hurt
function coverFor(B, a, d) {
  if (a.side !== 'e' || d.side !== 'p' || d.hpN / d.mhp > 0.5) return d;
  const c = friendsOf(B, d).filter((o) => o !== d && !o.covered && o.hpN / o.mhp > 0.6 && pairBond(B.bonds, o.pilot, d.pilot) >= COVER_BOND).sort((x, y) => y.hpN - x.hpN)[0];
  if (!c) return d; c.covered = true; return c;
}
export const SUPPORT_BOND = 3, COVER_BOND = 5;
export function pairBond(bonds, a, b) {
  const v = (p) => (p === 'kai' ? 10 : bonds[p] || 0);
  if (a === 'kai') return v(b); if (b === 'kai') return v(a);
  return Math.floor((v(a) + v(b)) / 2);
}

// morale after an attack: hits +2 (at most +8), a kill +10; whoever is hit and stands +1; a fallen friend: -4, or +10 if close
function moraleAfter(B, a, hits) {
  const got = hits.filter((h) => !h.miss).length;
  const killed = [...new Set(hits.map((h) => h.d))].filter((d) => !up(d));
  addWill(a, Math.min(8, got * 2) + killed.length * 10);
  for (const d of new Set(hits.filter((h) => !h.miss).map((h) => h.d))) if (up(d)) addWill(d, 1);
  for (const d of killed) for (const o of B.all.filter(up)) {
    if (o.side === d.side) addWill(o, d.side === 'p' && pairBond(B.bonds, o.pilot, d.pilot) >= COVER_BOND ? 10 : d.boss ? -10 : -4);
    else addWill(o, d.boss ? 15 : 3);
  }
  return killed;
}

function expFor() {} // exp is shared at the end (rewards)

// ---------------------------------------------------------------- actions
// Every action returns a list of steps for the screen: { kind, a, w, hits, cover, support, text }
export function attack(B, a, wi, target) {
  const ws = weaponsOf(a), w = ws[wi] || ws[0];
  if (!w) { endTurn(a); return [{ kind: 'wait', a }]; }
  const steps = [];
  if (w.slot === 'sh') a.ammo--;
  let hits;
  if (isAoe(w)) hits = foesOf(B, a).flatMap((d) => shotsAt(a, w, d, 0.5));
  else {
    let d = up(target) ? target : pick(foesOf(B, a));
    const c = coverFor(B, a, d); const covered = c !== d ? { who: c, for: d } : null; d = c;
    hits = shotsAt(a, w, d);
    steps.push({ kind: 'attack', a, w, hits, cover: covered });
    hits.forEach((h) => (h.covered = !!covered));
  }
  if (isAoe(w)) steps.push({ kind: 'attack', a, w, hits, aoe: true });
  delete a.buf.sure; delete a.buf.crit; delete a.buf.twice;
  expFor(a, hits); const killed = moraleAfter(B, a, hits); steps[steps.length - 1].killed = killed;
  // a close friend joins in
  const d0 = hits[0]?.d;
  if (a.side === 'p' && d0 && up(d0) && !isAoe(w)) {
    const s = friendsOf(B, a).filter((o) => o !== a && !o.supported && !o.st.stun && pairBond(B.bonds, o.pilot, a.pilot) >= SUPPORT_BOND)
      .map((o) => ({ o, w: weaponsOf(o).filter((x) => x.slot !== 'sh' && canHit(o, x, d0)).sort((p, q) => q.w.dmg * q.w.shots - p.w.dmg * p.w.shots)[0] })).filter((x) => x.w)[0];
    if (s && rnd() < 0.3 + pairBond(B.bonds, s.o.pilot, a.pilot) * 0.05) {
      s.o.supported = true;
      const h2 = shotsAt(s.o, s.w, d0, 0.5); expFor(s.o, h2);
      steps.push({ kind: 'attack', a: s.o, w: s.w, hits: h2, support: a, killed: moraleAfter(B, s.o, h2) });
    }
  }
  endTurn(a);
  return steps;
}
export function defend(B, a) { a.guard = true; addWill(a, 5); endTurn(a); a.atb = 25; return [{ kind: 'defend', a }]; }
export function useItem(B, a, id, target, inv) {
  const it = ITEMS[id]; if (!it || !(inv[id] > 0)) return [{ kind: 'wait', a }];
  inv[id]--; const steps = [{ kind: 'item', a, id, target }];
  if (id === 'kit') { target.hpN = Math.min(target.mhp, target.hpN + Math.round(target.mhp * 0.4)); mend(target, 0.4); }
  if (id === 'kit2') { target.hpN = target.mhp; mend(target, 1); }
  if (id === 'ammo') target.ammo = target.maxAmmo;
  if (id === 'revive' && !up(target)) { target.hpN = Math.round(target.mhp * 0.3); mend(target, 0.3); target.atb = 0; target.st = {}; }
  if (id === 'team') for (const o of friendsOf(B, a)) { o.hpN = Math.min(o.mhp, o.hpN + Math.round(o.mhp * 0.3)); mend(o, 0.3); }
  endTurn(a); return steps;
}
export function flee(B, a) {
  endTurn(a);
  if (B.boss) return [{ kind: 'flee', a, ok: false }];
  const mine = friendsOf(B, a), theirs = foesOf(B, a);
  const k = 0.5 + (mine.reduce((s, u) => s + u.spd, 0) / mine.length - theirs.reduce((s, u) => s + u.spd, 0) / theirs.length) * 0.03;
  const ok = rnd() < Math.max(0.2, Math.min(0.9, k)); if (ok) B.over = 'fled';
  return [{ kind: 'flee', a, ok }];
}

// ---------------------------------------------------------------- signature skills (專屬技能): once a battle, at high morale
const best = (u, d) => weaponsOf(u).filter((x) => canHit(u, x, d)).sort((p, q) => q.w.dmg * q.w.shots - p.w.dmg * p.w.shots)[0];
export const SP = {
  kai: { zh: '白鷗之翼', need: 120, desc: '全體士氣 +10，命中 +15，並讓時間槽前進一半。', run: (B, u) => { for (const o of friendsOf(B, u)) { addWill(o, 10); o.buf.aim = 15; if (o !== u) o.atb = Math.min(99, o.atb + 50); } return []; } },
  sera: { zh: '晨星', need: 120, desc: '用最強的武器攻擊一個敵人：必定命中，每一發都是爆擊。', target: 'foe', run: (B, u, d) => { u.buf.sure = u.buf.crit = true; return null; } },
  barto: { zh: '磐石', need: 115, desc: '全體受到的傷害減半，直到各自的下一回合。', run: (B, u) => { for (const o of friendsOf(B, u)) o.buf.rock = true; return []; } },
  holt: { zh: '老兵的背影', need: 110, desc: '全體士氣 +15。', run: (B, u) => { for (const o of friendsOf(B, u)) addWill(o, 15); return []; } },
  dora: { zh: '扳手', need: 110, desc: '全體回復 30% 耐久，大破的同伴以 20% 重新啟動。', run: (B, u) => { for (const o of B.party) mend(o, 0.3); for (const o of B.party) { if (up(o)) o.hpN = Math.min(o.mhp, o.hpN + Math.round(o.mhp * 0.3)); else { o.hpN = Math.round(o.mhp * 0.2); o.atb = 0; } } return []; } },
  theo: { zh: '靜默', need: 115, desc: '狙擊一個敵人：必定命中，傷害 ×1.8。', target: 'foe', run: (B, u) => { u.buf.sure = true; u.buf.power = 1.8; return null; } },
  alex: { zh: '黑犬', need: 125, desc: '連續攻擊三次，每次挑一個敵人。', run: (B, u) => { const steps = []; for (let i = 0; i < 3 && foesOf(B, u).length; i++) { const d = pick(foesOf(B, u)), w = best(u, d); if (w) steps.push({ kind: 'attack', a: u, w, hits: shotsAt(u, w, d) }); } for (const s of steps) { expFor(u, s.hits); s.killed = moraleAfter(B, u, s.hits); } return steps; } },
  rein: { zh: '霜狼', need: 125, desc: '用最強的武器攻擊一個敵人，發數加倍。', target: 'foe', run: (B, u) => { u.buf.twice = true; return null; } },
  mirei: { zh: '信鴿', need: 110, desc: '全體加速：時間槽充得快一半，持續到各自行動。', run: (B, u) => { for (const o of friendsOf(B, u)) o.buf.haste = true; return []; } },
};
export const spOf = (u) => (u.side === 'p' ? SP[u.pilot] : null);
export const canSP = (u) => { const s = spOf(u); return !!s && !u.spUsed && willOf(u) >= s.need; };
export function useSP(B, u, target) {
  const s = spOf(u); u.spUsed = true;
  let steps = s.run(B, u, target);
  if (steps === null) { // a strike with the best weapon, the buffs just set
    const d = up(target) ? target : pick(foesOf(B, u)), w = best(u, d);
    const hits = w ? shotsAt(u, w, d, 1, { power: u.buf.power || 1 }) : [];
    delete u.buf.sure; delete u.buf.crit; delete u.buf.twice; delete u.buf.power;
    expFor(u, hits); steps = [{ kind: 'attack', a: u, w, hits, killed: moraleAfter(B, u, hits) }];
  }
  for (const o of B.all) syncBody(o);
  endTurn(u);
  return [{ kind: 'sp', a: u, sp: s }, ...steps];
}

// ---------------------------------------------------------------- the computer's choice (enemies, and the party on auto)
export function autoAct(B, u, inv = {}) {
  const foes = foesOf(B, u); if (!foes.length) { endTurn(u); return []; }
  if (u.side === 'p') {
    if (canSP(u) && (!['dora'].includes(u.pilot) || B.party.some((o) => o.hpN < o.mhp * 0.5))) return useSP(B, u, foes.sort((a, b) => a.hpN - b.hpN)[0]);
    const hurt = friendsOf(B, u).filter((o) => o.hpN < o.mhp * 0.3)[0];
    if (hurt && inv.kit > 0) return useItem(B, u, 'kit', hurt, inv);
    const down = B.party.find((o) => !up(o));
    if (down && inv.revive > 0 && rnd() < 0.6) return useItem(B, u, 'revive', down, inv);
  } else if (u.boss && willOf(u) >= 130 && !u.spUsed) { u.spUsed = true; u.buf.twice = true; }
  // the weapon and target that do the most damage, finishing someone off if it can
  let bestS = null;
  weaponsOf(u).forEach((w, wi) => {
    if (w.slot === 'sh' && foes.length < 2 && rnd() < 0.5 && !u.boss) return;
    const ts = isAoe(w) ? [foes] : foes.map((d) => [d]);
    for (const t of ts) {
      let s = 0; for (const d of t) if (canHit(u, w, d)) { const e = hitChance(u, w, d, MAP) / 100 * hitDamage(u, w, d, 'body') * w.w.shots * (isAoe(w) ? 0.5 : 1); s += Math.min(e, d.hpN) + (e >= d.hpN ? 40 : 0); }
      s *= 0.85 + rnd() * 0.3;
      if (!bestS || s > bestS.s) bestS = { s, wi, d: t[0] };
    }
  });
  if (!bestS) return defend(B, u);
  return attack(B, u, bestS.wi, bestS.d);
}
export function outcome(B) {
  if (B.over) return B.over;
  if (!B.foes.some(up)) return 'win';
  if (!B.party.some(up)) return 'lose';
  return null;
}
// rewards for a won battle
export function rewards(B) {
  // FF6 style: every machine still standing gets the same; less when far above the enemy
  const alive = B.party.filter(up), lvP = alive.reduce((t, u) => t + u.lv, 0) / Math.max(1, alive.length);
  const exp = Math.round(B.foes.reduce((t, u) => t + (6 + 2.5 * u.lv) * (u.boss ? 5 : 1) * Math.max(0.1, Math.min(2, 1 + (u.lv - lvP) * 0.25)), 0));
  const money = B.foes.reduce((t, u) => t + 40 + u.lv * 25 * (u.boss ? 5 : 1), 0);
  for (const u of alive) u.exp += exp;
  return { exp, money };
}
// 關鍵戰之前的緊急整備（像 FF6 的救援點）：補回一半損傷，倒下的以 30% 重啟，肩部彈藥補滿
export function restBeforeKey(party) {
  for (const u of party) { u.hpN = up(u) ? Math.round(u.hpN + (u.mhp - u.hpN) * 0.5) : Math.round(u.mhp * 0.3); mend(u, 0.5); u.ammo = u.maxAmmo; }
}
