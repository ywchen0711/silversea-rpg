// node tools/rpgsim.mjs [from] [to] [runs] — 無頭模擬 RPG 版：每場任務走一趟場景（隨機遇敵若干場，耐久不回復，用修理包），
// 最後打關鍵戰。雙方都用電腦的選擇。報告：關鍵戰勝率、遇敵勝率、結束時隊伍等級、平均戰鬥時間（秒）。
import { CAMPAIGN, JOINERS } from '../js/campaign.js?v=43';
import { enemyKit, rng } from '../js/mapgen.js?v=43';
import { learn } from '../js/rules.js?v=43';
import { START, PILOTS } from '../js/data.js?v=43';
import { fighter, newBattle, tick, beginTurn, autoAct, outcome, up, setRandom, rewards, restBeforeKey } from '../js/rpg/atb.js?v=43';
import { makeField, formation } from '../js/rpg/field.js?v=43';

const [from = 0, to = CAMPAIGN.length - 1, runs = 4] = process.argv.slice(2).map(Number);
const ROLE = { kai: 'assault', sera: 'sniper', barto: 'heavy', holt: 'heavy', dora: 'heavy', theo: 'sniper', alex: 'brawler', rein: 'brawler' };
function rosterAt(i) {
  const out = START.roster.map((r) => r.pilot);
  for (let k = 0; k <= i; k++) { const M = CAMPAIGN[k]; for (const id of M.joinBefore || []) out.push(id); if (k < i) { for (const id of M.join || []) out.push(id); for (const id of M.leave || []) out.splice(out.indexOf(id), 1); } }
  return [...new Set(out)];
}
function kitFor(id, tier, R) { if (tier <= 1 && START.roster.find((r) => r.pilot === id)) return START.roster.find((r) => r.pilot === id); if (tier <= 1 && JOINERS[id]) return JOINERS[id]; return { ...enemyKit(id === 'mirei' ? 'heli' : 'wanzer', tier, R, ROLE[id]), pilot: id }; }
function fight(party, foes, opt, R) {
  const B = newBattle(party, foes, opt); let n = 0;
  while (!outcome(B) && n++ < 4000) { const u = tick(B, 0.1); if (!u) continue; beginTurn(B, u); if (up(u)) autoAct(B, u, opt.inv); else u.atb = 0; }
  if (outcome(B) === 'win') { rewards(B); for (const u of party) learn(u); }
  return { o: outcome(B) || 'timeout', t: B.t };
}
const lvs = {};
const pick4 = (r) => (r.includes('kai') ? ['kai', ...r.filter((x) => x !== 'kai').slice(-3)] : r.slice(-4));
const party0 = (i) => pick4(rosterAt(i)).map((id) => id + ':' + (lvs[id] ?? '-')).join(' ');
for (let i = from; i <= to; i++) {
  const M = CAMPAIGN[i]; let keyWins = 0, encW = 0, encN = 0, tSum = 0, tN = 0;
  const tier = Math.max(1, M.tier || 1);
  for (let r = 0; r < runs; r++) {
    const R = rng(1000 + i * 31 + r); setRandom(R);
    const ids = pick4(rosterAt(i)), inv = { kit: 3 + tier, revive: tier >= 3 ? 1 : 0 };
    const party = ids.map((id) => fighter({ ...kitFor(id, tier, R), pilot: id, lv: lvs[id] ?? Math.max(PILOTS[id]?.lv || 1, ...Object.values(lvs).map((v) => v - 2), 1), exp: 0 }, 'p'));
    const F = makeField(M, M.seed + r);
    for (let e = 0; e < 5; e++) {
      for (const u of party) { u.atb = R() * 60; u.spUsed = false; u.will = 100; u.buf = {}; u.st = {}; }
      const foes = formation(F, R).map((k) => fighter(k, 'e'));
      const res = fight(party, foes, { inv }, R); encN++; if (res.o === 'win') encW++; tSum += res.t; tN++;
      for (const u of party) if (!up(u)) u.hpN = Math.round(u.mhp * 0.2); // 自動戰鬥之後假設用了重啟
    }
    for (const u of party) { u.atb = R() * 60; u.spUsed = false; u.will = 100; u.buf = {}; u.st = {}; }
    restBeforeKey(party);
    const key = F.keyTeam.map((k) => fighter(k, 'e', { boss: !!k.boss }));
    const res = fight(party, key, { inv, boss: true }, R); if (res.o === 'win') keyWins++; tSum += res.t; tN++;
    if (r === runs - 1) for (const u of party) lvs[u.pilot] = u.lv;
  }
  console.log(`${String(i + 1).padStart(2)} ${M.id.padEnd(5)} T${tier} eLv${M.lv}  key ${Math.round(keyWins / runs * 100)}%  enc ${Math.round(encW / encN * 100)}%  avg ${Math.round(tSum / tN)}s  party lv ${party0(i)}`);
}
