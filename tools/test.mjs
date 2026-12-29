// node tools/test.mjs — 銀海戰記：資料、劇情、羈絆對話的檢查，然後每場任務都生成一次地圖。
import fs from 'fs';
import { START, ITEM, PILOTS } from '../js/data.js?v=40';
import { CAMPAIGN, CHAPTERS, FACTIONS, JOINERS } from '../js/campaign.js?v=40';
import { buildMission } from '../js/mapgen.js?v=40';
import { weight, power } from '../js/rules.js?v=40';
import { STORY } from '../js/story/index.js?v=40';
import { BONDS } from '../js/bonds.js?v=40';
import { check, parse, FACE } from '../js/talk.js?v=40';
import { TALENT } from '../js/pilotstats.js?v=40';
import { SIG } from '../js/sig3d.js?v=40';
let bad = 0; const no = (m) => { console.log('BAD', m); bad++; };
const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1');
// gear
for (const k of [...START.roster, ...Object.values(JOINERS)]) { for (const s of ['body', 'armL', 'armR', 'legs', 'wL', 'wR', 'sh', 'acc']) if (k[s] && !ITEM[k[s]]) no('item ' + k[s] + ' of ' + k.pilot); if (ITEM[k.body] && weight(k) > power(k)) no(`overweight ${k.pilot} ${weight(k)}/${power(k)}`); if (!PILOTS[k.pilot]) no('pilot ' + k.pilot); if (!TALENT[k.pilot]) no('talent ' + k.pilot); if (!SIG[k.pilot] && k.pilot !== 'theo') no('sig ' + k.pilot); }
// missions
for (const [i, M] of CAMPAIGN.entries()) {
  if (!CHAPTERS[M.ch]) no('chapter of ' + M.id);
  const st = STORY.m[M.id]; if (!st?.brief?.zh?.length || !st?.after?.zh?.length) no('story of ' + M.id);
  for (const id of [...(M.join || []), ...(M.joinBefore || [])]) if (!JOINERS[id] && !START.roster.some((r) => r.pilot === id)) no('joiner ' + id);
  for (const p of [M.boss?.pilot, ...(M.named || []).map((n) => n.pilot)].filter(Boolean)) { if (!PILOTS[p]) no('pilot ' + p); if (!TALENT[p]) no('talent ' + p); }
  const fac = FACTIONS[M.faction]; if (!fac) { no('faction ' + M.faction); continue; }
  if (!PILOTS[fac.pilot(() => 0.5)]) no('faction pilot ' + M.faction);
  try { const b = buildMission({ ...M, paint: fac.paint, pilot: (cls, R) => fac.pilot(R) }); if (!b.p.length || !b.foes.length) no('empty map ' + M.id); if (M.obj === 'boss' && !b.foes.some((f) => f.boss)) no('no boss ' + M.id); } catch (e) { no('map ' + M.id + ': ' + e.message); }
}
for (const M of CAMPAIGN) { const m = STORY.m[M.id]; if (!m.recap) console.log('  no recap', M.id); if (!m.battle) console.log('  no battle lines', M.id); for (const k of Object.keys(m.battle || {})) if (!['start', 'turn3', 'boss'].includes(k)) no('battle key ' + k + ' in ' + M.id); if (m.battle?.boss && !M.boss) no('boss lines without a boss in ' + M.id); }
for (let c = 0; c < CHAPTERS.length; c++) if (!STORY.intro[c]?.zh?.length) no('intro ' + c);
// every line of the story and the talks
const all = [...Object.values(STORY.intro).flatMap((x) => x.zh), ...Object.values(STORY.m).flatMap((m) => [...m.brief.zh, ...m.after.zh, ...Object.values(m.battle || {}).flat()]), ...BONDS.flatMap((b) => b.lines)];
for (const e of check(all)) no(e);
const speakers = new Set(); for (const l of all) { const L = parse(l); if (L.kind === 'say') speakers.add(L.who); }
for (const id of Object.values(FACE)) if (!fs.existsSync(`${root}/art/cut/${id}.webp`)) no('portrait ' + id);
for (const id of Object.values(FACE)) for (const m of ['smile', 'angry', 'sad', 'surprise']) if (!fs.existsSync(`${root}/art/cut/${id}_${m}.webp`)) no('expression ' + id + ' ' + m);
const moods = {}; for (const l of all) { const L = parse(l); if (L.kind === 'say' && L.face) moods[L.mood || 'plain'] = (moods[L.mood || 'plain'] || 0) + 1; } console.log('expressions:', JSON.stringify(moods));
console.log('speakers without portrait:', [...speakers].filter((w) => !FACE[w]).join(' '));
// flags that are tested but never set
const set = new Set(), used = new Set();
for (const l of all) { for (const m of l.matchAll(/flag:([a-z_]+)/g)) (l.startsWith('?|') ? set : used).add(m[1]); }
for (const f of used) if (!set.has(f)) no('flag never set: ' + f);
const ids = new Set(); for (const b of BONDS) { if (ids.has(b.id)) no('bond id ' + b.id); ids.add(b.id); }
console.log(`${CAMPAIGN.length} missions, ${all.length} lines, ${BONDS.length} talks`);
console.log(bad ? 'FAILED' : 'all ok');
process.exitCode = bad ? 1 : 0;
