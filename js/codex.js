// 銀海戰記 資料庫：故事至今、世界觀、劇情、人物、機體、零件、傳說。左邊清單、右邊說明，能看 3D 的就附一台會轉的模型。
// 劇情相關的條目照存檔進度解鎖（還沒到的章節顯示「？？？」），可以按「顯示全部」看劇透。
import * as THREE from './lib/three.module.min.js';
import { ITEM, PILOTS, SKILLS, START } from './data.js?v=43';
import { CAMPAIGN, CHAPTERS, JOINERS } from './campaign.js?v=43';
import { buildMech, poseMech, GFX, hiRenderer } from './mech3d.js?v=43';
import { SIG } from './sig3d.js?v=43';
import { MAKERS, FAMILIES, VCLASS } from './items.js?v=43';
import { enemyKit } from './mapgen.js?v=43';
import * as LORE0 from './lore.js?v=43';
import * as PARTS from './lore_parts.js?v=43';
import { RULES } from './lore_rules.js?v=43';
import { STORY } from './story/index.js?v=43';
import { SP, SUPPORT_BOND, COVER_BOND, ITEMS } from './rpg/atb.js?v=43';
import { FACE, NAMES } from './talk.js?v=43';
import { STATS, PROF, PROF_KEYS, RANKS, statShow, profRank, talentOf } from './pilotstats.js?v=43';
const LORE = { ...LORE0, ...PARTS };

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
// 進度：存檔目前所在的章節（0 起算）
const save = (() => { try { const i = Math.max(0, Math.min(2, +localStorage.getItem('silversea-rpg.slot') || 0)); return JSON.parse(localStorage.getItem(['silversea-rpg.save', 'silversea-rpg.save2', 'silversea-rpg.save3'][i])); } catch (e) { return null; } })(); // 目前選的存檔欄位
const reached = save ? CAMPAIGN[Math.min(save.mi, CAMPAIGN.length - 1)].ch : 0;
let spoil = localStorage.getItem('silversea-rpg.codexSpoil') === '1';
const open = (e) => spoil || (e.ch ?? 0) <= reached;
const chName = (ch) => CHAPTERS[ch] ? CHAPTERS[ch].zh : '';
// 文字：段落用空行分開；以「> 」開頭是引言；以「- 」開頭是條列；以「## 」開頭是小標題
function rich(txt) {
  // 分段解鎖：[{ ch, text }]，還沒到的章節只顯示一行提示
  if (Array.isArray(txt) && txt.some((x) => x && typeof x === 'object')) {
    let lockedAt = null; const parts = [];
    for (const x of txt) { const o = typeof x === 'object' ? x : { ch: 0, text: x }; if (open(o)) parts.push(o.text); else if (lockedAt == null) lockedAt = o.ch; }
    return rich(parts) + (lockedAt != null ? `<p class="lockbox" style="padding:14px 0;text-align:left">🔒 之後的記錄在「${esc(chName(lockedAt))}」解鎖。</p>` : '');
  }
  if (Array.isArray(txt)) txt = txt.join('\n\n');
  const E = (x) => esc(x).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
  return String(txt || '').replace(/^(## .*)$/gm, '\n$1\n').split(/\n\s*\n/).map((blk) => {
    const b = blk.trim(); if (!b) return '';
    if (b.startsWith('## ')) return `<h3>${esc(b.slice(3))}</h3>`;
    if (b.startsWith('> ')) return `<blockquote>${b.split('\n').map((l) => E(l.replace(/^> ?/, ''))).join('<br>')}</blockquote>`;
    if (b.startsWith('- ')) return `<ul>${b.split('\n').map((l) => `<li>${E(l.replace(/^- /, ''))}</li>`).join('')}</ul>`;
    return `<p>${E(b).replace(/\n/g, '<br>')}</p>`;
  }).join('');
}

// ---------------------------------------------------------------- 3D 模型
const BASE = { side: 'p', pilot: 'grunt', body: 'B-PW5', armL: 'A-PW5', armR: 'A-PW5', legs: 'L-PW5', wL: null, wR: 'W-mg5', sh: null };
const HP = { body: 1, armL: 1, armR: 1, legs: 1 };
GFX.hi = true;
const gl = new THREE.WebGLRenderer({ antialias: true, alpha: true });
gl.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFSoftShadowMap; gl.outputColorSpace = THREE.SRGBColorSpace;
gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 1.15;
const scn = new THREE.Scene(); scn.environment = hiRenderer(gl);
scn.add(new THREE.HemisphereLight('#c8ccd4', '#3a342a', 1.3));
const sun = new THREE.DirectionalLight('#ffe8c8', 2.5); sun.position.set(-1.8, 3.6, 2.6); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.012;
Object.assign(sun.shadow.camera, { left: -2, right: 2, top: 2.5, bottom: -1.5, near: 0.5, far: 12 }); sun.shadow.camera.updateProjectionMatrix(); scn.add(sun);
const deck = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.15, 0.08, 72), new THREE.MeshStandardMaterial({ color: '#3a3832', roughness: 0.8, metalness: 0.3 })); deck.position.y = -0.04; deck.receiveShadow = true; scn.add(deck);
const ring = new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.02, 6, 96), new THREE.MeshBasicMaterial({ color: '#8a7038' })); ring.rotation.x = Math.PI / 2; scn.add(ring);
const cmr = new THREE.PerspectiveCamera(30, 1, 0.5, 20);
let view = null; // { u, m, holder, fit, spin, drag, cv }
function showModel(cv, spec) {
  if (view) { scn.remove(view.holder); view = null; }
  if (!spec) return;
  const u = { ...BASE, ...spec, hp: { ...HP } };
  const m = buildMech(u); m.bar.visible = m.star.visible = m.mark.visible = false;
  const holder = new THREE.Group(); holder.add(m.group); poseMech(m, u, { t: 0 });
  const box = new THREE.Box3().setFromObject(m.group), size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
  const r = Math.max(size.y * 0.62, Math.hypot(size.x, size.z) * 0.5, 0.6);
  view = { u, m, holder, fit: { y: Math.max(0.45, mid.y), d: (r / Math.tan((15 * Math.PI) / 180)) * 1.05 }, spin: -0.5, drag: null, cv };
  scn.add(holder);
  cv.addEventListener('pointerdown', (e) => { view.drag = { x: e.clientX }; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', (e) => { if (!view || !view.drag) return; view.spin += (e.clientX - view.drag.x) * 0.012; view.drag.x = e.clientX; });
  cv.addEventListener('pointerup', () => { if (view) view.drag = null; });
}
function loop() {
  requestAnimationFrame(loop);
  if (!view || !view.cv.isConnected) return;
  const t = performance.now() / 1000, cv = view.cv, w = cv.clientWidth, h = cv.clientHeight; if (!w) return;
  const pr = gl.getPixelRatio(); if (cv.width !== Math.round(w * pr)) { cv.width = Math.round(w * pr); cv.height = Math.round(h * pr); }
  if (gl.domElement.width !== cv.width || gl.domElement.height !== cv.height) gl.setSize(w, h, false);
  if (!view.drag) view.spin += 0.006;
  const { fit } = view; cmr.aspect = w / h; cmr.position.set(0, fit.y + fit.d * 0.32, fit.d); cmr.lookAt(0, fit.y, 0); cmr.updateProjectionMatrix();
  view.holder.rotation.y = view.spin; poseMech(view.m, view.u, { t });
  gl.render(scn, cmr);
  const g = cv.getContext('2d'); g.clearRect(0, 0, cv.width, cv.height); g.drawImage(gl.domElement, 0, 0, cv.width, cv.height);
}

// ---------------------------------------------------------------- 條目
const nm = (id) => (id && ITEM[id] ? ITEM[id].zh : '—');
const famItem = (f, t) => { for (let k = t; k >= 1; k--) { const id = Object.keys(ITEM).find((i) => ITEM[i].kind === 'weapon' && ITEM[i].fam === f && ITEM[i].tier === k); if (id) return id; } return Object.keys(ITEM).find((i) => ITEM[i].fam === f); };
const kitOf = (p) => LORE.KITS[p] || (JOINERS[p] && { ...JOINERS[p] }) || (START.roster.find((r) => r.pilot === p)) || null;
const skillList = (p) => (PILOTS[p]?.skills || []).map((s) => SKILLS[s].zh).join('、') || '—';

const MOODS = [['', '平常'], ['smile', '笑'], ['angry', '怒'], ['sad', '悲'], ['surprise', '驚']];
const hearts = (n) => '♥'.repeat(Math.min(10, Math.max(0, n))) + '♡'.repeat(Math.max(0, 10 - Math.max(0, n)));
// 故事至今：打完的任務各一段摘要，加上「現在」：目前的任務、隊伍與羈絆
function nowTab() {
  const mi = save ? Math.min(save.mi, CAMPAIGN.length) : 0, groups = [];
  const M = CAMPAIGN[Math.min(mi, CAMPAIGN.length - 1)], last = mi > 0 ? CAMPAIGN[mi - 1] : null;
  const squad = (save?.roster || []).map((r) => r.pilot).filter((p) => NAMES[p]);
  const bonds = squad.filter((p) => p !== 'kai').map((p) => `<div class="bondrow"><img src="art/cut/${p}.webp" alt=""><b>${esc(NAMES[p])}</b><span class="hearts">${hearts(save?.b?.[p] || 0)}</span><small>${(save?.b?.[p] || 0) >= COVER_BOND ? '支援攻擊・掩護' : (save?.b?.[p] || 0) >= SUPPORT_BOND ? '支援攻擊' : `羈絆 ${SUPPORT_BOND} 開始支援攻擊`}</small></div>`).join('');
  const lean = save ? (save.just || 0) > (save.order || 0) ? '你的選擇比較偏向「正義」：相信自己看到的，而不是命令。' : (save.order || 0) > (save.just || 0) ? '你的選擇比較偏向「秩序」：守住規則，相信制度。' : '你在正義與秩序之間，還沒有偏向任何一邊。' : '';
  const nowBody = mi >= CAMPAIGN.length ? '戰役已經結束。銀海的霧散了。' : `## 目前\n**${chName(M.ch)}・${M.zh}**\n\n${last ? `上一場：${STORY.m[last.id]?.recap || last.zh}` : '故事才剛開始。2103 年春，維爾格勒。'}${lean ? `\n\n${lean}` : ''}`;
  groups.push({ name: '現在', items: [{ id: 'now', t: '現在的處境', s: mi >= CAMPAIGN.length ? '終章之後' : chName(M.ch), ch: 0, body: nowBody, stats: bonds ? `<h3>隊員與羈絆</h3>${bonds}` : '' }] });
  for (let c = 0; c < CHAPTERS.length; c++) {
    const done = CAMPAIGN.map((m, i) => ({ m, i })).filter(({ m, i }) => m.ch === c && i < mi);
    if (!done.length) continue;
    groups.push({ name: chName(c), items: done.map(({ m, i }) => ({ id: 'rec-' + m.id, t: `${i % 5 + 1}．${m.zh}`, s: chName(c), ch: 0, body: STORY.m[m.id]?.recap || '（這一場沒有留下記錄。）' })) });
  }
  return { id: 'now', name: '故事至今', groups };
}
function tacticsGroup() {
  const rows = Object.entries(SP).map(([p, x]) => `<tr><td>${esc(NAMES[p] || p)}</td><td>${esc(x.zh)}</td><td>${x.need}</td><td>${esc(x.desc)}</td></tr>`).join('');
  const items = Object.values(ITEMS).map((x) => `<tr><td>${esc(x.zh)}</td><td>${x.price}</td><td>${esc(x.desc)}</td></tr>`).join('');
  return { group: 'ATB 戰鬥', items: [
    { id: 'r-atb', t: '時間槽（ATB）', s: '滿了就輪到你', ch: 0, body: `每台機體都有一條時間槽，隨時間累積；速度由腿部、推進器、迴避與操縱決定，超重會變慢。時間槽滿了就輪到那台機體行動。你選指令的時候時間會停住（等待模式）。

- **攻擊**：用主武器打一個敵人。
- **武器**：選任一把武器。火焰槍、榴彈、迫擊砲、集束飛彈、火箭莢艙、榴彈砲會打到**全體敵人**，但每個目標發數減半。肩部武器要用彈藥。
- **✦ 專屬技**：士氣夠高時，一場一次。
- **道具**：修理、重啟、補彈。
- **防禦**：受到的傷害減半直到下次行動，士氣 +5，下一次時間槽從四分之一開始。
- **撤退**：遭遇戰可以逃；關鍵戰不行。

耐久低於四分之一時機體會半跪，要小心。燃燒每回合扣 5%；震暈時時間槽變很慢。` },
    { id: 'r-field', t: '探索與遇敵', s: '走著走著就會遇敵', ch: 0, body: `出發後在任務地圖上行走：點地面、或用方向鍵 / WASD。離上一場戰鬥越久，越容易遇到敵人。地圖上的補給箱有修理包、彈藥或資金。走到★就是關鍵戰：開打之前會緊急整備，損傷修復一半、倒下的以 30% 重啟、彈藥補滿。

一趟裡的損傷會一直留著，直到回營地。全員大破就得重新出發。經驗值由活著的隊員平分，比隊伍等級高的敵人給得多。` },
    { id: 'r-will', t: '士氣', s: '60～150，平常是 100', ch: 0, body: `士氣越高，打得越準、越痛，也越難被打中。

- 打中敵人 +2（一次攻擊最多 +8），擊毀 +10；被打中但還活著 +1。
- 同伴被擊毀，同一邊的人 -4；頭目被擊毀，敵人全體 -10、我方 +15。
- **羈絆 ${COVER_BOND} 以上的同伴倒下，不會沮喪，會憤怒：士氣 +10。**

頭目一開始就有 115，士氣到 130 會連續攻擊。` },
    { id: 'r-sp', t: '專屬技', s: '士氣夠高時，一場一次', ch: 0, body: '每位隊員都有一個只屬於自己的技能。士氣到門檻之後，在指令選單選「✦」。自動戰鬥也會用。', stats: `<table class="stats"><tr><th>隊員</th><th>技能</th><th>士氣</th><th>效果</th></tr>${rows}</table>` },
    { id: 'r-support', t: '連攜攻擊', s: `羈絆 ${SUPPORT_BOND} 以上`, ch: 0, body: `你攻擊的時候，跟你羈絆 ${SUPPORT_BOND} 以上的同伴有機會一起開火（羈絆越深機會越大），發數減半，不花他的時間槽。

羈絆是每個人跟凱的關係：跟凱一起，看那個人對凱的羈絆；兩個都不是凱的人，看兩人羈絆的平均。在營地跟大家說話、在劇情裡做出他們認同的選擇，羈絆就會變深。` },
    { id: 'r-cover', t: '掩護', s: `羈絆 ${COVER_BOND} 以上`, ch: 0, body: `敵人攻擊一台耐久已經不到一半的同伴時，羈絆 ${COVER_BOND} 以上、自己還有六成以上耐久的同伴，會擋到他前面替他挨打。

> 活著，比打贏重要。——霍特` },
    { id: 'r-items', t: '道具', s: '營地商店的「道具」分類', ch: 0, body: '戰鬥中和探索時都能用。', stats: `<table class="stats"><tr><th>道具</th><th>價格</th><th>效果</th></tr>${items}</table>` },
  ] };
}
function tabs() {
  const T = [nowTab()];
  T.push({ id: 'world', name: '世界觀', groups: LORE.WORLD.map((g) => ({ name: g.group, items: g.items })) });
  T.push({ id: 'story', name: '劇情', groups: [{ name: '戰役記錄', items: LORE.STORY.map((c, i) => ({ id: 'ch' + i, t: chName(i), s: c.s, ch: i, body: c.body })) }] });
  T.push({ id: 'people', name: '人物', groups: LORE.PEOPLE.map((g) => ({ name: g.group, items: g.items.map((p) => ({ ...p, model: null, face: p.face || p.id,
    facts: [...(p.facts || []), ...(p.pilot && SP[p.pilot] ? [['專屬技能', `${SP[p.pilot].zh}（士氣 ${SP[p.pilot].need}）：${SP[p.pilot].desc}`]] : []), ...(p.pilot && p.pilot !== 'kai' && save?.b?.[p.pilot] != null ? [['羈絆', hearts(save.b[p.pilot])]] : []), ...(p.pilot && PILOTS[p.pilot] ? [['技能', skillList(p.pilot)], ['初登場等級', 'Lv' + PILOTS[p.pilot].lv], ['個人能力', statLine(p.pilot)], ['武器熟練', profLine(p.pilot)]] : [])] })) })) });
  // 機體：專屬機、載具、廠商標準機
  const sigs = LORE.SIG_ORDER.map((p) => { const S = SIG[p], X = LORE.MACHINES[p] || {}; return { id: 'sig-' + p, t: S.zh, s: S.en + '　' + S.who.zh, ch: X.ch ?? 0, body: [S.desc.zh, X.body || ''], model: { ...LORE.KITS[p], pilot: p, side: X.side || 'e', boss: X.side !== 'p' }, facts: X.facts || [] }; });
  const VZH = { tank: '戰車', apc: '裝甲運兵車', heli: '攻擊直升機', spg: '自走砲', aa: '防空車' };
  const veh = Object.keys(VZH).filter((c) => VCLASS[c] || true).map((c) => { const kit = enemyKit(c, 5, (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })()); const X = LORE.VEHICLES[c] || {}; return { id: 'veh-' + c, t: VZH[c], s: nm(kit.body), ch: X.ch ?? 0, body: X.body, model: { side: 'e', pilot: 'grunt', ...kit }, facts: X.facts || [] }; });
  const std = ['PW', 'BI', 'KA', 'GH', 'ZK', 'OD'].map((mk) => ({ id: 'std-' + mk, t: MAKERS[mk].zh + ' 標準機', s: MAKERS[mk].en, ch: LORE.MAKER_TEXT[mk]?.ch ?? 0, body: LORE.MAKER_TEXT[mk]?.machine || '',
    model: { body: `B-${mk}5`, armL: `A-${mk}5`, armR: `A-${mk}5`, legs: `L-${['PW', 'BI', 'KA', 'GH'].includes(mk) ? mk : 'PW'}5`, wR: famItem(LORE.MAKER_TEXT[mk]?.gun || 'mg', 5) } }));
  T.push({ id: 'mech', name: '機體', groups: [{ name: '專屬機', items: sigs }, { name: '各廠標準機', items: std }, { name: '載具', items: veh }] });
  // 零件：廠商、機身／手臂／腿、武器家族
  const makers = Object.keys(MAKERS).map((mk) => ({ id: 'mk-' + mk, t: MAKERS[mk].zh, s: MAKERS[mk].en + '　廠商', ch: LORE.MAKER_TEXT[mk]?.ch ?? 0, body: LORE.MAKER_TEXT[mk]?.body || '', facts: LORE.MAKER_TEXT[mk]?.facts || [],
    model: ITEM[`B-${mk}5`] ? { body: `B-${mk}5`, armL: `A-${mk}5`, armR: `A-${mk}5`, legs: `L-${['PW', 'BI', 'KA', 'GH'].includes(mk) ? mk : 'PW'}5` } : null, stats: frameStats(mk) }));
  const famGroups = [['short', '射擊武器'], ['melee', '格鬥武器'], ['shield', '盾牌'], ['long', '肩部武器']];
  const fams = famGroups.map(([cat, name]) => ({ name, items: Object.entries(FAMILIES).filter(([, f]) => f.cat === cat && !f.veh).map(([k, f]) => ({ id: 'fam-' + k, t: f.zh, s: f.en, ch: 0, body: LORE.FAMILY_TEXT[k] || '', model: weaponModel(k, f), stats: weaponStats(k) })) }));
  T.push({ id: 'parts', name: '零件', groups: [{ name: '廠商與骨架', items: makers }, ...fams] });
  const ROSTER = ['kai', 'sera', 'barto', 'holt', 'dora', 'theo', 'alex', 'mirei', 'rein'];
  const table = { id: 'r-table', t: '駕駛員能力一覽', s: '各隊員初登場時的能力', ch: 0, body: '下表是每位隊員初登場等級時的能力值與起始熟練度。之後每升一級，前四項能力各 +2；熟練度靠實戰累積。', stats: () => pilotTable(ROSTER) };
  T.push({ id: 'rules', name: '戰鬥機制', groups: [tacticsGroup(), ...RULES.slice(1)].map((g, i) => ({ name: g.group, items: i === 1 ? [...g.items, table] : g.items })) });
  T.push({ id: 'legend', name: '傳說', groups: LORE.LEGENDS.map((g) => ({ name: g.group, items: g.items })) });
  return T;
}
function weaponModel(k, f) {
  const id = famItem(k, 5); if (!id) return null;
  if (f.cat === 'long') return { sh: id, wR: famItem('rifle', 5) };
  if (f.cat === 'melee' || f.cat === 'shield') return { wL: id };
  return { wR: id };
}
const TIERS = [1, 3, 5, 7, 10];
const pu = (id) => ({ pilot: id, lv: PILOTS[id].lv });
function statLine(id) { return STATS.map((x) => `${x.zh} ${statShow(pu(id), x.k)}`).join('・'); }
function profLine(id) { return PROF_KEYS.map((g) => `${PROF[g].zh} ${RANKS[profRank(pu(id), g)]}`).join('・'); }
function pilotTable(ids) {
  const open1 = (id) => { const e = LORE.PEOPLE.flatMap((g) => g.items).find((x) => x.pilot === id); return !e || open(e); };
  return `<h3>能力值（初登場）</h3><table class="stats"><tr><th>駕駛員</th><th>Lv</th>${STATS.map((x) => `<th>${x.zh}</th>`).join('')}</tr>${ids.map((id) => open1(id) ? `<tr><td>${esc(PILOTS[id].zh)}</td><td>${PILOTS[id].lv}</td>${STATS.map((x) => `<td>${statShow(pu(id), x.k)}</td>`).join('')}</tr>` : `<tr><td>？？？</td><td colspan="6">尚未登場</td></tr>`).join('')}</table>
  <h3>起始熟練度</h3><table class="stats"><tr><th>駕駛員</th>${PROF_KEYS.map((g) => `<th>${PROF[g].zh}</th>`).join('')}</tr>${ids.filter(open1).map((id) => `<tr><td>${esc(PILOTS[id].zh)}</td>${PROF_KEYS.map((g) => `<td>${RANKS[profRank(pu(id), g)]}</td>`).join('')}</tr>`).join('')}</table>`;
}
function weaponStats(k) {
  const rows = TIERS.map((t) => { const id = Object.keys(ITEM).find((i) => ITEM[i].fam === k && ITEM[i].tier === t && ITEM[i].kind === 'weapon'); return id && ITEM[id]; }).filter(Boolean);
  if (!rows.length) return '';
  const sh = rows[0].cat === 'shield';
  return `<h3>各世代數值（範例）</h3><table class="stats"><tr><th>型號</th><th>世代</th>${sh ? '<th>格擋</th>' : '<th>威力</th><th>發數</th><th>射程</th><th>命中</th>'}<th>重量</th><th>價格</th></tr>${rows.map((w) => `<tr><td>${esc(w.zh)}</td><td>${w.tier}</td>${sh ? `<td>${Math.round((w.guard || 0) * 100)}%</td>` : `<td>${w.dmg}</td><td>${w.shots}${w.ammo ? `（彈 ${w.ammo}）` : ''}</td><td>${w.rmin}–${w.rmax}</td><td>${w.acc}</td>`}<td>${w.w}</td><td>${(w.price || 0).toLocaleString()}</td></tr>`).join('')}</table>`;
}
function frameStats(mk) {
  const row = (kind, pre) => TIERS.map((t) => ITEM[`${pre}-${mk}${t}`]).filter(Boolean);
  const b = row('body', 'B'), a = row('arm', 'A'), l = row('legs', 'L');
  if (!b.length) return '';
  let h = `<h3>機身（各世代）</h3><table class="stats"><tr><th>型號</th><th>世代</th><th>耐久</th><th>出力</th><th>價格</th></tr>${b.map((x) => `<tr><td>${esc(x.zh)}</td><td>${x.tier}</td><td>${x.hp}</td><td>${x.power}</td><td>${x.price.toLocaleString()}</td></tr>`).join('')}</table>`;
  h += `<h3>手臂</h3><table class="stats"><tr><th>型號</th><th>世代</th><th>耐久</th><th>命中加成</th><th>拳擊</th><th>重量</th></tr>${a.map((x) => `<tr><td>${esc(x.zh)}</td><td>${x.tier}</td><td>${x.hp}</td><td>+${x.acc}</td><td>${x.punch}</td><td>${x.w}</td></tr>`).join('')}</table>`;
  if (l.length) h += `<h3>腿部</h3><table class="stats"><tr><th>型號</th><th>世代</th><th>耐久</th><th>移動</th><th>迴避</th><th>重量</th></tr>${l.map((x) => `<tr><td>${esc(x.zh)}</td><td>${x.tier}</td><td>${x.hp}</td><td>${x.move}</td><td>${x.eva}</td><td>${x.w}</td></tr>`).join('')}</table>`;
  return h;
}

// ---------------------------------------------------------------- 畫面
const TABS = tabs();
let tab = TABS[0], cur = null;
function renderTabs() {
  $('#tabs').innerHTML = TABS.map((t) => `<button data-tab="${t.id}" class="${t === tab ? 'on' : ''}">${t.name}</button>`).join('');
}
function renderList() {
  $('#list').innerHTML = tab.groups.map((g, gi) => `<div class="grp">${esc(g.name)}</div>` + g.items.map((e, i) => {
    const ok = open(e);
    return `<div class="it ${ok ? '' : 'lock'} ${cur === e ? 'on' : ''}" data-g="${gi}" data-i="${i}"><b>${ok ? esc(e.t) : '？？？'}</b><span>${ok ? esc(e.s || '') : `${esc(chName(e.ch))}解鎖`}</span></div>`;
  }).join('')).join('');
}
function renderDetail() {
  const e = cur, d = $('#detail');
  if (!e) { d.innerHTML = ''; return; }
  if (!open(e)) { d.innerHTML = `<div class="lockbox">🔒 進行到「${esc(chName(e.ch))}」才會解鎖。<br><small>想先看的話，可以按右上角的「顯示全部（含劇透）」。</small></div>`; showModel(null); return; }
  const facts = (e.facts || []).length ? `<table class="facts">${e.facts.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join('')}</table>` : '';
  d.innerHTML = `<div class="dhead"><div class="dtext"><h2>${esc(e.t)}</h2><div class="sub">${esc(e.s || '')}</div>${facts}${rich(e.body)}${typeof e.stats === 'function' ? e.stats() : e.stats || ''}</div>${e.model ? '<div class="model"><canvas></canvas><small>拖曳旋轉</small></div>' : e.face ? `<div class="model pface"><img class="big" src="art/cut/${e.face}.webp" alt=""><div class="moods">${MOODS.map(([m, n]) => `<button data-mood="${m}" title="${n}"><img src="art/cut/${e.face}${m ? '_' + m : ''}.webp" alt="${n}" onerror="this.parentNode.remove()"></button>`).join('')}</div></div>` : ''}</div>`;
  d.querySelectorAll('[data-mood]').forEach((b) => { b.onclick = () => { d.querySelector('img.big').src = b.querySelector('img').src; }; });
  showModel(e.model ? d.querySelector('canvas') : null, e.model);
  d.scrollTop = 0;
}
function pick(e) { cur = e; renderList(); renderDetail(); }
function setTab(t) { tab = t; renderTabs(); const first = t.groups.flatMap((g) => g.items)[0]; pick(first); }
$('#tabs').addEventListener('click', (ev) => { const b = ev.target.closest('[data-tab]'); if (b) setTab(TABS.find((t) => t.id === b.dataset.tab)); });
$('#list').addEventListener('click', (ev) => { const it = ev.target.closest('.it'); if (it) pick(tab.groups[+it.dataset.g].items[+it.dataset.i]); });
$('#spoil').classList.toggle('on', spoil);
$('#spoil').addEventListener('click', () => { spoil = !spoil; localStorage.setItem('silversea-rpg.codexSpoil', spoil ? '1' : '0'); $('#spoil').classList.toggle('on', spoil); renderList(); renderDetail(); });
// 在遊戲裡用框架打開時：「回遊戲」關掉框架，不重新載入遊戲
if (window.parent !== window) {
  $('#back').addEventListener('click', (ev) => { ev.preventDefault(); window.parent.postMessage({ ifCodex: 'close' }, '*'); });
  $('#art').target = '_self';
}
setTab(TABS[0]); loop();
window.__codex = { TABS, reached };
