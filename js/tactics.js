// 戰鬥的深度：駕駛的專屬技能、羈絆支援攻擊、掩護。
//   專屬技能：士氣到門檻（多半 120）就能用，一場一次，不花行動。
//   支援攻擊：攻擊者旁邊（相鄰）的同伴，跟攻擊者的羈絆 ≥ 3，就會一起開火（發數減半），每回合一次。
//   掩護：敵人攻擊一台機體已經受傷過半的同伴時，旁邊羈絆 ≥ 5、自己還健康的同伴會擋上去，每回合一次。
// 羈絆存的是每個人跟凱的關係（S.b）；兩個都不是凱的人，用兩人羈絆的平均。
import { alive, isStatic, dist, weaponsOf, canAttack, expected, addWill, PARTS, willOf } from './rules.js?v=23';

export const SUPPORT_BOND = 3, COVER_BOND = 5;
export function pairBond(bonds, a, b) {
  const v = (p) => (p === 'kai' ? 10 : bonds[p] || 0);
  if (a === 'kai') return v(b); if (b === 'kai') return v(a);
  return Math.floor((v(a) + v(b)) / 2);
}
const mates = (B, u) => B.units.filter((o) => o !== u && o.side === u.side && alive(o) && !o.obj && !isStatic(o));

// the skills: act(u, B) does it and returns the banner text; ok(u, B) says if it would do anything now
export const SP = {
  kai: { zh: '白鷗之翼', need: 120, desc: '三格內的同伴士氣 +10，這回合命中 +15。', ok: (u, B) => mates(B, u).some((o) => dist(o, u) <= 3),
    act: (u, B) => { for (const o of [u, ...mates(B, u).filter((o) => dist(o, u) <= 3)]) { addWill(o, o === u ? 0 : 10); o.buf.aim = 15; } } },
  sera: { zh: '晨星', need: 120, desc: '下一次攻擊必定命中，而且每一發都是爆擊。', act: (u) => { u.buf.sure = true; u.buf.crit = true; } },
  barto: { zh: '磐石', need: 115, desc: '直到下一個我方回合，受到的傷害減半。', act: (u) => { u.buf.rock = true; } },
  holt: { zh: '老兵的背影', need: 110, desc: '全體同伴士氣 +15。', act: (u, B) => { for (const o of mates(B, u)) addWill(o, 15); } },
  dora: { zh: '扳手', need: 110, desc: '修理相鄰的同伴（每個部位回復 25%，斷掉的手腳重新接上）。', ok: (u, B) => mates(B, u).some((o) => dist(o, u) <= 1 && PARTS.some((p) => o.hp[p] < o.max[p])),
    act: (u, B) => { for (const o of mates(B, u).filter((o) => dist(o, u) <= 1)) for (const p of PARTS) o.hp[p] = Math.min(o.max[p], o.hp[p] + Math.round(o.max[p] * 0.25)); } },
  theo: { zh: '靜默', need: 115, desc: '下一次攻擊必定命中。', act: (u) => { u.buf.sure = true; } },
  alex: { zh: '黑犬', need: 125, desc: '這回合攻擊之後還能再行動一次。', act: (u) => { u.buf.again = true; } },
  rein: { zh: '霜狼', need: 125, desc: '下一次攻擊的發數加倍。', act: (u) => { u.buf.twice = true; } },
  mirei: { zh: '信鴿', need: 110, desc: '這回合全體同伴移動力 +2。', act: (u, B) => { for (const o of [u, ...mates(B, u)]) o.buf.move = 2; } },
};
export const spOf = (u) => (u.side === 'p' && !u.obj ? SP[u.pilot] : null);
export const canSP = (u, B) => { const s = spOf(u); return !!s && !u.spUsed && willOf(u) >= s.need && (!s.ok || s.ok(u, B)); };
export function useSP(u, B) { const s = spOf(u); u.spUsed = true; s.act(u, B); return s; }
// the start of a side's turn: what lasts "this turn" or "until your next turn" wears off
export function newTurn(B, side) { for (const u of B.units.filter((o) => o.side === side)) { delete u.buf.aim; delete u.buf.move; delete u.buf.rock; delete u.buf.again; u.supported = false; u.covered = false; } }

// who joins in when u attacks d: the best adjacent friend with the bond and a weapon that reaches (half the shots)
export function supporter(B, bonds, u, d) {
  if (u.side !== 'p' || u.obj || !alive(d)) return null;
  let best = null;
  for (const o of mates(B, u)) {
    if (o.supported || o.st?.stun || dist(o, u) > 1 || pairBond(bonds, o.pilot, u.pilot) < SUPPORT_BOND) continue;
    for (const w of weaponsOf(o)) {
      if (w.slot === 'sh' || !canAttack(o, w, d)) continue;
      const e = expected(o, w, d, B.map);
      if (!best || e > best.e) best = { u: o, w: { ...w, half: true }, e };
    }
  }
  return best;
}
// who steps in front of d when an enemy attacks it
export function coverer(B, bonds, a, d) {
  if (a.side !== 'e' || d.side !== 'p' || d.obj || d.hp.body / d.max.body > 0.5) return null;
  return mates(B, d).filter((o) => !o.covered && dist(o, d) <= 1 && o.hp.body / o.max.body > 0.6 && pairBond(bonds, o.pilot, d.pilot) >= COVER_BOND)
    .sort((x, y) => y.hp.body - x.hp.body)[0] || null;
}
