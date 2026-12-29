// 鋼魂戰線 / Iron Front: the game. Title → briefing → battle (your turn, the enemy's turn) → debriefing → base
// (hangar and shop) → the next mission.
import { START, PILOTS, ITEM, TERRAIN, TXT, SKILLS, ALL_ITEMS } from './data.js?v=46';
import { makeUnit, alive, reach, weaponsOf, inRange, dist, hitChance, hitDamage, counterOf, fight, learn, weight, power, moveOf, evadeOf, PARTS, repair, canAttack, tickStatus, FIELD, fits, clsOf, isAir, isStatic, isVehicle, flankOf, hurtOf, loadEva, volley, willOf, addWill } from './rules.js?v=46';
import { CAMPAIGN, CHAPTERS, FACTIONS, JOINERS, scaleOf, patrol } from './campaign.js?v=46';
import { buildMission, OBJ_LOADOUT } from './mapgen.js?v=46';
import { STORY } from './story/index.js?v=46';
import { PEOPLE } from './lore.js?v=46';
import { plan } from './ai.js?v=46';
import { drawBattleFx, flyOf } from './render.js?v=46';
import * as B3 from './battle3d.js?v=46';
import * as Doll from './doll.js?v=46';
import { SCHEMES, schemeColour, GFX } from './mech3d.js?v=46';
import { SIG } from './sig3d.js?v=46';
import * as W3 from './world3d.js?v=46';
import * as Talk from './talk.js?v=46';
import { BONDS, bondOpen } from './bonds.js?v=46';
import { SP, spOf, canSP, useSP, newTurn, supporter, coverer, pairBond, COVER_BOND } from './tactics.js?v=46';
import * as ATB from './rpg/atb.js?v=46';
import { CAMP } from './rpg/camptalk.js?v=46';
import * as A3 from './rpg/atb3d.js?v=46';
import { makeField, formation, crateLoot, pathTo, passable } from './rpg/field.js?v=46';
import { sfx, setMute, muted, playMusic, setMusic, musicEnabled } from './sfx.js?v=46';
import { STATS, PROF, PROF_KEYS, RANKS, RANK_PTS, statShow, profRank } from './pilotstats.js?v=46';
const battleTrack = () => (B && B.M && CAMPAIGN.indexOf(B.M) >= Math.floor(CAMPAIGN.length / 2) ? 'battle2' : 'battle');

const $ = (s) => document.querySelector(s), cv = $('#cv'), g = cv.getContext('2d');
// 三個存檔欄位：第 1 格沿用原本的存檔；雲端同步時各格是不同的遊戲代號
const SLOTS = [{ key: 'silversea-rpg.save', game: 'silversea-rpg' }, { key: 'silversea-rpg.save2', game: 'silversea-rpg-2' }, { key: 'silversea-rpg.save3', game: 'silversea-rpg-3' }];
let slot = (() => { try { return Math.max(0, Math.min(2, +localStorage.getItem('silversea-rpg.slot') || 0)); } catch (e) { return 0; } })();
const setSlot = (i) => { slot = i; try { localStorage.setItem('silversea-rpg.slot', String(i)); } catch (e) { /* ignore */ } };
const readSlot = (i) => { try { return JSON.parse(localStorage.getItem(SLOTS[i].key)); } catch (e) { return null; } };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let S = null; // the saved game
const loadSave = () => readSlot(slot);
let prefs = Object.assign({ lang: 'zh', anim: true, auto: false }, (() => { try { return JSON.parse(localStorage.getItem('silversea-rpg.prefs')) || {}; } catch (e) { return {}; } })());
const savePrefs = () => { try { localStorage.setItem('silversea-rpg.prefs', JSON.stringify(prefs)); } catch (e) { /* ignore */ } };
let cloud = null;
const save = () => { try { const sl = SLOTS[slot]; S.savedAt = Date.now(); localStorage.setItem(sl.key, JSON.stringify(S)); cloud?.touch(sl.game, sl.key); } catch (e) { /* ignore */ } };
const T = () => TXT[prefs.lang], L = (o) => (prefs.lang === 'en' && o.en ? o.en : o.zh);
const pname = (u) => L(PILOTS[u.pilot]);
const iname = (id) => { const x = ITEM[id]; return x ? (x.zh ? L(x) : x.name) : T().none; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const colon = () => (prefs.lang === 'en' ? ': ' : '：');

// ---------------------------------------------------------------- canvas and camera
// The battlefield is a 3D scene (world3d.js) rendered small and blown up PX times, so it keeps its pixels.
// The 2D canvas on top only shows the side-on battle scene.
let curPx = 0, VW = 960, VH = 600, PX = 3, mode = 'title', B = null, scene = null;
const gl = $('#gl');
const fx = document.createElement('canvas'), fxg = fx.getContext('2d'); // shots and explosions over the 3D battle scene
const PL = { body: 'BODY', armL: 'ARM L', armR: 'ARM R', legs: 'LEGS' };
// short part names for the hit-point bars: a vehicle's are its hull, turret, mount and drive
const partLabels = (u) => (isVehicle(u) ? (prefs.lang === 'en' ? { body: 'HULL', armR: 'TURRET', armL: 'MOUNT', legs: isAir(u) ? 'ROTOR' : 'DRIVE' } : { body: '車體', armR: '砲塔', armL: '掛架', legs: isAir(u) ? '旋翼' : '驅動' }) : PL);
// 畫質：細緻 (預設，倒角、高解析貼圖、金屬反光、抗鋸齒) 或像素 (原本的像素風，比較省電)
GFX.hi = prefs.gfx !== 'pixel';
document.body.classList.toggle('fine', GFX.hi);
W3.init(gl);
function resize() {
  const r = $('#stage').getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
  VW = r.width; VH = r.height; cv.width = Math.round(VW * dpr); cv.height = Math.round(VH * dpr); cv.style.width = VW + 'px'; cv.style.height = VH + 'px';
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.imageSmoothingEnabled = false;
  PX = 1; // one scene pixel per screen pixel, so the machines show all their detail
  W3.resize(VW, VH, PX); curPx = PX;
}
const screenToTile = (cx, cy) => W3.pick(cx, cy);
// a word over a unit on the map, like the "Fire" when it shoots
function label(u, text, ms = 700, col) { B.labels.push({ u, text, col, until: performance.now() + ms }); }

// ---------------------------------------------------------------- the loop
function frame() {
  // whatever goes wrong in one frame, the next one still comes
  try { drawFrame(); } catch (e) { console.error(e); }
  requestAnimationFrame(frame);
}
function drawFrame() {
  if (mode === 'field' && FB) { const now = performance.now(); if (FB.walking && now - (FB.lastStep || now) > 4000 && !AB && $('#result').hidden && $('#story').hidden) { console.warn('walk watchdog'); FB.walking = false; FB.path = null; FB.lastStep = now; } FB.labels = FB.labels.filter((l) => now < l.until); if (curPx !== PX) { W3.resize(VW, VH, PX); curPx = PX; } W3.render(fieldHL(), { labels: FB.labels, noBars: true }); g.clearRect(0, 0, VW, VH); drawMarks(); cv.style.pointerEvents = 'none'; return; }
  if (mode === 'atb' && AB) { if (curPx !== 1) { W3.resize(VW, VH, 1); curPx = 1; } A3.render(g, VW, VH, { cursor: AB.cursor, acting: AB.acting }); cv.style.pointerEvents = 'auto'; return; }
  if ((mode === 'battle' || mode === 'scene') && B) {
    const now = performance.now(); B.labels = B.labels.filter((l) => now < l.until);
    if (!scene) W3.render(highlights(), { sel: B.sel, cursor: B.hover, labels: B.labels });
    // the battle scene is drawn finer than the map, one scene pixel per screen pixel
    const wantPx = scene ? 1 : PX; if (curPx !== wantPx) { W3.resize(VW, VH, wantPx); curPx = wantPx; }
    if (scene) {
      // the battle scene takes over the 3D view; the effects go on a canvas of the same small size, blown up
      scene.t = (now - scene.t0) / 1000; const A = B3.render(scene); panels();
      const { w, h } = W3.viewSize(); if (fx.width !== w || fx.height !== h) { fx.width = w; fx.height = h; }
      drawBattleFx(fxg, scene, A);
      g.clearRect(0, 0, VW, VH); g.imageSmoothingEnabled = false; g.drawImage(fx, 0, 0, w * curPx, h * curPx);
      cv.style.pointerEvents = 'auto';
    } else { g.clearRect(0, 0, VW, VH); cv.style.pointerEvents = 'none'; }
  } else { g.fillStyle = '#100e0c'; g.fillRect(0, 0, VW, VH); }
}
function highlights() {
  const h = new Map(), W = B.map[0].length;
  if (B.step === 'move' && B.reach) for (const t of B.reach.tiles) h.set(t.y * W + t.x, 'move');
  if (B.step === 'target' && B.wsel) { for (let y = 0; y < B.map.length; y++) for (let x = 0; x < W; x++) if (inRange(B.wsel.w, Math.abs(x - B.sel.x) + Math.abs(y - B.sel.y))) h.set(y * W + x, 'range'); for (const e of targets(B.sel, B.wsel)) h.set(e.y * W + e.x, 'att'); }
  if (B.peek) for (const t of B.peek.tiles) h.set(t.y * W + t.x, 'peek');
  for (const [x, y] of B.zone || []) if (!h.has(y * W + x)) h.set(y * W + x, 'zone');
  return h;
}

// ---------------------------------------------------------------- the campaign
const THEME_OF = { m1: 'plains', m2: 'harbor', m3: 'forest', m4: 'snow', m5: 'city', m6: 'fortress' };
const WX_OF = { m1: 'clear', m2: 'dusk', m3: 'dusk', m4: 'snow', m5: 'dusk', m6: 'dusk' };
const curTier = () => Math.max(1, ...CAMPAIGN.slice(0, Math.min(S.mi, CAMPAIGN.length - 1) + 1).map((m) => m.tier || 1));
// a mission, ready to fight: the map, where everyone starts, what has to be done
function prepare(M) {
  if (M.drawn) return { map: M.map, p: M.p, foes: M.foes, objs: [], zone: [], reinf: [], win: { type: M.win, turns: 0 }, weather: WX_OF[M.id] || 'dusk', theme: THEME_OF[M.id] || 'hills' };
  const fac = FACTIONS[M.faction || 'alliance'];
  const built = buildMission({ ...M, paint: fac.paint, pilot: (cls, R) => fac.pilot(R) });
  return { ...built, weather: M.weather || 'clear', theme: M.theme };
}
const storyOf = (M) => ({ brief: STORY.m[M.id]?.brief || M.brief, after: STORY.m[M.id]?.after || M.after, battle: STORY.m[M.id]?.battle || {} });
// in-battle lines (start, turn3, boss), each said once; the battle waits for them
async function say(key) {
  if (!B || B.M.patrol || B.said[key]) return; B.said[key] = true;
  const ls = storyOf(B.M).battle[key]; if (!ls?.length) return;
  const was = B.busy; B.busy = true; await story(ls); B.busy = was;
}
const lines = (o) => (o ? L(o) || [] : []);
function objText(win) {
  const t = T();
  switch (win.type) {
    case 'boss': { const b = B?.units.find((u) => u.boss) || null; return t.winBoss(b ? pname(b) : t.boss); }
    case 'defend': return t.objDefend(win.turns);
    case 'survive': return t.objSurvive(win.turns);
    case 'escort': return t.objEscort;
    case 'reach': return t.objReach;
    case 'destroy': return t.objDestroy(B ? B.units.filter((u) => u.side === 'e' && u.obj).length : '');
    default: return t.objAll;
  }
}
function title() {
  mode = 'title'; hideAll(); playMusic('title'); const t = T(), en = prefs.lang === 'en';
  const when = (ms) => { if (!ms) return ''; const d = new Date(ms); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
  const slotsHtml = SLOTS.map((_, i) => { const sv = readSlot(i), M = sv && CAMPAIGN[Math.min(sv.mi, CAMPAIGN.length - 1)];
    return `<div class="saveslot${i === slot ? ' cur' : ''}"><button class="big ${sv ? '' : 'ghost'}" data-act="${sv ? 'continue' : 'new'}" data-slot="${i}">${en ? 'Slot' : '存檔'} ${i + 1}${sv ? `・${t.cont}` : `・${t.start}`}<small>${sv ? `${esc(L(CHAPTERS[M.ch]))}・${t.mission} ${Math.min(sv.mi + 1, CAMPAIGN.length)}・${esc(L(M))}${sv.savedAt ? '　' + when(sv.savedAt) : ''}` : en ? '(empty)' : '（空的）'}</small></button>${sv ? `<button class="small slotx" data-act="slotnew" data-slot="${i}" title="${en ? 'Start over in this slot' : '在這格重新開始'}">${en ? 'New' : '重新開始'}</button><button class="small slotx" data-act="slotdel" data-slot="${i}">${en ? 'Delete' : '刪除'}</button>` : ''}</div>`; }).join('');
  $('#screen').innerHTML = `<div class="title"><div class="tcast">${['rein', 'kai', 'sera'].map((k) => `<img src="${Talk.facePath(k)}" alt="">`).join('')}</div><div class="logo">${t.title}</div><p>${t.sub}</p>
    <div class="saveslots">${slotsHtml}</div><button class="small" data-act="gfx">🎨 ${prefs.lang === 'en' ? (GFX.hi ? 'Graphics: detailed' : 'Graphics: pixel') : (GFX.hi ? '畫質：細緻' : '畫質：像素')}</button><button class="small" data-act="codex">📖 ${prefs.lang === 'en' ? 'Archive' : '資料庫'}</button><button class="small" data-act="music">🎵 ${prefs.lang === 'en' ? (musicEnabled() ? 'Music: on' : 'Music: off') : (musicEnabled() ? '音樂：開' : '音樂：關')}</button><a class="small" href="gallery.html" style="display:inline-block;margin-left:8px;color:#b8c0a0">🖼 ${prefs.lang === 'en' ? 'Art gallery' : '美術圖鑑'}</a></div>`;
  $('#screen').hidden = false;
}
// 戰史資料庫：全螢幕框架打開，關掉後回到原本的畫面
function openCodex() {
  if (document.getElementById('codexFrame')) return;
  const f = document.createElement('iframe'); f.id = 'codexFrame'; f.src = 'codex.html?v=25';
  f.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;border:0;z-index:200;background:#121418';
  document.body.appendChild(f); sfx('click');
}
window.addEventListener('message', (e) => { if (e.data && e.data.ifCodex === 'close') { const f = document.getElementById('codexFrame'); if (f) f.remove(); } });
function newGame() { S = Talk.ensure({ mi: 0, money: START.money, roster: START.roster.map((r) => ({ ...r, lv: PILOTS[r.pilot].lv, exp: 0 })), inv: { ...START.inv }, patrols: 0, chSeen: -1, away: {}, seen: {} }); save(); briefing(); }

// ---------------------------------------------------------------- the story between battles
async function story(ls) {
  await Talk.play($('#story'), S, ls || [], { tap: T().tap, onPick: save, sfx });
}
async function chapterCard(ch) {
  hideAll(); mode = 'brief'; playMusic('brief');
  $('#screen').innerHTML = `<div class="brief chap"><h1>${esc(L(CHAPTERS[ch]))}</h1></div>`; $('#screen').hidden = false;
  await wait(400); await story(lines(STORY.intro[ch]));
}
function addPilot(id) {
  if (S.roster.some((r) => r.pilot === id)) return;
  const back = S.away && S.away[id];
  if (back) { delete S.away[id]; S.roster.push({ ...back, lv: Math.max(back.lv, scaleOf(S.mi).lv + 1) }); }
  else if (JOINERS[id]) S.roster.push({ ...JOINERS[id], lv: Math.max(PILOTS[id].lv, scaleOf(S.mi).lv + 3), exp: 0 });
  else return;
  save();
  banner(T().joined(L(PILOTS[id])));
  return true;
}
function removePilot(id) {
  const i = S.roster.findIndex((r) => r.pilot === id); if (i < 0) return;
  const r = S.roster[i];
  // 會回來的人帶著自己的機體走；不會回來的人（霍特），機體留給隊上
  if (['barto', 'alex'].includes(id)) { S.away = S.away || {}; S.away[id] = { ...r }; }
  else for (const s of ['body', 'armL', 'armR', 'legs', 'wL', 'wR', 'sh', 'acc']) if (r[s] && ITEM[r[s]]?.price) S.inv[r[s]] = (S.inv[r[s]] || 0) + 1;
  S.roster.splice(i, 1); S.deploy = null; hsel = 0; save();
  banner(T().left(L(PILOTS[id])));
}
async function briefing() {
  const M = CAMPAIGN[S.mi];
  // a new chapter opens with its title and a page from the war
  if (M.ch !== S.chSeen) { S.chSeen = M.ch; save(); await chapterCard(M.ch); const nf = newFaces(M.ch).filter((id) => !(M.joinBefore || []).includes(id)); if (nf.length) await showPeople(nf, M.ch === 0 ? '登場人物' : '本章登場人物', { short: true, upto: M.ch }); }
  const joinedB = (M.joinBefore || []).filter((id) => addPilot(id));
  if (joinedB.length) await showPeople(joinedB, '新隊員加入', { join: true });
  hideAll(); mode = 'brief'; playMusic('brief');
  $('#screen').innerHTML = `<div class="brief"><small>${esc(L(CHAPTERS[M.ch]))}・${T().mission} ${S.mi + 1}</small><h1>${esc(L(M))}</h1></div>`; $('#screen').hidden = false;
  await story(lines(storyOf(M).brief));
  camp();
}


// ================================================================ 劇情與人物的說明、目前要做什麼
const ALL_PEOPLE = PEOPLE.flatMap((g) => g.items);
const personOf = (id) => ALL_PEOPLE.find((p) => p.id === id || p.pilot === id);
// how far the story has gone: lore paragraphs unlock by the chapter of the last finished mission (no spoilers)
const doneCh = () => (S.mi > 0 ? CAMPAIGN[Math.min(S.mi, CAMPAIGN.length) - 1].ch : 0);
const personParas = (p, upto) => (typeof p.body === 'string' ? [p.body] : (p.body || []).filter((x) => x.ch <= upto).map((x) => x.text));
const mdLite = (t) => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|\n)&gt; ?([^\n]*)/g, '$1<i class="q">$2</i>').replace(/\n+/g, '<br>');
function personCard(id, opt = {}) {
  const p = personOf(id); if (!p) return '';
  const pid = p.pilot || p.id, sp = ATB.SP[pid], r = S.roster.find((x) => x.pilot === pid), up2 = opt.upto ?? Math.max(doneCh(), CAMPAIGN[Math.min(S.mi, CAMPAIGN.length - 1)].ch);
  const paras = personParas(p, up2), bond = pid !== 'kai' && r && S.b?.[pid] != null ? S.b[pid] : null;
  return `<div class="pcard"><img src="art/cut/${pid}.webp" alt="" onerror="this.style.visibility='hidden'"><div><h3>${esc(p.t)}</h3><small>${esc(p.s || '')}</small>
    ${(opt.short ? paras.slice(0, 1) : paras).map((x) => `<p>${mdLite(x)}</p>`).join('')}
    ${r ? `<p class="pmeta">Lv${r.lv}・${esc(T().cls[clsOf(r)])}${bond != null ? `・羈絆 ${'♥'.repeat(Math.min(5, Math.floor(bond / 2)))}${'♡'.repeat(Math.max(0, 5 - Math.floor(bond / 2)))}` : ''}</p>` : ''}
    ${sp && (r || opt.join) ? `<p class="psp">✦ 專屬技「${esc(sp.zh)}」（士氣 ${sp.need}）：${esc(sp.desc)}</p>` : ''}</div></div>`;
}
async function showPeople(ids, title, opt = {}) {
  ids = ids.filter((id) => personOf(id)); if (!ids.length) return;
  for (const id of ids) { S.seenP = S.seenP || []; const pid = personOf(id).pilot || personOf(id).id; if (!S.seenP.includes(pid)) S.seenP.push(pid); }
  save();
  await resultBox(`<h2>${esc(title)}</h2><div class="pcards">${ids.map((id) => personCard(id, opt)).join('')}</div>`, '繼續');
}
// the people who first appear in a chapter (lore entries of that chapter), not seen before
function newFaces(ch) {
  const seen = S.seenP || [];
  return ALL_PEOPLE.filter((p) => (p.ch || 0) === ch && !seen.includes(p.pilot || p.id) && (p.pilot ? !PILOTS[p.pilot] || true : true)).map((p) => p.pilot || p.id);
}
const missionHint = (M) => STORY.m[M.id]?.hint || '';
const missionGoal = (M) => (M.obj === 'boss' && M.boss ? T().winBoss(L(PILOTS[M.boss.pilot])) : '擊退敵人，走到★標記');
// what to do now, at camp: the mission, then practical advice
function campTips(M) {
  const tips = [], idx = deployList({ slots: 4 }), party = idx.map((i) => S.roster[i]);
  const avg = Math.round(party.reduce((a, r) => a + r.lv, 0) / Math.max(1, party.length)), inv = itemsOf();
  const want = (M.lv || 1) + 1;
  if (avg < want) tips.push(`隊伍平均 Lv${avg}，這一關的敵人大約 Lv${M.lv}～${(M.lv || 1) + 3}。可以先「🧭 巡邏」練幾級。`);
  else tips.push(`隊伍平均 Lv${avg}，敵人大約 Lv${M.lv}～${(M.lv || 1) + 3}：準備好了。`);
  if ((inv.kit || 0) < 3) tips.push('修理包不多了：到「🛒 商店」的「道具」補一些。');
  if (curTier() >= 3 && !(inv.revive > 0)) tips.push('買一個「緊急重啟」，隊員倒下時可以救回來。');
  if (BONDS.some((b) => bondOpen(S, b))) tips.push('「💬 隊員」有人想跟你說話（加深羈絆，戰鬥中會連攜攻擊和掩護）。');
  const better = S.roster.length > 4 ? '「🔧 機庫」可以選這次出發的四個人。' : '';
  if (better) tips.push(better);
  return tips;
}
function guideBox(M) {
  const prev = S.mi > 0 ? STORY.m[CAMPAIGN[S.mi - 1].id]?.recap : '';
  const hint = missionHint(M);
  return `<div class="guide"><div class="gnow"><b>📌 目前要做什麼</b>${hint ? `<p>${esc(hint)}</p>` : ''}<p class="ggoal">目標：${esc(missionGoal(M))}。準備好就按「▶ ${T().sortie}」。</p>
    <ul>${campTips(M).map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>
    ${prev ? `<details class="gprev"><summary>📜 上次的故事</summary><p>${esc(prev)}</p></details>` : ''}</div>`;
}
// the camp tab: the story so far, chapter by chapter, and everyone met
function storyTab() {
  const done = CAMPAIGN.slice(0, S.mi);
  const byCh = []; for (const M of done) (byCh[M.ch] = byCh[M.ch] || []).push(M);
  const story = byCh.map((ms, ch) => ms ? `<section><h3>${esc(L(CHAPTERS[ch]))}</h3>${ms.map((M) => `<p><b>${esc(L(M))}</b>　${esc(STORY.m[M.id]?.recap || '')}</p>`).join('')}</section>` : '').reverse().join('');
  const cur = CAMPAIGN[Math.min(S.mi, CAMPAIGN.length - 1)];
  const met = [...new Set([...S.roster.map((r) => r.pilot), ...(S.seenP || [])])].filter((id) => personOf(id));
  return `<div class="storytab"><div class="stl"><h3>現在：${esc(L(CHAPTERS[cur.ch]))}・${esc(L(cur))}</h3>${missionHint(cur) ? `<p>${esc(missionHint(cur))}</p>` : ''}${story || '<p>故事才剛開始。</p>'}</div>
    <div class="str"><h3>人物（點一下看介紹）</h3><div class="plist">${met.map((id) => { const p = personOf(id); return `<button data-person="${p.pilot || p.id}"><img src="art/cut/${p.pilot || p.id}.webp" alt="" onerror="this.style.visibility='hidden'"><b>${esc(p.t)}</b><small>${esc(p.s || '')}</small></button>`; }).join('')}</div></div></div>`;
}

// ---------------------------------------------------------------- the base: hangar and shop
let baseTab = 'hangar', hsel = 0, shopCat = 'items', shopPage = 0;
const slotsOf = () => 4; // FF6：隊伍四台
function deployList(M) {
  const n = Math.min(slotsOf(M), S.roster.length);
  let d = (S.deploy || []).filter((i) => i < S.roster.length);
  if (d.length < n) for (let i = 0; i < S.roster.length && d.length < n; i++) if (!d.includes(i)) d.push(i);
  return d.slice(0, n);
}
// 駕駛員的個人能力與武器熟練度（機庫裡顯示）
function pilotBox(r) {
  const en = prefs.lang === 'en', u = { pilot: r.pilot, lv: r.lv, prof: r.prof };
  const st = STATS.map((x) => `<span title="${esc(en ? x.en : x.note)}">${en ? x.en : x.zh} <b>${statShow(u, x.k)}</b></span>`).join('');
  const pf = PROF_KEYS.map((g) => { const rk = profRank(u, g), pts = (r.prof || {})[g], nx = RANK_PTS[rk + 1]; return `<span title="${pts != null && nx ? `${pts} / ${nx}` : ''}">${en ? PROF[g].en : PROF[g].zh} <b class="rk${rk}">${RANKS[rk]}</b></span>`; }).join('');
  return `<div class="pstats"><div>${st}</div><div>${pf}</div></div>`;
}
const SLOT_ORDER = ['body', 'armR', 'armL', 'legs', 'wR', 'wL', 'sh', 'acc'];
const slotName = (r, s) => (s === 'acc' ? T().acc : clsOf(r) === 'wanzer' ? T()[s] : T().vs[s]);
function base() {
  mode = 'base'; hideAll(); playMusic('base'); const t = T(), M = CAMPAIGN[Math.min(S.mi, CAMPAIGN.length - 1)];
  const over = S.roster.filter((r) => weight(r) > power(r));
  let body = '';
  if (baseTab === 'hangar') {
    const r = S.roster[hsel] || S.roster[0], cls = clsOf(r), d = deployList(M);
    body = `<div class="roster">${S.roster.map((x, i) => `<button class="pilot ${i === hsel ? 'on' : ''} ${weight(x) > power(x) ? 'warn' : ''}" data-h="${i}"><b>${esc(L(PILOTS[x.pilot]))}</b><small>${t.lv}${x.lv}・${t.cls[clsOf(x)]}</small></button>`).join('')}</div>
      ${S.roster.length > slotsOf(M) ? `<div class="deploy"><span>${t.deploy}${colon()}<small>${t.deployHint(slotsOf(M))}</small></span>${S.roster.map((x, i) => `<button class="dp ${d.includes(i) ? 'on' : ''}" data-dp="${i}">${d.includes(i) ? '✔' : '・'} ${esc(L(PILOTS[x.pilot]))}</button>`).join('')}</div>` : ''}
      <div class="bay"><div class="dollbox"><div id="doll"></div><div class="paints"><span>${t.paint}</span>${SIG[r.pilot] ? `<button class="sw ${!r.paint || r.paint === 'sig' ? 'on' : ''}" data-paint="sig" title="${esc(L({ zh: '專屬塗裝：' + SIG[r.pilot].zh, en: 'Signature paint: ' + SIG[r.pilot].en }))}" style="background:${SIG[r.pilot].scheme.paint[3]};outline:1px solid ${SIG[r.pilot].scheme.trim}"></button>` : ''}${SCHEMES.map((k) => `<button class="sw ${(r.paint || (SIG[r.pilot] ? 'sig' : 'olive')) === k ? 'on' : ''}" data-paint="${k}" title="${esc(L(PAINT_NAMES[k]))}" style="background:${schemeColour(k)}"></button>`).join('')}</div></div>
      <div class="slots">${SLOT_ORDER.filter((s) => !(cls === 'spg' && s === 'wL')).map((s) => slotRow(r, s)).join('')}</div></div>
      <div class="wbar ${weight(r) > power(r) ? 'bad' : ''}">${t.weight} ${weight(r)} / ${t.power} ${power(r)}${weight(r) > power(r) ? ' — ' + t.overweight : loadEva(r) ? (prefs.lang === 'en' ? ` — light load, evasion +${loadEva(r)}` : `　輕裝：迴避 +${loadEva(r)}`) : ''}<i style="width:${Math.min(100, weight(r) / power(r) * 100)}%"></i></div>
      <div class="stats">${t.cls[cls]}・${t.armour} ${t.arm3[ITEM[r.body].armour || 'M']}・${t.moveN} ${ITEM[r.legs].move + (r.acc ? ITEM[r.acc].move || 0 : 0)}・${t.eva} ${ITEM[r.legs].eva}・HP ${PARTS.map((p) => ITEM[r[p]].hp).join(' / ')}${(PILOTS[r.pilot].skills || []).length ? `・★ ${PILOTS[r.pilot].skills.map((k) => `${L(SKILLS[k])}${r.lv < SKILLS[k].lv ? `(${t.lv}${SKILLS[k].lv})` : ''}`).join(' ')}` : ''}</div>${pilotBox(r)}`;
  } else if (baseTab === 'story') {
    body = storyTab();
  } else if (baseTab === 'squad') {
    const open = BONDS.filter((b) => bondOpen(S, b)), people = [...new Set(S.roster.map((r) => r.pilot))].filter((p) => Talk.NAMES[p]);
    body = `<div class="squad">${people.map((p) => { const mine = open.filter((b) => b.who === p); const lv = S.b?.[p] || 0;
      return `<div class="mate"><img src="${Talk.facePath(p)}" alt=""><div><b>${esc(Talk.NAMES[p])}</b><small>羈絆 ${'♥'.repeat(Math.min(5, Math.floor(lv / 2)))}${'♡'.repeat(Math.max(0, 5 - Math.floor(lv / 2)))}</small>
      <button class="ghost small" data-person="${p}">👤 介紹</button>${mine.length ? mine.map((b) => `<button data-bond="${b.id}">💬 ${esc(b.t)}</button>`).join('') : '<em>現在沒有想說的話。</em>'}</div></div>`; }).join('')}</div>`;
  } else {
    const cats = ['items', ...Object.keys(t.shopCats).filter((c) => !['vbody', 'vpart', 'vweapon'].includes(c))], tier = curTier();
    const inCat = (x) => ({ body: x.kind === 'body' && x.cls === 'wanzer', arm: x.kind === 'arm', legs: x.kind === 'legs', hand: x.kind === 'weapon' && x.cat !== 'long' && !x.veh, shoulder: x.kind === 'weapon' && x.cat === 'long' && !x.veh,
      vbody: x.kind === 'body' && x.cls !== 'wanzer', vpart: x.kind === 'drive' || x.kind === 'mount', vweapon: x.kind === 'weapon' && x.veh, acc: x.kind === 'acc' })[shopCat];
    const list = ALL_ITEMS.filter((x) => inCat(x) && ((x.tier || 1) <= tier || S.inv[x.id])).sort((a, b) => (b.tier || 1) - (a.tier || 1) || b.price - a.price);
    const per = 24, pages = Math.max(1, Math.ceil(list.length / per)); shopPage = Math.min(shopPage, pages - 1);
    const inv = itemsOf();
    if (shopCat === 'items') body = `<div class="scats">${cats.map((c) => `<button class="${c === shopCat ? 'on' : ''}" data-scat="${c}">${c === 'items' ? '道具' : t.shopCats[c]}</button>`).join('')}</div>
      <div class="shop">${Object.entries(ATB.ITEMS).filter(([, it]) => (it.tier || 1) <= tier).map(([id, it]) => `<div class="ware"><b>${esc(it.zh)}</b><small>${esc(it.desc)}</small><span>💰 ${it.price.toLocaleString()}</span><button data-ibuy="${id}" ${S.money < it.price ? 'disabled' : ''}>${t.buy}</button><em>${t.owned} ${inv[id] || 0}</em></div>`).join('')}</div>`;
    else body = `<div class="scats">${cats.map((c) => `<button class="${c === shopCat ? 'on' : ''}" data-scat="${c}">${c === 'items' ? '道具' : t.shopCats[c]}</button>`).join('')}</div>
      <div class="shop">${list.slice(shopPage * per, shopPage * per + per).map((x) => { const n = S.inv[x.id] || 0; return `<div class="ware"><b>${esc(iname(x.id))} <em class="tier">${t.tier}${x.tier || 1}</em></b><small>${describe(x.id)}</small><span>💰 ${x.price.toLocaleString()}</span>
      <button data-buy="${x.id}" ${S.money < x.price ? 'disabled' : ''}>${t.buy}</button>${n ? `<button class="ghost" data-sell="${x.id}">${t.sell} ${Math.floor(x.price / 2).toLocaleString()}</button><em>${t.owned} ${n}</em>` : ''}</div>`; }).join('') || '<p>—</p>'}</div>
      ${pages > 1 ? `<div class="pager"><button class="small" data-spage="-1" ${shopPage ? '' : 'disabled'}>◀ ${t.prev}</button><span>${shopPage + 1} / ${pages}</span><button class="small" data-spage="1" ${shopPage < pages - 1 ? '' : 'disabled'}>${t.nextP} ▶</button></div>` : ''}`;
  }
  const P = M.drawn ? { win: { type: M.win, turns: 0 } } : { win: { type: M.obj || 'all', turns: M.turns || 0 } };
  $('#screen').innerHTML = `<div class="base"><header><h2>${t.base}</h2><span class="money">💰 ${S.money.toLocaleString()}</span></header>
    <div class="next">${esc(L(CHAPTERS[M.ch]))}・${t.mission} ${S.mi + 1}${colon()}<b>${esc(L(M))}</b> — ${esc(M.drawn && M.win === 'boss' ? t.winBoss(L(PILOTS[M.foes.find((f) => f.boss).pilot])) : M.obj === 'boss' ? t.winBoss(L(PILOTS[M.boss.pilot])) : objText(P.win))}${M.weather || WX_OF[M.id] ? `・${t.wx[M.weather || WX_OF[M.id]]}` : ''}</div>
    ${baseTab !== 'story' ? guideBox(M) : ''}
    <div class="tabs"><button class="ghost" data-act="tocamp">◀ 回營地</button><button class="${baseTab === 'story' ? 'on' : ''}" data-tab="story">📜 劇情・人物</button><button class="${baseTab === 'hangar' ? 'on' : ''}" data-tab="hangar">🔧 ${t.hangar}</button><button class="${baseTab === 'shop' ? 'on' : ''}" data-tab="shop">🛒 ${t.shop}</button><button class="${baseTab === 'squad' ? 'on' : ''}" data-tab="squad">💬 隊員${BONDS.some((b) => bondOpen(S, b)) ? ' <i class="dot"></i>' : ''}</button><button data-act="codex">📖 ${prefs.lang === 'en' ? 'Archive' : '資料庫'}</button></div>
    ${body}<div class="go"><button class="big" data-act="sortie" ${over.length ? 'disabled' : ''}>▶ ${t.sortie}${over.length ? `<small>${over.map((x) => L(PILOTS[x.pilot])).join(', ')}${colon()}${t.overweight}</small>` : ''}</button>
    <button class="big ghost" data-act="patrol" ${over.length ? 'disabled' : ''}>🧭 ${t.patrol}<small>${t.patrolHint}</small></button></div></div>`;
  $('#screen').hidden = false;
  if (baseTab === 'hangar') Doll.show($('#doll'), { ...(S.roster[hsel] || S.roster[0]), ri: S.roster[hsel] ? hsel : 0 });
}
const PAINT_NAMES = { olive: { zh: '橄欖綠', en: 'Olive' }, desert: { zh: '沙漠', en: 'Desert' }, navy: { zh: '海軍藍', en: 'Navy' }, arctic: { zh: '雪地灰', en: 'Arctic' }, crimson: { zh: '赤紅', en: 'Crimson' }, black: { zh: '暗夜黑', en: 'Night' } };
// a one-line summary of what an item does
function describe(id) {
  const x = ITEM[id], t = T(), st = t.stat, out = [];
  if (!x) return '';
  if (x.kind === 'body') { out.push(`${st.hp} ${x.hp}`, `${st.power} ${x.power}`, `${t.armour} ${t.arm3[x.armour || 'M']}`); if (x.cls !== 'wanzer') out.unshift(t.cls[x.cls]); }
  else if (x.kind === 'arm' || x.kind === 'mount') { out.push(`${st.hp} ${x.hp}`); if (x.acc) out.push(`${st.acc} +${x.acc}`); if (x.punch) out.push(`${st.punch} ${x.punch}`); out.push(`${t.weight} ${x.w}`); }
  else if (x.kind === 'legs' || x.kind === 'drive') { out.push(`${st.hp} ${x.hp}`, `${st.move} ${x.move}`, `${st.eva} ${x.eva}`, `${t.weight} ${x.w}`); if (x.air) out.push('✈'); if (x.hover) out.push('≈'); }
  else if (x.kind === 'acc') { for (const k of ['acc', 'hpBody', 'move', 'eva', 'ecm', 'ammo', 'still', 'kits', 'melee', 'crit', 'resist', 'camo']) if (x[k] != null) out.push(`${k === 'ammo' ? t.ammo : st[k]} ${k === 'melee' ? '+' + Math.round(x[k] * 100) + '%' : k === 'resist' ? '-' + Math.round((1 - x[k]) * 100) + '%' : '+' + x[k]}`); out.push(`${t.weight} ${x.w}`); }
  else if (x.cat === 'shield') out.push(`${st.guard} ${Math.round(x.guard * 100)}%`, `${t.weight} ${x.w}`);
  else {
    out.push(`${t.cats[x.cat]}${x.dt ? '/' + t.dt[x.dt] : ''}`, `${x.dmg}×${x.shots}`, `${t.range} ${x.rmin}-${x.rmax}`, `${t.hit} ${x.acc}%`);
    if (x.ammo) out.push(`${t.ammo} ${x.ammo}`);
    if (x.ap) out.push(`${st.ap} ${Math.round(x.ap * 100)}%`); if (x.aa) out.push(st.aa); if (x.indirect) out.push(st.indirect); if (x.burn) out.push(st.burn); if (x.stun) out.push(st.stun); if (x.crit) out.push(`${st.crit} +${x.crit}`);
    out.push(`${t.weight} ${x.w}`);
  }
  return out.join('・');
}
function slotRow(r, s) {
  const t = T(), cur = r[s], must = s === 'body' || s === 'armL' || s === 'armR' || s === 'legs';
  const opts = [cur, ...Object.keys(S.inv).filter((id) => S.inv[id] > 0 && id !== cur && fits(r, s, id))].filter((v, i, a) => v && a.indexOf(v) === i);
  return `<label class="slot"><span>${slotName(r, s)}</span><select data-slot="${s}">${must ? '' : `<option value="" ${!cur ? 'selected' : ''}>${t.none}</option>`}${opts.map((id) => `<option value="${id}" ${id === cur ? 'selected' : ''}>${esc(iname(id))} ${t.tier}${ITEM[id].tier || 1}${id !== cur ? ` (${S.inv[id]})` : ''}</option>`).join('')}</select><small>${cur ? describe(cur) : ''}</small></label>`;
}
function equip(s, id) {
  const r = S.roster[hsel], old = r[s];
  if (old) S.inv[old] = (S.inv[old] || 0) + 1;
  if (id) { S.inv[id]--; if (!S.inv[id]) delete S.inv[id]; }
  r[s] = id || null; save(); sfx('click'); base();
}

// ---------------------------------------------------------------- a battle
function sortie(patrolSpec) {
  const M = patrolSpec || CAMPAIGN[S.mi], P = prepare(M);
  FIELD.weather = P.weather;
  B = { M, P, said: {}, map: P.map, units: [], turn: 1, step: 'idle', sel: null, labels: [], win: P.win, zone: P.zone || [], reinf: (P.reinf || []).slice() };
  const team = deployList(M);
  team.forEach((ri, k) => { const at = P.p[k]; if (!at) return; const u = makeUnit(S.roster[ri], 'p', at[0], at[1], { ri, face: 1 }); u.dir = Math.PI; B.units.push(u); });
  for (const o of P.objs || []) { const u = makeUnit({ pilot: o.kind === 'truck' ? 'elise' : 'grunt', lv: 1, ...OBJ_LOADOUT[o.kind] }, o.side, o.x, o.y, { obj: true, objTier: M.tier || 1, objMul: o.side === 'p' ? (o.kind === 'truck' ? 1.5 : 1.8) : 1 }); u.dir = o.side === 'p' ? Math.PI : 0; B.units.push(u); }
  for (const f of P.foes) { const u = makeUnit(f, 'e', f.x, f.y, { boss: !!f.boss, hold: !!f.hold, face: -1 }); u.dir = 0; B.units.push(u); }
  hideAll(); mode = 'battle'; resize(); W3.load(B);
  $('#hud').hidden = false; hud(); sfx('start'); playMusic(battleTrack());
  banner(`${T().phaseP}${P.weather && P.weather !== 'clear' && P.weather !== 'dusk' ? '・' + T().wx[P.weather] : ''}`);
  B.auto = !!prefs.auto;
  setTimeout(async () => { await say('start'); if (B?.auto) autoTurn(); }, 1200);
}
function hud() {
  const t = T(), M = B.M, wx = B.P.weather;
  $('#hud').innerHTML = `<div class="hl"><b>${esc(L(M))}</b><span>${B.win.turns ? t.turnOf(B.turn, B.win.turns) : t.turn(B.turn)}・${B.phase === 'e' ? t.theirs : t.yours}・${t.wx[wx] || ''}</span><small>${esc(objText(B.win))}${t.wxNote[wx] ? `<br>${t.wxNote[wx]}` : ''}</small></div>
    <div class="hr"><button data-act="auto" class="${B.auto ? 'on' : ''}" title="A">🤖 ${t.auto}${colon()}${B.auto ? t.on : t.off}</button><button data-act="anim">🎬 ${t.anim}${colon()}${prefs.anim ? t.on : t.off}</button><button data-act="rotl" title="⟲">⟲</button><button data-act="rotr" title="⟳">⟳</button><button data-act="zin">＋</button><button data-act="zout">－</button><button data-act="mute">${muted() ? '🔇' : '🔊'}</button><button data-act="codex" title="圖鑑">📖</button><button data-act="quit">${t.quit}</button><button class="end" data-act="end" ${B.phase === 'e' || B.busy ? 'disabled' : ''}>${t.endTurn} ▶</button></div>`;
}
function card(u) {
  const el = $('#card'); if (!u) { el.hidden = true; return; }
  const t = T(), ws = weaponsOf(u), st = [u.st?.burn ? `🔥${t.burnT}` : '', u.st?.stun ? `⚡${t.stunT}` : ''].filter(Boolean).join(' ');
  const plabel = partLabels(u);
  el.innerHTML = `<div class="ch ${u.side}"><b>${esc(u.obj ? t.cls[u.cls] : pname(u))}</b> <small>${u.obj ? '' : `${t.lv}${u.lv}・`}${t.cls[u.cls]}${u.boss ? ' ★' + t.boss : ''}</small><span>${isStatic(u) ? '' : `${t.moveN} ${moveOf(u)}・${t.eva} ${evadeOf(u, B.map)}%・`}${t.armour} ${t.arm3[ITEM[u.body].armour || 'M']}${u.side === 'p' && u.kits ? `・🔧${u.kits}` : ''}${st ? `・${st}` : ''}${u.obj || isStatic(u) ? '' : `・<b class="will ${willOf(u) >= 120 ? 'hi' : willOf(u) < 90 ? 'lo' : ''}">士氣 ${willOf(u)}</b>`}${bufText(u)}</span>${spOf(u) ? `<em class="spline">✦ ${SP[u.pilot].zh}（士氣 ${SP[u.pilot].need}）${u.spUsed ? '・已使用' : ''}：${SP[u.pilot].desc}</em>` : ''}</div>
    <div class="rin">${(isStatic(u) ? ['body'] : PARTS).map((p) => { const k = Math.max(0, u.hp[p]) / u.max[p]; return `<div class="hp"><span>${plabel[p]}</span><i><s style="width:${k * 100}%"></s></i><em>${u.hp[p]}</em></div>`; }).join('')}</div>
    <div class="ws">${ws.map((o) => `<span>${esc(o.slot === 'fist' ? L(o.w) : iname(o.w.id))} <small>${o.w.dmg}×${o.w.shots}・${o.w.rmin}-${o.w.rmax}${o.slot === 'sh' ? `・${u.ammo}` : ''}</small></span>`).join('')}${(u.skills || []).length ? `<span class="sk">★ ${u.skills.map((k) => L(SKILLS[k])).join(' ')}</span>` : ''}</div>`;
  el.hidden = false;
}
const bufText = (u) => { const b = u.buf || {}, out = [b.sure && '必中', b.crit && '爆擊', b.twice && '連擊', b.rock && '減傷', b.aim && '命中+' + b.aim, b.move && '移動+' + b.move, b.again && '再動'].filter(Boolean); return out.length ? `・<b class="buf">${out.join(' ')}</b>` : ''; };
function menu(html) { const m = $('#menu'); if (!html) { m.hidden = true; return; } m.innerHTML = html; m.hidden = false; }
function banner(s) { const b = $('#banner'); b.textContent = s; b.classList.remove('show'); void b.offsetWidth; b.classList.add('show'); }

// player input on the map
function tapTile(p) {
  if (!B || B.phase === 'e' || B.busy || mode !== 'battle') return;
  const u = p && B.units.find((o) => alive(o) && o.x === p.x && o.y === p.y);
  B.peek = null;
  if (B.step === 'idle' || B.step === 'move') {
    if (u && u.side === 'p' && !u.done && !isStatic(u)) { B.sel = u; B.step = 'move'; B.reach = reach(u, B.units, B.map); B.from = { x: u.x, y: u.y }; card(u); menu(actionMenu(u, true)); sfx('click'); return; }
    if (B.step === 'move' && p && B.reach.tiles.some((t) => t.x === p.x && t.y === p.y)) { walk(B.sel, B.reach.path(p.x, p.y)).then(() => { B.step = 'act'; menu(actionMenu(B.sel)); const o = over(); if (o) endBattle(o); }); B.step = 'walking'; menu(null); return; }
    if (u) { card(u); if (u.side === 'e' && !isStatic(u)) B.peek = reach(u, B.units, B.map); }
    else { B.sel = null; B.step = 'idle'; card(null); menu(null); }
    return;
  }
  if (B.step === 'target') {
    if (u && u.side === 'e' && canAttack(B.sel, B.wsel, u)) { B.target = u; card(u); preview(); sfx('click'); }
  }
}
const targets = (u, w) => B.units.filter((o) => alive(o) && o.side !== u.side && canAttack(u, w, o));
function actionMenu(u, before) {
  const t = T(), ws = weaponsOf(u);
  return `<div class="acts">${ws.map((o, i) => { const n = targets(u, o).length; return `<button data-w="${i}" ${n ? '' : 'disabled'}>${o.w.cat === 'long' ? '🚀' : o.w.cat === 'melee' ? '👊' : '🔫'} ${esc(o.slot === 'fist' ? L(o.w) : iname(o.w.id))}<small>${o.w.rmin}-${o.w.rmax}${o.slot === 'sh' ? `・${t.ammo} ${u.ammo}` : ''}${o.w.aa ? '・' + t.stat.aa : ''}${o.w.indirect ? '・' + t.stat.indirect : ''}</small></button>`; }).join('')}
    ${u.kits > 0 ? `<button data-act="repair" ${PARTS.some((p) => u.hp[p] < u.max[p]) ? '' : 'disabled'}>🔧 ${t.repair}<small>${t.kits} ${u.kits}</small></button>` : ''}
    ${spOf(u) && !u.spUsed ? `<button data-act="sp" class="sp" ${canSP(u, B) ? '' : 'disabled'}>✦ ${SP[u.pilot].zh}<small>${willOf(u) >= SP[u.pilot].need ? SP[u.pilot].desc : `士氣 ${willOf(u)}／${SP[u.pilot].need}`}</small></button>` : ''}
    <button data-act="wait">⏸ ${t.wait}</button><button class="ghost" data-act="cancel">${t.cancel}</button></div>${before ? `<p class="hint">${t.moveHint}</p>` : ''}`;
}
function preview() {
  const t = T(), a = B.sel, w = B.wsel, d = B.target, pct = hitChance(a, w, d, B.map), cw = counterOf(d, a, w.w.cat, w);
  const fl = flankOf(a, d), est = Math.round(hitDamage(a, w, d, 'body'));
  menu(`<div class="pv"><div><b>${esc(pname(a))}</b> → <b class="e">${esc(d.obj ? t.cls[d.cls] : pname(d))}</b>${fl !== 'front' ? ` <em class="fl">${fl === 'back' ? t.flankBack : t.flankSide}</em>` : ''}</div>
    <div>${esc(w.slot === 'fist' ? L(w.w) : iname(w.w.id))}${colon()}${t.hit} <b>${pct}%</b>・${t.dmg} ${t.est} ${est}×${w.w.shots}${isAir(d) ? `・${t.stat.aa}${w.w.aa ? ' ✔' : ' -20'}` : ''}</div>
    <div class="c">${cw ? `${t.counter}${colon()}${esc(cw.slot === 'fist' ? L(cw.w) : iname(cw.w.id))} ${t.hit} ${hitChance(d, cw, a, B.map)}%` : t.noCounter}</div>
    <button class="fire" data-act="fire">💥 ${t.fire}</button><button class="ghost" data-act="untarget">${t.back}</button></div>`);
}
function walk(u, path, dur = 230) {
  return new Promise(async (res) => {
    const A = u.anim || (u.anim = { phase: 0, walk: 0 }); A.moving = true; let n = 0;
    if (path.length) u.moved = true;
    for (const s of path) {
      const fx2 = u.x, fy = u.y, fh = W3.heightOf(B.map[fy][fx2]), th = W3.heightOf(B.map[s.y][s.x]);
      u.dir = Math.atan2(s.x - fx2, s.y - fy);
      const t0 = performance.now(), ph0 = A.phase;
      u.x = s.x; u.y = s.y;
      // one step per square; the legs make half a stride in that time, so the feet keep pace with the ground
      await new Promise((r) => { const tick = () => { const k = Math.min(1, (performance.now() - t0) / dur); u.vx = fx2 + (s.x - fx2) * k; u.vy = fy + (s.y - fy) * k; u.vh = fh + (th - fh) * Math.min(1, k * 1.6); A.phase = ph0 + k * Math.PI; if (k < 1) requestAnimationFrame(tick); else r(); }; tick(); });
      if (n++ % 1 === 0) sfx('step');
    }
    u.vx = u.vy = u.vh = undefined; A.moving = false; res();
  });
}
async function dyingAnim(u) { u.dying = 0.01; sfx('boom'); const t0 = performance.now(); await new Promise((res) => { const tick = () => { u.dying = (performance.now() - t0) / 600; if (u.dying < 1) requestAnimationFrame(tick); else { u.dying = 0; res(); } }; tick(); }); }
async function castSP(u) {
  const s = useSP(u, B); sfx('start'); banner(`✦ ${pname(u)}「${s.zh}」`); label(u, s.zh, 1200, '#3a5a8a'); await wait(900);
}
async function attack(a, w, d) {
  B.busy = true; hud(); menu(null);
  // a friend steps in front of a badly hurt machine
  const cv = coverer(B, S.b || {}, a, d);
  if (cv) { cv.covered = true; banner(`🛡 ${pname(cv)} 擋在 ${pname(d)} 前面！`); label(cv, '掩護', 1000, '#3a5a8a'); await wait(900); d = cv; if (!canAttack(a, w, d)) { w = weaponsOf(a).find((o) => canAttack(a, o, d)) || w; } }
  if ((a.boss || d.boss) && !B.said.boss) await say('boss');
  a.dir = Math.atan2(d.x - a.x, d.y - a.y); W3.focus((a.x + d.x) / 2, (a.y + d.y) / 2);
  const hpA = { ...a.hp }, hpD = { ...d.hp };
  const A = a.anim || (a.anim = { phase: 0, walk: 0 }), now = performance.now();
  A.aimUntil = now + 900; A.fireFrom = now + 380; label(a, 'Fire', 650); sfx('click'); await wait(600);
  const r = fight(a, w, d, B.map);
  if (!isStatic(d)) d.dir = Math.atan2(a.x - d.x, a.y - d.y); // whoever is attacked turns to face it
  await battleScene(r, hpA, hpD);
  if (!prefs.anim) { const sum = (v) => v.hits.reduce((s2, h) => s2 + (h.dmg || 0), 0); label(d, sum(r.first) ? `-${sum(r.first)}` : 'Miss', 900, sum(r.first) ? '#a02010' : '#141410'); if (r.second) { await wait(450); label(a, sum(r.second) ? `-${sum(r.second)}` : 'Miss', 900, sum(r.second) ? '#a02010' : '#141410'); } await wait(700); }
  for (const u of [a, d]) if (!alive(u)) await dyingAnim(u);
  // a friend next to the attacker joins in
  const sp = alive(a) && alive(d) && supporter(B, S.b || {}, a, d);
  if (sp) {
    const o = sp.u; o.supported = true; o.dir = Math.atan2(d.x - o.x, d.y - o.y);
    banner(`🤝 支援攻擊：${pname(o)}`); label(o, '支援', 900, '#3a5a8a'); await wait(500);
    const hpO = { ...o.hp }, hpD2 = { ...d.hp };
    const r2 = { att: o, def: d, w: sp.w, first: volley(o, sp.w, d, B.map), cw: null, second: null };
    await battleScene(r2, hpO, hpD2);
    if (!prefs.anim) { const dm = r2.first.hits.reduce((s2, h) => s2 + (h.dmg || 0), 0); label(d, dm ? `-${dm}` : 'Miss', 900, dm ? '#a02010' : '#141410'); await wait(700); }
    if (!alive(d)) await dyingAnim(d);
    const up = learn(o); if (up) banner(T().expUp(pname(o), up));
  }
  for (const u of [a, d]) if (!alive(u) && !u.obj) await fallen(u);
  for (const u of [a, d]) { const up = u.side === 'p' && !u.obj && learn(u); if (up) banner(T().expUp(pname(u), up)); }
  B.busy = false; hud();
  return r;
}
// the side-on battle: every shot becomes an event on a little timeline
// a machine is gone: its side loses heart, a close friend gets angry, the enemy is encouraged
async function fallen(u) {
  if (u.fallenDone) return; u.fallenDone = true;
  for (const o of B.units.filter((x) => alive(x) && !x.obj)) {
    if (o.side === u.side) { const close = u.side === 'p' && pairBond(S.b || {}, o.pilot, u.pilot) >= COVER_BOND; addWill(o, close ? 10 : u.boss ? -10 : -4); if (close) label(o, '怒', 900, '#a02010'); }
    else addWill(o, u.boss ? 15 : 3);
  }
  const line = u.side === 'p' && Talk.DOWN[u.pilot];
  if (line && !B.M.patrol) { const was = B.busy; B.busy = true; await story([line]); B.busy = was; }
}
function battleScene(r, hpA, hpD) {
  if (!prefs.anim) return Promise.resolve();
  const left = r.att.side === 'p' ? 'att' : 'def', Ls = left === 'att' ? 'L' : 'R', Rs = left === 'att' ? 'R' : 'L';
  // each volley starts with a pause to aim, or to close in and wind up, so the attack can be seen
  const ev = []; let t = 0.4, n = 0;
  const add = (vol, from, w) => {
    const W2 = w.w, fx2 = W2.fx || (W2.cat === 'long' ? 'missile' : W2.cat === 'melee' ? 'melee' : 'bullet'), probe = { fx: fx2, cat: W2.cat };
    t += (W2.cat === 'melee' ? 0.9 : 0.6) + flyOf(probe);
    vol.hits.forEach((h, i) => {
      const e = { at: t, from, cat: W2.cat, fx: fx2, fam: W2.fam, ...h, n: n++ };
      if (i === 0) { if (vol.skill) e.callA = L(SKILLS[vol.skill]); if (vol.dskill) e.callD = L(SKILLS[vol.dskill]); if (vol.flank && vol.flank !== 'front') e.callF = vol.flank === 'back' ? T().flankBack : T().flankSide; }
      ev.push(e);
      t += W2.cat === 'long' ? 0.8 : W2.cat === 'melee' ? 1.0 : fx2 === 'flame' ? 0.2 : fx2 === 'shell' ? 0.6 : 0.13;
    });
    t += 0.35;
  };
  add(r.first, Ls, r.w);
  if (r.second) add(r.second, Rs, r.cw);
  const sc = { L: left === 'att' ? r.att : r.def, R: left === 'att' ? r.def : r.att, events: ev, t: 0, t0: performance.now(), ground: B.map[r.def.y][r.def.x], weather: B.P.weather, theme: B.P.theme };
  const nm = (u) => (u.obj ? T().cls[u.cls] : `${pname(u)} ${T().lv}${u.lv}`);
  sc.nameL = nm(sc.L); sc.nameR = nm(sc.R);
  const startL = left === 'att' ? hpA : hpD, startR = left === 'att' ? hpD : hpA; sc.hpL = { ...startL }; sc.hpR = { ...startR };
  sc.dead = { L: !alive(sc.L), R: !alive(sc.R) }; sc.deadAt = t;
  const wn = (o) => (o ? (o.slot === 'fist' ? L(o.w) : iname(o.w.id)) : '');
  sc.wL = left === 'att' ? wn(r.w) : wn(r.cw); sc.wR = left === 'att' ? wn(r.cw) : wn(r.w);
  const end = t + (sc.dead.L || sc.dead.R ? 1.4 : 0.5);
  mode = 'scene'; scene = sc;
  const shown = ['#hud', '#card', '#menu'].filter((id) => !$(id).hidden); shown.forEach((id) => { $(id).hidden = true; });
  buildPanels(sc);
  return new Promise((res) => {
    let done = false; const fired = new Set();
    const finish = () => { if (done) return; done = true; scene = null; mode = 'battle'; $('#bpan').hidden = true; shown.forEach((id) => { if (id === '#hud') $(id).hidden = false; }); cv.removeEventListener('pointerdown', finish); res(); };
    cv.addEventListener('pointerdown', finish);
    const tick = () => {
      if (done) return;
      const tt = (performance.now() - sc.t0) / 1000;
      for (const e of ev) if (tt >= e.at && !fired.has(e.n)) { fired.add(e.n); if (!e.miss) { const side = e.from === 'L' ? 'hpR' : 'hpL'; sc[side][e.part] = Math.max(0, sc[side][e.part] - e.dmg); if (e.crash) sc[side].body = 0; const so = { fx: e.fx, fam: e.fam, cat: e.cat, pan: e.from === 'L' ? 0.35 : -0.35 }; sfx('hit', 1, so); if (e.broke) setTimeout(() => sfx('broke', 1, so), 60); } else sfx('miss', 1, { fx: e.fx, cat: e.cat, pan: e.from === 'L' ? 0.3 : -0.3 }); }
      for (const e of ev) if (!fired.has('s' + e.n) && e.cat !== 'melee' && tt >= e.at - flyOf(e)) { fired.add('s' + e.n); sfx('shot', 1, { fx: e.fx, fam: e.fam, cat: e.cat, fly: flyOf(e), pan: e.from === 'L' ? -0.35 : 0.35 }); }
      for (const e of ev) if (e.cat === 'melee' && !fired.has('w' + e.n) && tt >= e.at - 0.22) { fired.add('w' + e.n); sfx('swing', 1, { pan: e.from === 'L' ? -0.2 : 0.2 }); }
      for (const s2 of ['L', 'R']) if (sc.dead[s2] && tt >= sc.deadAt && !fired.has('d' + s2)) { fired.add('d' + s2); sfx('boom', 1, { pan: s2 === 'L' ? -0.35 : 0.35 }); }
      if (tt >= end) finish(); else requestAnimationFrame(tick);
    };
    tick();
  });
}
function buildPanels(sc) {
  const lab = partLabels;
  const one = (s) => `<div class="rp ${sc[s].side}"><div class="rt">${esc(s === 'L' ? sc.nameL : sc.nameR)}</div><div class="rin">${(isStatic(sc[s]) ? ['body'] : PARTS).map((p) => `<div class="hp" data-p="${s}${p}"><span>${lab(sc[s])[p]}</span><i><s></s></i><em></em></div>`).join('')}</div><div class="rw">${esc(sc['w' + s] || '—')}</div></div>`;
  $('#bpan').innerHTML = one('L') + one('R'); $('#bpan').hidden = false; panels();
}
function panels() {
  if (!scene) return;
  for (const s of ['L', 'R']) for (const p of PARTS) {
    const el = document.querySelector(`[data-p="${s}${p}"]`); if (!el) continue;
    const v = Math.max(0, Math.round(scene['hp' + s][p])), k = v / scene[s].max[p];
    const bar = el.querySelector('s'), num = el.querySelector('em');
    if (num.textContent !== String(v)) { num.textContent = v; bar.style.width = k * 100 + '%'; el.classList.toggle('dead', v <= 0); }
  }
}
const inZone = (u) => B.zone.some(([x, y]) => x === u.x && y === u.y);
function over() {
  const W = B.win.type, ps = B.units.filter((u) => u.side === 'p' && !u.obj), es = B.units.filter((u) => u.side === 'e' && !u.obj);
  const objP = B.units.filter((u) => u.side === 'p' && u.obj), objE = B.units.filter((u) => u.side === 'e' && u.obj);
  if (ps.every((u) => !alive(u))) return 'lose';
  if ((W === 'defend' || W === 'escort') && objP.some((u) => !alive(u))) return 'lose';
  const cleared = es.every((u) => !alive(u)) && !B.reinf.length;
  if (W === 'boss') return es.some((u) => u.boss && !alive(u)) ? 'win' : null;
  if (W === 'destroy') return objE.length && objE.every((u) => !alive(u)) ? 'win' : null;
  if (W === 'escort') return objP.some((u) => alive(u) && inZone(u)) ? 'win' : null;
  if (W === 'reach') return ps.some((u) => alive(u) && inZone(u)) ? 'win' : null;
  if (W === 'defend' || W === 'survive') return B.turn > B.win.turns || cleared ? 'win' : null;
  return cleared ? 'win' : null;
}
async function afterAction(u) {
  if (u.buf?.again && alive(u)) { delete u.buf.again; u.moved = false; B.sel = null; B.step = 'idle'; menu(null); card(null); banner(`✦ ${pname(u)} 再次行動`); const o = over(); if (o) return endBattle(o); return; }
  u.done = true; B.sel = null; B.step = 'idle'; menu(null); card(null);
  const o = over(); if (o) return endBattle(o);
  if (B.units.filter((x) => x.side === 'p' && alive(x) && !isStatic(x)).every((x) => x.done)) await enemyTurn();
}
// the start of a side's turn: fires burn, stuns wear off
async function statusTick(side) {
  newTurn(B, side);
  for (const u of B.units.filter((x) => x.side === side && alive(x))) {
    u.moved = false; if (B.turn > 1) addWill(u, 2);
    const r = tickStatus(u);
    if (r.burn) { label(u, `-${r.burn}`, 900, '#c04010'); centreOn(u); await wait(450); if (!alive(u)) await dyingAnim(u); }
  }
}
function aiOpt() {
  const goalU = B.units.find((u) => u.side === 'p' && u.obj && alive(u));
  return { prio: (f) => (f.obj ? (B.win.type === 'escort' ? 25 : 20) : 0), goal: goalU ? { x: goalU.x, y: goalU.y } : null };
}
function spawnReinforcements() {
  const due = B.reinf.filter((r) => r.turn <= B.turn); if (!due.length) return false;
  B.reinf = B.reinf.filter((r) => r.turn > B.turn);
  const H = B.map.length, W = B.map[0].length, taken = new Set(B.units.filter(alive).map((u) => u.y * W + u.x));
  for (const r of due) for (const k of r.units) {
    let at = null;
    for (let tries = 0; tries < 200 && !at; tries++) { const x = Math.floor(Math.random() * W), y = Math.floor(Math.random() * Math.min(3, H)); const c = B.map[y][x]; if (!TERRAIN[c].block && !TERRAIN[c].water && !taken.has(y * W + x)) at = [x, y]; }
    if (!at) continue; taken.add(at[1] * W + at[0]);
    const u = makeUnit(k, 'e', at[0], at[1], { face: -1 }); u.dir = 0; B.units.push(u);
  }
  return true;
}
async function enemyTurn() {
  B.phase = 'e'; B.busy = true; hud(); banner(T().phaseE); playMusic('enemy'); await wait(900);
  if (spawnReinforcements()) { banner(T().reinf); sfx('start'); await wait(1000); }
  await statusTick('e');
  let o = over(); if (o) { B.busy = false; return endBattle(o); }
  for (const e of B.units.filter((u) => u.side === 'e' && alive(u) && !u.obj)) {
    if (!alive(e)) continue;
    const pl = plan(e, B.units, B.map, aiOpt()); if (!pl) continue;
    centreOn(e); await wait(250);
    if (pl.path.length) await walk(e, pl.path);
    if (pl.w && alive(pl.target) && weaponsOf(e).some((x) => x.slot === pl.w.slot)) { const w = weaponsOf(e).find((x) => x.slot === pl.w.slot); if (canAttack(e, w, pl.target)) { await wait(200); await attack(e, w, pl.target); } }
    o = over(); if (o) { B.busy = false; return endBattle(o); }
    await wait(150);
  }
  B.turn++; B.phase = 'p'; for (const u of B.units) if (u.side === 'p') u.done = false;
  await statusTick('p');
  B.busy = false;
  o = over(); if (o) return endBattle(o);
  hud(); banner(T().phaseP); sfx('start'); playMusic(battleTrack());
  if (B.turn === 3) await say('turn3');
  if (B.auto) setTimeout(autoTurn, 700);
}
function centreOn(u) { W3.focus(u.x, u.y); }

// ---------------------------------------------------------------- auto battle: the computer plays your squad
// The same planner as the enemy's (ai.js), told what the mission is about: enemy installations and the commander
// come first; on a 'reach' mission everyone fights their way towards the zone and steps in as soon as one can; a
// supply truck drives for it, keeping away
// from the enemy; a badly damaged machine with repair kits left mends itself. It plays one machine at a time with
// the usual moves and battle scenes, so it can be switched off at any point and you carry on from the next one.
function toggleAuto() {
  B.auto = !B.auto; prefs.auto = B.auto; savePrefs(); hud(); banner(`🤖 ${T().auto}${colon()}${B.auto ? T().on : T().off}`);
  if (B.auto) { B.sel = null; B.step = 'idle'; menu(null); card(null); autoTurn(); }
}
function playerOpt() {
  const W = B.win.type, enemyObj = B.units.find((u) => u.side === 'e' && u.obj && alive(u)), boss = B.units.find((u) => u.side === 'e' && u.boss && alive(u));
  const z = B.zone.length ? B.zone[Math.floor(B.zone.length / 2)] : null;
  return { prio: (f) => (f.obj ? 40 : f.boss && W === 'boss' ? 25 : 0), goal: W === 'destroy' && enemyObj ? enemyObj : W === 'boss' && boss ? boss : z ? { x: z[0], y: z[1] } : null };
}
// to the zone: the nearest reachable square to it (a truck also keeps three squares from the enemy)
async function toZone(u) {
  const { tiles, path } = reach(u, B.units, B.map), foes = B.units.filter((o) => o.side !== u.side && alive(o) && !o.obj);
  let best = null, bd = 1e9;
  for (const t of [{ x: u.x, y: u.y }, ...tiles]) {
    const d = Math.min(...B.zone.map(([x, y]) => Math.abs(x - t.x) + Math.abs(y - t.y))) + (u.cls === 'truck' && foes.some((f) => dist(f, t) <= 3) ? 50 : 0);
    if (d < bd) { bd = d; best = t; }
  }
  if (best && (best.x !== u.x || best.y !== u.y)) await walk(u, path(best.x, best.y));
}
async function autoTurn() {
  if (!B || !B.auto || B.phase === 'e' || B.busy || mode !== 'battle') return;
  B.busy = true; B.sel = null; B.step = 'idle'; menu(null); card(null); hud();
  for (const u of B.units.filter((x) => x.side === 'p' && !isStatic(x) && !x.done)) {
    if (!B || !B.auto) break;
    if (!alive(u)) continue;
    centreOn(u); await wait(300);
    // a truck drives for the zone; on a 'reach' mission, whoever can get into it this turn goes (that wins it)
    let there = false;
    if (B.zone.length && u.cls === 'truck') await toZone(u);
    else if (B.win.type === 'reach' && B.zone.length) { const { tiles, path } = reach(u, B.units, B.map), z = tiles.find((t) => B.zone.some(([x, y]) => x === t.x && y === t.y)); if (z) { await walk(u, path(z.x, z.y)); there = true; } }
    if (u.cls !== 'truck' && !there) {
      if (u.kits > 0 && hurtOf(u) > 0.45) { repair(u); sfx('buy'); banner(`🔧 ${pname(u)} ${T().repaired}`); await wait(600); }
      else {
        if (canSP(u, B)) await castSP(u);
        const pl = plan(u, B.units, B.map, playerOpt());
        if (pl?.path.length) await walk(u, pl.path);
        const w = pl?.w && weaponsOf(u).find((o) => o.slot === pl.w.slot);
        if (w && alive(pl.target) && canAttack(u, w, pl.target)) { await wait(200); await attack(u, w, pl.target); B.busy = true; }
      }
    }
    if (u.buf?.again && alive(u)) { delete u.buf.again; const pl = plan(u, B.units, B.map, playerOpt()); if (pl?.path.length) await walk(u, pl.path); const w = pl?.w && weaponsOf(u).find((o) => o.slot === pl.w.slot); if (w && alive(pl.target) && canAttack(u, w, pl.target)) { await attack(u, w, pl.target); B.busy = true; } }
    u.done = true;
    const o = over(); if (o) { B.busy = false; return endBattle(o); }
    await wait(150);
  }
  if (!B) return;
  B.busy = false; hud();
  if (B.auto && B.phase !== 'e' && B.units.filter((x) => x.side === 'p' && alive(x) && !isStatic(x)).every((x) => x.done)) await enemyTurn();
}
// salvage: now and then a part or weapon of a destroyed enemy is worth taking home
function salvage() {
  const got = [];
  for (const u of B.units.filter((x) => x.side === 'e' && !x.obj && !alive(x))) {
    if (Math.random() > (u.boss ? 0.8 : 0.22)) continue;
    const pool = ['wR', 'wL', 'sh', 'acc', 'armL', 'armR', 'legs', 'body'].map((s) => u[s]).filter((id) => id && ITEM[id]?.price);
    if (!pool.length) continue;
    const id = pool[Math.floor(Math.random() * pool.length)]; S.inv[id] = (S.inv[id] || 0) + 1; got.push(id);
  }
  return got;
}
async function endBattle(o) {
  if (B.phase === 'over') return;
  B.phase = 'over'; B.busy = true; menu(null); card(null);
  const t = T(), M = B.M;
  if (o === 'win') {
    sfx('win'); S.money += M.reward;
    for (const u of B.units.filter((x) => x.side === 'p' && !x.obj)) { const r = S.roster[u.ri]; if (r) { r.lv = u.lv; r.exp = u.exp; r.prof = { ...u.prof }; } }
    const got = salvage();
    const loot = got.length ? `<p class="loot">${t.salvage}${colon()}${got.map((id) => esc(iname(id))).join('、')}</p>` : '';
    if (M.patrol) { S.patrols = (S.patrols || 0) + 1; save(); await resultBox(`<h1>${t.victory}</h1><p>${t.reward(M.reward.toLocaleString())}</p>${loot}`, t.toBase); $('#hud').hidden = true; B = null; base(); return; }
    S.mi++; save();
    await resultBox(`<h1>${t.victory}</h1><p>${t.reward(M.reward.toLocaleString())}</p>${loot}`, t.next);
    $('#hud').hidden = true; mode = 'brief'; hideAll(); $('#screen').innerHTML = `<div class="brief"><h1>${esc(L(M))}</h1></div>`; $('#screen').hidden = false;
    await story(lines(storyOf(M).after));
    for (const id of M.join || []) addPilot(id);
    for (const id of M.leave || []) removePilot(id);
    if (S.mi >= CAMPAIGN.length) { $('#screen').innerHTML = `<div class="title"><div class="logo">${t.title}</div><p>${t.theEnd}</p><button class="big" data-act="title">OK</button></div>`; return; }
    briefing();
  } else {
    sfx('lose');
    const lostObj = B.units.some((u) => u.side === 'p' && u.obj && !alive(u));
    const again = await resultBox(`<h1 class="bad">${t.defeat}</h1>${lostObj ? `<p>${t.objLost}</p>` : ''}`, t.retry, t.toBase);
    $('#hud').hidden = true; if (again) sortie(M.patrol ? M : undefined); else { B = null; base(); }
  }
}
function resultBox(html, yes, no) {
  return new Promise((res) => {
    const m = $('#result'); m.innerHTML = `<div class="rb">${html}<button class="big" data-r="1">${yes}</button>${no ? `<button class="big ghost" data-r="0">${no}</button>` : ''}</div>`; m.hidden = false; navEl = null; setTimeout(kbFocus, 0);
    m.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; m.hidden = true; res(b.dataset.r === '1'); };
  });
}
function hideAll() { for (const id of ['#screen', '#hud', '#card', '#menu', '#story', '#result', '#atb']) $(id).hidden = true; }


// ================================================================ RPG：場景探索 + ATB 戰鬥（FF6 式）
// 出發後，隊伍帶頭的機甲在任務的長地圖上走：點地面或用方向鍵移動，走著走著會遇敵；寶箱有補給；
// 走到★標記就是這場任務的關鍵戰（頭目）。戰鬥是側面 ATB：時間槽滿了就能下指令，選指令時時間停住。
let FB = null, AB = null;
const PARTY_MAX = 4;
const itemsOf = () => (S.items = S.items || { kit: 5, ammo: 2, revive: 1 });
const partyIdx = () => deployList({ slots: PARTY_MAX });
function startField(M, isPatrol = false) {
  const seed = (M.seed || 1) + (isPatrol ? 101 + (S.patrols || 0) * 7 : 0);
  const Fd = makeField(M, seed), idx = partyIdx();
  const leader = makeUnit(S.roster[idx[0]], 'p', Fd.start[0], Fd.start[1], { ri: idx[0] });
  const units = [leader];
  for (const c of Fd.chests) { c.u = makeUnit({ pilot: 'grunt', ...OBJ_LOADOUT.depot, paint: 'olive' }, 'e', c.x, c.y, { obj: true }); units.push(c.u); }
  const gk = Fd.keyTeam[0];
  const goalU = Fd.goal && (Fd.boss ? makeUnit(gk, 'e', Fd.goal[0], Fd.goal[1], { boss: true, hold: true }) : makeUnit({ pilot: 'grunt', ...OBJ_LOADOUT.tower }, 'e', Fd.goal[0], Fd.goal[1], { obj: true }));
  if (goalU) units.push(goalU);
  // the party for the whole trip: full strength at the start, what is lost stays lost until camp
  const party = idx.map((ri) => ATB.fighter(S.roster[ri], 'p', { ri }));
  FB = { M, Fd, events: isPatrol ? [] : placeEvents(Fd, M), map: Fd.map, units, labels: [], said: {}, zone: Fd.goal ? [Fd.goal] : [], leader, goalU, party, steps: 0, sinceEnc: 0, patrol: isPatrol, sel: null, win: { type: 'all' }, reinf: [] };
  B = FB; scene = null;
  hideAll(); mode = 'field'; resize(); W3.load(FB); W3.focus(leader.x, leader.y);
  playMusic(CAMPAIGN.indexOf(M) >= 20 ? 'battle2' : 'brief');
  fieldHud();
  if (!S.fieldHelp) { S.fieldHelp = true; save(); setTimeout(() => fieldHint(), 600); }
}
function fieldHud() {
  if (!FB) return; if (FB.camp) return campHud(); const t = T(), alive = FB.party.filter(ATB.up).length;
  $('#hud').innerHTML = `<div class="hl"><b>${esc(L(FB.M))}</b><span>${FB.patrol ? '巡邏：自由探索，走到★回營地' : FB.Fd.boss ? `目標：擊敗${esc(L(PILOTS[FB.Fd.keyTeam[0].pilot]))}（★）` : '目標：抵達★標記'}</span>
    ${FB.patrol ? '' : `<small class="fhint">${esc(fieldHintShort())}</small>`}<small class="fparty">${FB.party.map((u) => `<span class="${ATB.up(u) ? '' : 'ko'}">${esc(u.name)} ${u.hpN}/${u.mhp}</span>`).join('')}</small></div>
    <div class="hr"><button data-act="fhint">❓ 提示</button><button data-act="fitems">🎒 道具</button><button data-act="auto" class="${prefs.auto ? 'on' : ''}">🤖 ${t.auto}${colon()}${prefs.auto ? t.on : t.off}</button><button data-act="codex">📖</button><button data-act="rotl">⟲</button><button data-act="rotr">⟳</button><button data-act="mute">${muted() ? '🔇' : '🔊'}</button><button data-act="fquit">回營地</button></div>`;
  $('#hud').hidden = false; void alive;
}
// where the ★ is, in screen words (the camera looks along (-sin θ, -cos θ))
function starWhere() {
  const g = FB.Fd.goal; if (!g) return '';
  const dx = g[0] - FB.leader.x, dy = g[1] - FB.leader.y, n = Math.abs(dx) + Math.abs(dy); if (n <= 1) return '★ 就在旁邊';
  const th = W3.camera3d.theta, upv = [-Math.sin(th), -Math.cos(th)], rt = [Math.cos(th), -Math.sin(th)];
  const u = dx * upv[0] + dy * upv[1], r = dx * rt[0] + dy * rt[1];
  const dir = Math.abs(u) > Math.abs(r) * 2 ? (u > 0 ? '上方' : '下方') : Math.abs(r) > Math.abs(u) * 2 ? (r > 0 ? '右邊' : '左邊') : (u > 0 ? '上' : '下') + (r > 0 ? '右' : '左') + '方';
  return `★ 在畫面${dir}，約 ${n} 格`;
}
function fieldHintShort() { const ch = FB.Fd.chests.filter((c) => !c.open).length; return `${starWhere()}${ch ? `・補給箱還有 ${ch} 個` : ''}`; }
async function fieldHint() {
  const M = FB.M, hint = FB.patrol ? '巡邏：在附近自由走動，遇敵練等級、撿補給箱。走到★就回營地。' : missionHint(M);
  await resultBox(`<h2>📌 目前要做什麼</h2>${hint ? `<p class="tl">${esc(hint)}</p>` : ''}<p class="tl"><b>目標：</b>${esc(FB.patrol ? '走到★回營地' : missionGoal(M))}。${esc(starWhere())}。</p>
    <ul class="tl"><li>點地面移動，或用方向鍵／WASD（按住會一直走）。拖曳或 Q／E 旋轉視角。</li><li>鍵盤：Enter／空白 對話・調查，I 道具，H 提示；戰鬥中方向鍵選指令、Enter 確定、Esc 返回，A 自動、F 加速。</li><li>走越久越容易遇敵；打不過可以選「撤退」（關鍵戰不行）。</li><li>綠色標記是補給箱，走到旁邊就會打開。</li><li>到★之前會先緊急整備：損傷修好一半、倒下的重啟、彈藥補滿。</li><li>「🎒 道具」可以在路上修理；「🤖 自動戰鬥」讓電腦下指令，戰鬥中右上角的 ⏩ 可以加速。</li></ul>`, '知道了');
}
function fieldHL() {
  const h = new Map(), W = FB.map[0].length;
  for (const [x, y] of FB.zone) h.set(y * W + x, 'zone');
  for (const c of FB.Fd.chests) if (!c.open) h.set(c.y * W + c.x, 'obj');
  if (FB.path) for (const p of FB.path) if (!h.has(p.y * W + p.x)) h.set(p.y * W + p.x, 'move');
  return h;
}
// walking: one square at a time, so an encounter can stop it
async function fieldWalk(path) {
  if (!FB || FB.walking) { if (FB) FB.newPath = path; return; }
  const F = FB; // this walk belongs to this map; if the map changes (battle lost, mission done, set off) it stops
  F.walking = true; F.path = path; F.lastStep = performance.now();
  try {
    while (FB === F && F.path && F.path.length && mode === 'field') {
      const s = F.path.shift(), u = F.leader;
      if (F.units.some((o) => o !== u && alive(o) && o.x === s.x && o.y === s.y)) { F.path = null; break; }
      await walk(u, [s], 140); F.lastStep = performance.now(); if (FB !== F) break;
      W3.focus(u.x, u.y); const fh = $('#hud .fhint'); if (fh && !F.camp) fh.textContent = fieldHintShort();
      F.steps++; F.sinceEnc++;
      if (F.newPath) { F.path = F.newPath; F.newPath = null; }
      if (!F.path.length && heldDir != null) { const st = keyStep(heldDir); if (st) F.path.push(st); }
      if (await afterStep()) { F.path = null; break; }
    }
  } catch (e) { console.error(e); oops(e); }
  finally { F.walking = false; F.path = null; F.lastStep = performance.now(); }
  // walked up to someone to talk to
  if (FB === F && F.talkTo) { const o = F.talkTo; F.talkTo = null; if (Math.abs(o.x - F.leader.x) + Math.abs(o.y - F.leader.y) <= 1) { F.leader.dir = Math.atan2(o.x - F.leader.x, o.y - F.leader.y); await interact(o); } }
}
async function afterStep() {
  const u = FB.leader, near = (o) => Math.abs(o.x - u.x) + Math.abs(o.y - u.y) <= 1;
  if (FB.camp) { const e = FB.exits.find((e) => e.x === u.x && e.y === u.y); if (e) { await campExit(e); return true; } return false; }
  const ev = (FB.events || []).find((e) => !e.done && e.x === u.x && e.y === u.y);
  if (ev) { await fieldEvent(ev); return true; }
  const c = FB.Fd.chests.find((c) => !c.open && near(c));
  if (c) { c.open = true; c.u.hp.body = 0; await openCrate(); return true; }
  if (FB.goalU && near(FB.goalU)) { await keyBattle(); return true; }
  // the danger rises with every step since the last fight
  if (FB.sinceEnc > 7 && Math.random() < Math.min(0.2, (FB.sinceEnc - 7) * 0.025)) { FB.sinceEnc = 0; await randomBattle(); return true; }
  return false;
}
async function openCrate() {
  const L2 = crateLoot(FB.Fd); sfx('buy');
  let text;
  if (L2.item) { itemsOf()[L2.item] = (itemsOf()[L2.item] || 0) + L2.n; text = `${ATB.ITEMS[L2.item].zh} ×${L2.n}`; }
  else if (L2.part) { S.inv[L2.part] = (S.inv[L2.part] || 0) + 1; text = iname(L2.part); }
  else { S.money += L2.money; text = `💰 ${L2.money}`; }
  save(); banner(`📦 補給箱：${text}`); await wait(900);
}
async function randomBattle() {
  const foes = formation(FB.Fd);
  const o = await runATB(foes, {});
  if (o === 'lose') return gameOver();
}
async function keyBattle() {
  if (FB.patrol || !FB.Fd.boss && !FB.goalU?.obj) { /* fallthrough */ }
  if (FB.patrol) { S.patrols = (S.patrols || 0) + 1; save(); await resultBox('<h1>巡邏結束</h1><p>回到營地休整。</p>', '回營地'); toCamp(); return; }
  ATB.restBeforeKey(FB.party); banner('🔧 緊急整備：損傷修復一半、彈藥補滿'); await wait(900);
  await story(lines({ zh: storyOf(FB.M).battle.start || [] }));
  const foes = FB.Fd.keyTeam;
  const o = await runATB(foes, { boss: true, key: true });
  if (o === 'win') return missionDone();
  if (o === 'lose') return gameOver();
}
async function gameOver() {
  sfx('lose'); $('#atb').hidden = true;
  const again = await resultBox(`<h1 class="bad">${T().defeat}</h1><p>全員大破。</p>`, '重新出發', '回營地');
  if (again) startField(FB.M, FB.patrol); else toCamp();
}
function toCamp() { $('#atb').hidden = true; $('#hud').hidden = true; FB = null; AB = null; B = null; camp(); }
function writeBack() {
  for (const u of FB.party) { const r = S.roster[u.ri]; if (r) { r.lv = u.lv; r.exp = u.exp; r.prof = { ...u.prof }; } }
  save();
}
async function missionDone() {
  const M = FB.M, t = T();
  writeBack(); S.money += M.reward; S.mi++; save();
  await resultBox(`<h1>${t.victory}</h1><p>${t.reward(M.reward.toLocaleString())}</p>`, t.next);
  $('#hud').hidden = true; FB = null; B = null; mode = 'brief'; hideAll();
  $('#screen').innerHTML = `<div class="brief"><h1>${esc(L(M))}</h1></div>`; $('#screen').hidden = false;
  await story(lines(storyOf(M).after));
  const joinedA = (M.join || []).filter((id) => addPilot(id));
  if (joinedA.length) await showPeople(joinedA, '新隊員加入', { join: true });
  for (const id of M.leave || []) removePilot(id);
  if (S.mi >= CAMPAIGN.length) { $('#screen').innerHTML = `<div class="title"><div class="logo">${t.title}</div><p>${t.theEnd}</p><button class="big" data-act="title">OK</button></div>`; return; }
  briefing();
}


// ================================================================ 營地：可以走動的地圖（RPG 的城鎮）
// 隊員的機甲站在營地各處，走過去就能聊天；商店、機庫、資料庫是地圖上的設施；從南邊的道路出發。
const CAMP_MAP = [
  'ffff..ff..ffffff',
  'f..............f',
  'f.bb.,,,,,,.bb.f',
  'f.bb.,,,,,,.bb.f',
  'f....,,,,,,....f',
  'f..............f',
  'f..,,,,,,,,,,...',
  'f..,,,,,,,,,,...',
  'f..............f',
  'f......rr......f',
  'f......rr......f',
  'ff.....rr.....ff',
];
const CAMP_SPOTS = [[6, 7], [9, 6], [4, 6], [11, 7], [6, 3], [9, 3], [3, 8], [12, 8], [7, 5]];
let campTalkI = {};
function camp() {
  FB = null; AB = null; B = null;
  hideAll(); mode = 'field'; playMusic('base');
  const map = CAMP_MAP.map((r) => r.split('')), M = CAMPAIGN[Math.min(S.mi, CAMPAIGN.length - 1)], ch = M.ch;
  const kai = S.roster.findIndex((r) => r.pilot === 'kai'), li = kai >= 0 ? kai : 0;
  const leader = makeUnit(S.roster[li], 'p', 7, 10, { ri: li });
  const units = [leader];
  S.roster.forEach((r, i) => { if (i === li || i >= CAMP_SPOTS.length + 1) return; const [x, y] = CAMP_SPOTS[units.length - 1]; const u = makeUnit(r, 'p', x, y, { ri: i }); u.talk = { kind: 'mate', pilot: r.pilot }; units.push(u); });
  const fac = (kit, x, y, kind, text) => { const u = makeUnit({ pilot: 'grunt', ...kit, paint: 'olive' }, 'e', x, y, { obj: true }); u.talk = { kind, text }; units.push(u); return u; };
  fac(OBJ_LOADOUT.depot, 4, 4, 'shop', '🛒 商店'); fac(OBJ_LOADOUT.truck, 11, 4, 'hangar', '🔧 機庫'); fac(OBJ_LOADOUT.tower, 8, 1, 'codex', '📖 資料庫');
  const exits = [{ x: 7, y: 11, kind: 'sortie' }, { x: 8, y: 11, kind: 'sortie' }, { x: 15, y: 6, kind: 'patrol' }, { x: 15, y: 7, kind: 'patrol' }];
  FB = { camp: true, M, map, units, labels: [], said: {}, zone: exits.map((e) => [e.x, e.y]), exits, leader, party: [], steps: 0, sinceEnc: 0, Fd: { chests: [], goal: null }, events: [], sel: null, win: { type: 'all' }, reinf: [] };
  B = FB; scene = null; void ch;
  resize(); W3.load(FB); W3.focus(7, 8);
  for (const u of units) if (u.talk?.kind === 'mate') u.dir = Math.atan2(leader.x - u.x, leader.y - u.y);
  campHud();
}
function campHud() {
  const M = FB.M, hint = missionHint(M);
  $('#hud').innerHTML = `<div class="hl campl"><b>營地・💰 ${S.money.toLocaleString()}</b><span>下一個任務：${esc(L(M))}</span><small class="fhint">${esc(hint ? hint.slice(0, 42) + (hint.length > 42 ? '…' : '') : '')}</small><small>走到隊員旁邊聊天（💬＝有重要的話，鍵盤按 Enter）・🛒商店 🔧機庫 📖資料庫・南邊道路▶出發・東邊🧭巡邏・Esc 選單、H 提示</small></div>
    <div class="hr"><button data-act="cguide">📌 目前要做什麼</button><button data-act="cmenu">☰ 選單</button><button data-act="codex">📖</button><button data-act="rotl">⟲</button><button data-act="rotr">⟳</button><button data-act="mute">${muted() ? '🔇' : '🔊'}</button></div>`;
  $('#hud').hidden = false;
}
// the floating marks: 💬 over people with something to say, the facilities, the exits, the ！ events on a mission map
function fieldMarks() {
  const out = [];
  if (FB.camp) {
    for (const u of FB.units) if (u.talk) out.push({ u, text: u.talk.kind === 'mate' ? (BONDS.some((b) => b.who === u.talk.pilot && bondOpen(S, b)) ? '💬' : '…') : u.talk.text });
    out.push({ u: { x: 7, y: 11 }, text: '▶ 出發' }, { u: { x: 15, y: 6 }, text: '🧭 巡邏' });
  }
  for (const e of FB.events || []) if (!e.done) out.push({ u: e, text: '！', col: '#6a4a10' });
  if (!FB.camp && FB.goalU) out.push({ u: FB.goalU, text: '★' });
  return out;
}
// the marks, drawn flat on top: a rounded tag that bobs a little
function drawMarks() {
  const t = performance.now() / 1000;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const m of fieldMarks()) {
    const p = W3.project(m.u.x, m.u.y, m.u === FB.leader ? 1.6 : 1.5); if (!p.on) continue;
    const x = p.x * VW, y = p.y * VH - (m.text === '！' ? Math.abs(Math.sin(t * 3)) * 6 : 0);
    const big = m.text === '！' || m.text === '💬';
    g.font = `bold ${big ? 22 : 16}px "Noto Sans TC", sans-serif`;
    const w = Math.max(28, g.measureText(m.text).width + 14), h = big ? 32 : 26;
    g.fillStyle = m.text === '！' ? '#e0c060' : '#ece6d4'; g.strokeStyle = '#1a1814'; g.lineWidth = 2;
    g.beginPath(); g.roundRect(x - w / 2, y - h / 2, w, h, 7); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(x - 5, y + h / 2 - 1); g.lineTo(x, y + h / 2 + 6); g.lineTo(x + 5, y + h / 2 - 1); g.fill();
    g.fillStyle = '#1a1814'; g.fillText(m.text, x, y + 1);
  }
}
async function interact(o) {
  if (!o?.talk || FB.busy) return; FB.busy = true;
  try {
    const t = o.talk;
    if (t.kind === 'mate') {
      const bd = BONDS.find((b) => b.who === t.pilot && bondOpen(S, b));
      if (bd) { await story(bd.lines); S.seen = S.seen || {}; S.seen[bd.id] = true; Talk.apply(S, bd.who + '+1'); save(); }
      else {
        const ch = FB.M.ch, pool = CAMP?.[t.pilot]?.[ch] || CAMP?.[t.pilot]?.[Object.keys(CAMP?.[t.pilot] || {}).filter((k) => +k <= ch).pop()] || [];
        const i = campTalkI[t.pilot] = ((campTalkI[t.pilot] ?? -1) + 1) % Math.max(1, pool.length);
        await story(pool[i] || [`${Talk.NAMES[t.pilot] || ''}|……嗯？沒事，只是在想事情。`]);
      }
      campHud();
    } else if (t.kind === 'shop' || t.kind === 'hangar') { baseTab = t.kind; base(); }
    else if (t.kind === 'codex') openCodex();
  } finally { if (FB) FB.busy = false; }
}
async function campExit(e) {
  if (e.kind === 'sortie') { if (await resultBox(`<h2>出發</h2><p>前往「${esc(L(FB.M))}」？</p><p class="tl">${esc(missionHint(FB.M))}</p>`, '▶ 出發', '再等等')) { const over = S.roster.filter((r) => weight(r) > power(r)); if (over.length) { banner(`${over.map((x) => L(PILOTS[x.pilot])).join('、')}：${T().overweight}`); return; } startField(CAMPAIGN[S.mi]); } }
  else if (e.kind === 'patrol') { if (await resultBox('<h2>🧭 巡邏</h2><p>在附近走一趟：遇敵練等級、找補給箱。</p>', '出發', '不了')) startField(patrol(S.mi, S.patrols || 0), true); }
}
// mission maps: two ！ spots along the way to the ★, each a short scene
function placeEvents(Fd, M) {
  const evs = STORY.m[M.id]?.field || []; if (!evs.length || !Fd.goal) return [];
  const path = pathTo(Fd.map, { x: Fd.start[0], y: Fd.start[1] }, { x: Fd.goal[0], y: Fd.goal[1] }, () => false) || [];
  const seen = (S.fe || {})[M.id] || [];
  return evs.map((ls, i) => { const at = path[Math.floor(path.length * (i === 0 ? 0.28 : 0.62))]; return at && !Fd.chests.some((c) => c.x === at.x && c.y === at.y) ? { x: at.x, y: at.y, lines: ls, i, done: !!seen[i] } : null; }).filter(Boolean);
}
async function fieldEvent(e) {
  e.done = true; S.fe = S.fe || {}; (S.fe[FB.M.id] = S.fe[FB.M.id] || [])[e.i] = true; save();
  await story(e.lines); fieldHud();
}


// ================================================================ 鍵盤操作
// 對話：Enter／空白／Z 繼續；選項、彈出視窗、戰鬥指令：方向鍵選、Enter 確定、Esc／X 返回。
// 地圖：方向鍵／WASD 走，Enter／空白／Z 跟面前的人說話，I 道具，H 提示，Q／E 轉視角，Esc 選單。戰鬥：A 自動、F 速度。
let navEl = null, kbUsed = false;
document.addEventListener('keydown', () => { kbUsed = true; }, true);
document.addEventListener('pointerdown', () => { kbUsed = false; }, true);
// a menu just opened: if the keyboard is being used, mark its first choice
function kbFocus() { if (!kbUsed) return; const l = navList(); if (l && l.length && !l.includes(navEl)) navTo(l, 0); }
function navList() {
  const vis = (sel) => { const el = $(sel); return el && !el.hidden; };
  if (vis('#story')) return [...document.querySelectorAll('#story .opt')];
  if (vis('#result')) return [...document.querySelectorAll('#result button:not(:disabled)')];
  if (mode === 'atb' && vis('#atbcmd')) return [...document.querySelectorAll('#atbcmd button:not(:disabled)')];
  if (mode !== 'field' && mode !== 'atb' && vis('#screen')) return [...document.querySelectorAll('#screen button:not(:disabled)')];
  return null;
}
function navTo(list, i) {
  document.querySelectorAll('.kfocus').forEach((x) => x.classList.remove('kfocus'));
  navEl = list[(i + list.length) % list.length]; navEl.classList.add('kfocus'); navEl.scrollIntoView({ block: 'nearest' });
  navEl.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })); // the battle cursor follows the target
}
const OK = (k) => k === 'Enter' || k === ' ' || k === 'z' || k === 'Z';
const BACK = (k) => k === 'Escape' || k === 'x' || k === 'X' || k === 'Backspace';
document.addEventListener('keydown', (e) => {
  if (e.target.matches?.('input, select, textarea') || e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key, list = navList();
  if (list) {
    const storyOpen = !$('#story').hidden;
    if (storyOpen && !list.length) { if (OK(k)) { e.preventDefault(); $('#story').click(); setTimeout(kbFocus, 60); } return; }
    if (!list.length) return;
    let i = list.indexOf(navEl);
    if (['ArrowDown', 'ArrowRight', 's', 'S', 'Tab'].includes(k) && !(k === 'Tab' && e.shiftKey)) { e.preventDefault(); e.stopImmediatePropagation(); navTo(list, i < 0 ? 0 : i + 1); return; }
    if (['ArrowUp', 'ArrowLeft', 'w', 'W'].includes(k) || (k === 'Tab' && e.shiftKey)) { e.preventDefault(); e.stopImmediatePropagation(); navTo(list, i < 0 ? list.length - 1 : i - 1); return; }
    if (OK(k)) { e.preventDefault(); e.stopImmediatePropagation(); (i < 0 ? list[0] : list[i]).click(); navEl = null; setTimeout(kbFocus, 60); return; }
    if (BACK(k) && mode === 'base') { e.preventDefault(); camp(); return; }
    if (BACK(k)) {
      e.preventDefault(); e.stopImmediatePropagation();
      const back = document.querySelector('#atbcmd:not([hidden]) [data-c="back"]') || document.querySelector('#result:not([hidden]) [data-r="0"]') || (document.querySelector('#result:not([hidden])') && list.length === 1 ? list[0] : null);
      if (back) { back.click(); navEl = null; setTimeout(kbFocus, 60); }
      return;
    }
    if (mode === 'atb' && (k === 'a' || k === 'A')) { e.preventDefault(); $('[data-act="atbauto"]')?.click(); }
    if (mode === 'atb' && (k === 'f' || k === 'F')) { e.preventDefault(); $('[data-act="atbspeed"]')?.click(); }
    return;
  }
  if (mode === 'atb') {
    if (k === 'a' || k === 'A') $('[data-act="atbauto"]')?.click();
    if (k === 'f' || k === 'F') $('[data-act="atbspeed"]')?.click();
    return;
  }
  if (mode === 'base' && BACK(k)) { e.preventDefault(); camp(); return; }
  if (mode !== 'field' || !FB || FB.walking) return;
  if (OK(k)) {
    e.preventDefault();
    // whoever stands in front, or anyone next to the leader
    const L = FB.leader, fx = L.x + Math.round(Math.sin(L.dir || 0)), fy = L.y + Math.round(Math.cos(L.dir || 0));
    const near = FB.units.filter((o) => o !== L && o.talk && alive(o) && Math.abs(o.x - L.x) + Math.abs(o.y - L.y) <= 1);
    const o = near.find((o) => o.x === fx && o.y === fy) || near[0];
    if (o) { L.dir = Math.atan2(o.x - L.x, o.y - L.y); interact(o); }
    return;
  }
  if (k === 'q' || k === 'Q') W3.snap(-Math.PI / 4);
  else if (k === 'e' || k === 'E') W3.snap(Math.PI / 4);
  else if (k === 'h' || k === 'H' || k === '?') { if (FB.camp) $('[data-act="cguide"]')?.click(); else fieldHint(); }
  else if ((k === 'i' || k === 'I') && !FB.camp) fieldItems();
  else if (k === 'Escape' || k === 'm' || k === 'M') { if (FB.camp) $('[data-act="cmenu"]')?.click(); else fieldHint(); }
}, true);

// ---------------------------------------------------------------- the ATB battle
const nextFrame = () => new Promise((r) => requestAnimationFrame(r));
async function runATB(foeKits, opt) {
  try { return await runATB0(foeKits, opt); }
  catch (e) {
    console.error(e); oops(e);
    $('#atb').hidden = true; $('#atbcmd').hidden = true; AB = null;
    if (FB) { mode = 'field'; B = FB; fieldHud(); }
    return 'error';
  }
}
// something went wrong: say so on screen (so it can be reported) and carry on
function oops(e) { banner(`⚠ 出了點問題，已自動恢復（${String(e?.message || e).slice(0, 60)}）`); }
window.addEventListener('error', (e) => { if (mode === 'field' || mode === 'atb') oops(e.error || e.message); });
window.addEventListener('unhandledrejection', (e) => { if (mode === 'field' || mode === 'atb') oops(e.reason); });
async function runATB0(foeKits, opt) {
  const party = FB.party;
  for (const u of party) { u.atb = Math.random() * 50; u.spUsed = false; u.will = 100; u.buf = {}; u.st = {}; u.guard = false; }
  const foes = foeKits.map((k) => ATB.fighter(k, 'e', { boss: !!k.boss }));
  const Bt = ATB.newBattle(party, foes, { boss: !!opt.boss, bonds: S.b || {} });
  AB = { B: Bt, opt, said: {}, acts: 0, downSaid: {} };
  const ground = FB.map[FB.leader.y][FB.leader.x];
  A3.setSpeed(prefs.atbSpeed || 1);
  A3.start(Bt, { theme: FB.M.theme || 'hills', weather: FB.M.weather || 'clear', ground, map: FB.map, at: FB.leader });
  mode = 'atb'; $('#hud').hidden = true; $('#atb').hidden = false; atbPanel(true); atbBar();
  sfx('start'); playMusic(opt.boss ? 'battle2' : 'battle');
  banner(opt.boss ? '⚠ 關鍵戰' : '遭遇敵人！'); await wait(700 / (prefs.atbSpeed || 1));
  if (opt.key && (FB.M.boss || storyOf(FB.M).battle.boss)) await story(lines({ zh: storyOf(FB.M).battle.boss || [] }));
  let last = performance.now();
  while (!ATB.outcome(Bt)) {
    await nextFrame(); if (!AB || AB.B !== Bt) return 'quit';
    const nowT = performance.now(), dt = Math.min(0.1, (nowT - last) / 1000) * (prefs.atbSpeed || 1); last = nowT;
    const u = ATB.tick(Bt, dt); atbPanel();
    if (!u) continue;
    const pre = ATB.beginTurn(Bt, u); for (const s of pre) await A3.play(s);
    if (!ATB.up(u)) { u.atb = 0; await afterSteps(Bt); continue; }
    AB.acting = u;
    let steps;
    if (u.side === 'e' || prefs.auto) { await wait(150 / (prefs.atbSpeed || 1)); steps = ATB.autoAct(Bt, u, itemsOf()); }
    else steps = await command(u);
    AB.acting = null; AB.cursor = null;
    for (const s of steps) await showStep(s);
    if (u.side === 'p') AB.acts++;
    if (opt.key && AB.acts === 6 && !AB.said.t3) { AB.said.t3 = true; await story(lines({ zh: storyOf(FB.M).battle.turn3 || [] })); }
    await afterSteps(Bt);
    last = performance.now();
  }
  const o = ATB.outcome(Bt);
  $('#atbcmd').hidden = true;
  if (o === 'win') {
    sfx('win'); const r = ATB.rewards(Bt); S.money += r.money;
    const ups = [];
    for (const u of party) { const before = u.lv; if (learn(u) && ATB.up(u)) { const m0 = u.mhp; const k = 1 + (u.lv - 1) * 0.05, k0 = 1 + (before - 1) * 0.05; u.mhp = Math.round(u.mhp * k / k0); u.hpN += u.mhp - m0; ups.push(`${u.name} Lv${u.lv}`); } }
    const got = []; for (const f of foes) if (Math.random() < (f.boss ? 0.7 : 0.12)) { const pool = ['wR', 'wL', 'sh', 'armL', 'legs'].map((s2) => f[s2]).filter((id) => id && ITEM[id]?.price); if (pool.length) { const id = pool[Math.floor(Math.random() * pool.length)]; S.inv[id] = (S.inv[id] || 0) + 1; got.push(iname(id)); } }
    writeBack();
    if (prefs.auto && !opt.key) { banner(`勝利！經驗 ${r.exp}・💰 ${r.money.toLocaleString()}${ups.length ? '・升級！' + ups.join('、') : ''}${got.length ? '・' + got.join('、') : ''}`); await wait(1100); }
    else await resultBox(`<h1>${opt.key ? T().victory : '勝利！'}</h1><p>經驗 ${r.exp}・💰 ${r.money.toLocaleString()}</p>${ups.length ? `<p class="lvup">升級！${ups.join('、')}</p>` : ''}${got.length ? `<p class="loot">戰利品：${got.join('、')}</p>` : ''}`, '繼續');
  } else if (o === 'fled') { banner('成功撤退'); await wait(600); }
  // the knocked out stay down until revived or back at camp; nobody up means it is over
  $('#atb').hidden = true; AB = null;
  if (o !== 'lose') { mode = 'field'; B = FB; fieldHud(); playMusic(CAMPAIGN.indexOf(FB.M) >= 20 ? 'battle2' : 'brief'); }
  return o;
}
async function showStep(s) {
  if (s.kind === 'sp') banner(`✦ ${s.a.name}「${s.sp.zh}」`);
  if (s.support) banner(`🤝 連攜攻擊：${s.a.name}`);
  if (s.cover) banner(`🛡 ${s.cover.who.name} 擋在 ${s.cover.for.name} 前面！`);
  if (s.kind === 'item') banner(`🎒 ${s.a.name}：${ATB.ITEMS[s.id].zh}${s.target && s.target !== s.a ? ' → ' + s.target.name : ''}`);
  if (s.kind === 'flee') banner(s.ok ? '撤退！' : '撤退失敗！');
  if (s.kind === 'attack' && s.w && s.a.side === 'p' && !s.support) label2(s.a, s.w);
  await A3.play(s); atbPanel(true);
}
function label2() {}
async function afterSteps(Bt) {
  for (const u of Bt.party) if (!ATB.up(u) && !AB.downSaid[u.pilot]) { AB.downSaid[u.pilot] = true; const line = Talk.DOWN[u.pilot]; if (line && !FB.patrol) await story([line]); }
  for (const u of Bt.party) if (ATB.up(u)) AB.downSaid[u.pilot] = false;
}
// the top-right buttons: auto battle and speed
function atbBar() {
  const sp = prefs.atbSpeed || 1;
  $('#atbbar').innerHTML = `<button data-act="atbauto" class="${prefs.auto ? 'on' : ''}">🤖 自動：${prefs.auto ? '開' : '關'}</button><button data-act="atbspeed" class="${sp > 1 ? 'on' : ''}">⏩ ×${sp}</button>`;
}
// the bottom window: enemies on the left, the party on the right with their gauges
function atbPanel(full) {
  if (!AB) return; const Bt = AB.B;
  const nowT = performance.now(); if (!full && nowT - (AB.pt || 0) < 80) return; AB.pt = nowT;
  const el = $('#atbpan');
  if (full || !el.firstChild) {
    el.innerHTML = `<div class="foes">${Bt.foes.map((u, i) => `<div class="fn ${ATB.up(u) ? '' : 'gone'}" data-f="${i}">${esc(u.boss ? '★' + u.name : u.name)}${ATB.up(u) && ATB.brokenParts(u).length ? `<span class="brk"> ✕${ATB.brokenParts(u).map((p) => ATB.PART_ZH(u, p)).join('・')}</span>` : ''}${u.boss ? `<i class="bhp"><s style="width:${u.hpShow / u.mhp * 100}%"></s></i>` : ''}</div>`).join('')}</div>
    <div class="pty">${Bt.party.map((u, i) => `<div class="pr ${ATB.up(u) ? '' : 'ko'} ${u.hpN < u.mhp * 0.25 && ATB.up(u) ? 'low' : ''}" data-p="${i}"><b>${esc(u.name)}</b><span class="hp">${Math.max(0, Math.round(u.hpShow ?? u.hpN))}<small>/${u.mhp}</small></span><i class="atb"><s></s></i><em class="wl">士氣 ${willOf(u)}${ATB.canSP(u) ? ' ✦' : ''}${ATB.brokenParts(u).length ? `<br><span class="brk">✕${ATB.brokenParts(u).map((p) => ATB.PART_ZH(u, p)).join('・')}</span>` : ''}</em></div>`).join('')}</div>`;
  }
  el.querySelectorAll('.pr').forEach((r, i) => { const u = Bt.party[i]; r.querySelector('.atb s').style.width = (u.atb) + '%'; r.querySelector('.atb').classList.toggle('full', u.atb >= 100); r.querySelector('.hp').firstChild.nodeValue = Math.max(0, Math.round(u.hpShow ?? u.hpN)); });
}
// the player's command for u: resolves with the steps of the action
function command(u) {
  return new Promise((done) => {
    const Bt = AB.B, cmd = $('#atbcmd'), ws = weaponsOf(u), inv = itemsOf();
    const finish = (steps) => { cmd.hidden = true; AB.cursor = null; AB.pick = null; AB.cmdAuto = null; done(steps); };
    AB.cmdAuto = () => finish(ATB.autoAct(Bt, u, inv));
    const main = () => {
      const sp = ATB.spOf(u);
      cmd.innerHTML = `<div class="who">${esc(u.name)}</div>
        <button data-c="atk">攻擊<small>${esc(ws[0] ? (ws[0].slot === 'fist' ? L(ws[0].w) : iname(ws[0].w.id)) : '')}</small></button>
        <button data-c="wpn">武器 ▸</button>
        ${sp ? `<button data-c="sp" ${ATB.canSP(u) ? '' : 'disabled'}>✦ ${esc(sp.zh)}<small>${ATB.canSP(u) ? esc(sp.desc) : `士氣 ${willOf(u)}／${sp.need}`}</small></button>` : ''}
        <button data-c="itm">道具 ▸</button><button data-c="def">防禦</button>${Bt.boss ? '' : '<button data-c="run">撤退</button>'}`;
      cmd.hidden = false; setTimeout(kbFocus, 0);
    };
    const target = (side, then) => {
      const list = side === 'foe' ? ATB.foesOf(Bt, u) : side === 'down' ? Bt.party.filter((o) => !ATB.up(o)) : Bt.party.filter(ATB.up);
      if (!list.length) return main();
      AB.cursor = list[0];
      AB.pick = (x) => { if (list.includes(x)) then(x); };
      setTimeout(kbFocus, 0);
      cmd.innerHTML = `<div class="who">選擇目標</div>${list.map((o, i) => `<button data-t="${i}">${esc(o.name)}<small>${o.hpN}/${o.mhp}</small></button>`).join('')}<button class="ghost" data-c="back">返回</button>`;
      cmd.onmouseover = (e) => { const b = e.target.closest('[data-t]'); if (b) AB.cursor = list[+b.dataset.t]; };
      cmd.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.t != null) then(list[+b.dataset.t]); else if (b.dataset.c === 'back') { AB.cursor = null; AB.pick = null; cmd.onclick = onMain; cmd.onmouseover = null; main(); } };
    };
    const weapon = (wi) => { const w = ws[wi]; if (!w) return finish(ATB.defend(Bt, u)); if (ATB.isAoe(w)) finish(ATB.attack(Bt, u, wi)); else target('foe', (d) => finish(ATB.attack(Bt, u, wi, d))); };
    const onMain = (e) => {
      const b = e.target.closest('button'); if (!b || b.disabled) return; const c = b.dataset.c; sfx('click');
      if (c === 'atk') weapon(0);
      else if (c === 'wpn') { cmd.innerHTML = `<div class="who">武器</div>${ws.map((o, i) => `<button data-w="${i}" ${o.slot === 'sh' && u.ammo <= 0 ? 'disabled' : ''}>${esc(o.slot === 'fist' ? L(o.w) : iname(o.w.id))}<small>${o.w.dmg}×${o.w.shots}${ATB.isAoe(o) ? '・全體' : ''}${o.slot === 'sh' ? `・彈 ${u.ammo}` : ''}</small></button>`).join('')}<button class="ghost" data-c="back">返回</button>`; }
      else if (b.dataset.w != null) weapon(+b.dataset.w);
      else if (c === 'sp') { const sp = ATB.spOf(u); if (sp.target === 'foe') target('foe', (d) => finish(ATB.useSP(Bt, u, d))); else finish(ATB.useSP(Bt, u)); }
      else if (c === 'itm') { cmd.innerHTML = `<div class="who">道具</div>${Object.entries(ATB.ITEMS).filter(([id]) => inv[id] > 0).map(([id, it]) => `<button data-i="${id}">${esc(it.zh)} ×${inv[id]}<small>${esc(it.desc)}</small></button>`).join('') || '<p class="hint">沒有道具。</p>'}<button class="ghost" data-c="back">返回</button>`; }
      else if (b.dataset.i) { const id = b.dataset.i, it = ATB.ITEMS[id]; if (it.target === 'none') finish(ATB.useItem(Bt, u, id, u, inv)); else target(it.target === 'down' ? 'down' : 'ally', (x) => { save(); finish(ATB.useItem(Bt, u, id, x, inv)); }); }
      else if (c === 'def') finish(ATB.defend(Bt, u));
      else if (c === 'run') finish(ATB.flee(Bt, u));
      else if (c === 'back') main();
    };
    cmd.onclick = onMain; cmd.onmouseover = null; main();
  });
}
// the field's item window (outside battle): repair kits on the party
function fieldItems() {
  const inv = itemsOf(), m = $('#result');
  m.innerHTML = `<div class="rb fitems"><h2>道具</h2>${FB.party.map((u, i) => `<div class="fpr ${ATB.up(u) ? '' : 'ko'}"><b>${esc(u.name)}</b> ${u.hpN}/${u.mhp}${u.sh ? `・彈 ${u.ammo}/${u.maxAmmo}` : ''}
    ${Object.entries(ATB.ITEMS).filter(([id, it]) => inv[id] > 0 && it.target !== 'none').map(([id, it]) => `<button class="small" data-fi="${id}" data-fp="${i}" ${it.target === 'down' ? (ATB.up(u) ? 'disabled' : '') : (ATB.up(u) ? '' : 'disabled')}>${esc(it.zh)} ×${inv[id]}</button>`).join('')}</div>`).join('')}
    ${inv.team > 0 ? '<button data-fi="team">野戰整備車（全體）</button>' : ''}<button class="big" data-fclose="1">關閉</button></div>`;
  m.hidden = false;
  m.onclick = (e) => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    if (b.dataset.fclose) { m.hidden = true; fieldHud(); return; }
    const id = b.dataset.fi, u = FB.party[+b.dataset.fp] || FB.party[0];
    ATB.useItem({ party: FB.party, foes: [], all: FB.party }, u, id, u, inv); sfx('buy'); save(); fieldItems();
  };
}

function fieldTap(p) {
  if (!FB || !p || !$('#result').hidden || !$('#story').hidden) return;
  const u = FB.leader; if (p.x === u.x && p.y === u.y) return;
  const blocked = (x, y) => FB.units.some((o) => o !== u && alive(o) && o.x === x && o.y === y && !(x === p.x && y === p.y));
  let path = pathTo(FB.map, u, p, blocked);
  // tapping a crate or the goal: walk up next to it
  const hit = FB.units.find((o) => o !== u && alive(o) && o.x === p.x && o.y === p.y);
  if (hit && hit.talk && Math.abs(hit.x - u.x) + Math.abs(hit.y - u.y) <= 1) { u.dir = Math.atan2(hit.x - u.x, hit.y - u.y); interact(hit); return; }
  if (path && hit) { path = path.slice(0, -1); if (hit.talk) FB.talkTo = hit; }
  if (path && path.length) { sfx('click'); fieldWalk(path); }
}

// ---------------------------------------------------------------- input
let drag = null; const touches = new Map();
gl.addEventListener('contextmenu', (e) => e.preventDefault());
gl.addEventListener('pointerdown', (e) => {
  if (mode !== 'battle' && mode !== 'field') return; gl.setPointerCapture(e.pointerId);
  touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
  drag = { x: e.clientX, y: e.clientY, moved: false, pan: e.button === 2 || e.button === 1 || e.shiftKey || touches.size > 1, n: touches.size };
});
gl.addEventListener('pointermove', (e) => {
  if (B && mode === 'battle' && e.pointerType === 'mouse' && !drag) B.hover = screenToTile(e.clientX, e.clientY);
  if (!drag || !touches.has(e.pointerId)) return;
  const prev = touches.get(e.pointerId), dx = e.clientX - prev.x, dy = e.clientY - prev.y;
  if (touches.size >= 2) { // two fingers: move together to pan, apart to zoom
    const [a, b] = [...touches.values()], d0 = Math.hypot(a.x - b.x, a.y - b.y); touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const [c, d] = [...touches.values()], d1 = Math.hypot(c.x - d.x, c.y - d.y); if (d0 > 0) W3.zoomBy(d1 / d0); W3.pan(dx / 2, dy / 2); drag.moved = true; return;
  }
  touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 6) drag.moved = true;
  if (!drag.moved) return;
  if (drag.pan) W3.pan(dx, dy); else W3.rotate(-dx * 0.008, dy * 0.003);
});
const up = (e) => {
  if (!drag) return; touches.delete(e.pointerId);
  if (!drag.moved && drag.n === 1 && touches.size === 0) { if (mode === 'field') fieldTap(screenToTile(e.clientX, e.clientY)); else tapTile(screenToTile(e.clientX, e.clientY)); }
  if (touches.size === 0) drag = null;
};
gl.addEventListener('pointerup', up); gl.addEventListener('pointercancel', up);
gl.addEventListener('wheel', (e) => { if (mode !== 'battle' && mode !== 'field') return; e.preventDefault(); W3.zoomBy(e.deltaY < 0 ? 1.12 : 1 / 1.12); }, { passive: false });
cv.addEventListener('click', (e) => { if (mode !== 'atb' || !AB?.pick) return; const r = cv.getBoundingClientRect(), u = A3.unitAt(e.clientX - r.left, e.clientY - r.top, VW, VH); if (u) AB.pick(u); });
document.addEventListener('keydown', (e) => {
  const k = KEYDIR[e.key]; if (k == null || mode !== 'field' || !FB) return; e.preventDefault(); heldDir = k;
  if (FB.walking || !$('#result').hidden || !$('#story').hidden) return;
  const st = keyStep(k); if (st) fieldWalk([st]); else if (FB.bump?.talk) { FB.leader.dir = Math.atan2(FB.bump.x - FB.leader.x, FB.bump.y - FB.leader.y); interact(FB.bump); }
});
document.addEventListener('keyup', (e) => { if (KEYDIR[e.key] === heldDir) heldDir = null; });
window.addEventListener('blur', () => { heldDir = null; });
const KEYDIR = { ArrowUp: 0, w: 0, W: 0, ArrowRight: 1, d: 1, D: 1, ArrowDown: 2, s: 2, S: 2, ArrowLeft: 3, a: 3, A: 3 };
let heldDir = null;
function keyStep(k) {
  // screen directions on the grid: the camera looks along (-sin θ, -cos θ)
  const th = W3.camera3d.theta, up = [-Math.sin(th), -Math.cos(th)], rt = [Math.cos(th), -Math.sin(th)];
  const v = [up, rt, [-up[0], -up[1]], [-rt[0], -rt[1]]][k], st = Math.abs(v[0]) > Math.abs(v[1]) ? [Math.sign(v[0]), 0] : [0, Math.sign(v[1])];
  const x = FB.leader.x + st[0], y = FB.leader.y + st[1];
  FB.bump = FB.units.find((o) => o !== FB.leader && alive(o) && o.x === x && o.y === y) || null;
  return passable(FB.map, x, y) && !FB.bump ? { x, y } : null;
}
document.addEventListener('keydown', (e) => { if (mode !== 'battle') return; if ((e.key === 'a' || e.key === 'A') && B) toggleAuto(); if (e.key === 'q' || e.key === 'Q') W3.snap(-Math.PI / 4); if (e.key === 'e' || e.key === 'E') W3.snap(Math.PI / 4); });
document.addEventListener('click', async (e) => {
  const b = e.target.closest('button'); if (!b || b.disabled) return;
  const a = b.dataset.act;
  if ((a === 'new' || a === 'continue' || a === 'slotnew' || a === 'slotdel') && e.target.closest('[data-slot]')) setSlot(+e.target.closest('[data-slot]').dataset.slot);
  if (a === 'slotdel') { if (confirm(prefs.lang === 'en' ? `Delete slot ${slot + 1}?` : `確定要刪除存檔 ${slot + 1} 嗎？`)) { try { localStorage.removeItem(SLOTS[slot].key); } catch (err) { /* ignore */ } title(); } return; }
  if (a === 'new' || a === 'slotnew') { if (!loadSave() || confirm(T().newGame)) newGame(); }
  else if (a === 'continue') { S = Talk.ensure(loadSave()); if (S.chSeen == null) S.chSeen = CAMPAIGN[Math.min(S.mi, CAMPAIGN.length - 1)].ch; camp(); }
  else if (a === 'title') title();
  else if (a === 'codex') openCodex();
  else if (a === 'music') { setMusic(!musicEnabled()); if (musicEnabled()) playMusic('title'); title(); }
  else if (a === 'gfx') { prefs.gfx = GFX.hi ? 'pixel' : 'hi'; savePrefs(); location.reload(); }
  else if (a === 'lang') { prefs.lang = prefs.lang === 'en' ? 'zh' : 'en'; savePrefs(); document.documentElement.lang = prefs.lang === 'en' ? 'en' : 'zh-Hant'; mode === 'base' ? base() : title(); }
  else if (b.dataset.tab) { baseTab = b.dataset.tab; base(); }
  else if (b.dataset.person) { await resultBox(`<div class="pcards">${personCard(b.dataset.person)}</div>`, '關閉'); }
  else if (a === 'fhint' && FB) await fieldHint();
  else if (a === 'tocamp') camp();
  else if (a === 'cmenu') { baseTab = 'hangar'; base(); }
  else if (a === 'cguide' && FB?.camp) await resultBox(guideBox(FB.M).replace(/準備好就按「[^」]*」/, '準備好就走到南邊的道路出發'), '知道了');
  else if (b.dataset.bond) { const bd = BONDS.find((x) => x.id === b.dataset.bond); if (bd) (async () => { hideAll(); await story(bd.lines); S.seen = S.seen || {}; S.seen[bd.id] = true; Talk.apply(S, bd.who + '+1'); save(); base(); })(); }
  else if (b.dataset.scat) { shopCat = b.dataset.scat; shopPage = 0; base(); }
  else if (b.dataset.spage) { shopPage = Math.max(0, shopPage + +b.dataset.spage); base(); }
  else if (b.dataset.dp != null) { const M = CAMPAIGN[Math.min(S.mi, CAMPAIGN.length - 1)], i = +b.dataset.dp; let d = deployList(M); if (d.includes(i)) d = d.filter((x) => x !== i); else if (d.length < slotsOf(M)) d.push(i); else { d.pop(); d.push(i); } S.deploy = d.length ? d : null; save(); sfx('click'); base(); }
  else if (a === 'patrol') startField(patrol(S.mi, S.patrols || 0), true);
  else if (a === 'fitems' && FB) fieldItems();
  else if (a === 'fquit' && FB) { if (confirm('回營地？這一趟的進度會放棄。')) { writeBack(); toCamp(); } }
  else if (b.dataset.h) { hsel = +b.dataset.h; base(); }
  else if (b.dataset.paint) { (S.roster[hsel] || S.roster[0]).paint = b.dataset.paint; save(); sfx('click'); base(); }
  else if (b.dataset.ibuy) { const it = ATB.ITEMS[b.dataset.ibuy]; if (S.money >= it.price) { S.money -= it.price; itemsOf()[b.dataset.ibuy] = (itemsOf()[b.dataset.ibuy] || 0) + 1; save(); sfx('buy'); base(); } }
  else if (b.dataset.buy) { const x = ITEM[b.dataset.buy]; if (S.money >= x.price) { S.money -= x.price; S.inv[x.id] = (S.inv[x.id] || 0) + 1; save(); sfx('buy'); base(); } }
  else if (b.dataset.sell) { const x = ITEM[b.dataset.sell]; S.inv[x.id]--; if (!S.inv[x.id]) delete S.inv[x.id]; S.money += Math.floor(x.price / 2); save(); sfx('buy'); base(); }
  else if (a === 'sortie') startField(CAMPAIGN[S.mi]);
  else if (a === 'anim') { prefs.anim = !prefs.anim; savePrefs(); hud(); }
  else if (a === 'atbauto' && AB) { prefs.auto = !prefs.auto; savePrefs(); atbBar(); if (prefs.auto && AB.cmdAuto) AB.cmdAuto(); }
  else if (a === 'atbspeed' && AB) { prefs.atbSpeed = { 1: 2, 2: 4, 4: 1 }[prefs.atbSpeed || 1]; savePrefs(); A3.setSpeed(prefs.atbSpeed); atbBar(); }
  else if (a === 'auto' && (mode === 'field' || mode === 'atb')) { prefs.auto = !prefs.auto; savePrefs(); if (mode === 'field') fieldHud(); banner(`🤖 ${T().auto}${colon()}${prefs.auto ? T().on : T().off}`); }
  else if (a === 'auto' && B) toggleAuto();
  else if (a === 'mute') { setMute(!muted()); if (mode === 'field') fieldHud(); else hud(); }
  else if (a === 'zin' || a === 'zout') W3.zoomBy(a === 'zin' ? 1.25 : 0.8);
  else if (a === 'rotl' || a === 'rotr') W3.snap(a === 'rotl' ? -Math.PI / 4 : Math.PI / 4);
  else if (a === 'quit') { if (confirm(T().quit + '?')) { B = null; base(); } }
  else if (a === 'end') { if (B && B.phase === 'p' && !B.busy) { B.sel = null; B.step = 'idle'; menu(null); card(null); await enemyTurn(); } }
  else if (b.dataset.w != null && B?.sel) { B.wsel = weaponsOf(B.sel)[+b.dataset.w]; B.step = 'target'; menu(`<p class="hint">${T().targetHint}</p><div class="acts"><button class="ghost" data-act="untarget">${T().back}</button></div>`); }
  else if (a === 'untarget') { B.step = 'act'; B.target = null; menu(actionMenu(B.sel)); card(B.sel); }
  else if (a === 'wait' && B?.sel) afterAction(B.sel);
  else if (a === 'sp' && B?.sel && canSP(B.sel, B)) { const u = B.sel; await castSP(u); card(u); menu(actionMenu(u, B.step === 'move')); if (B.step === 'move') B.reach = reach(u, B.units, B.map); }
  else if (a === 'codex') openCodex();
  else if (a === 'repair' && B?.sel) { const u = B.sel; if (repair(u)) { sfx('buy'); banner(`🔧 ${pname(u)} ${T().repaired}`); card(u); await wait(500); afterAction(u); } }
  else if (a === 'cancel' && B?.sel) { const u = B.sel; if (B.from) { u.x = B.from.x; u.y = B.from.y; } B.sel = null; B.step = 'idle'; menu(null); card(null); }
  else if (a === 'fire' && B?.sel && B.target) { const u = B.sel; await attack(u, B.wsel, B.target); afterAction(u); }
});
document.addEventListener('change', (e) => { const s = e.target.closest('select[data-slot]'); if (s) equip(s.dataset.slot, s.value || null); });

// ---------------------------------------------------------------- start
new ResizeObserver(resize).observe($('#stage'));
document.documentElement.lang = prefs.lang === 'en' ? 'en' : 'zh-Hant';
resize(); title(); requestAnimationFrame(frame);
(async () => { try { cloud = await import('/save.js'); let got = false; for (const sl of SLOTS) if (await cloud.pull(sl.game, sl.key)) got = true; if (got && mode === 'title') title(); } catch (e) { cloud = null; } })();
window.IF = { get FB() { return FB; }, get AB() { return AB; }, startField, ATB, fieldWalk, passable, interact, camp, get prefs() { return prefs; }, story: (ls) => story(ls), W3, B3, weaponsOf, endBattle, get B() { return B; }, get S() { return S; }, set S(v) { S = v; }, sortie, tapTile, enemyTurn, attack, prefs, CAMPAIGN, prepare, patrol, over: () => over(), base };
