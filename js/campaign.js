// 銀海戰記的戰役：八章、四十場任務，全部由 mapgen.js 依照下面的設定和種子生成。劇情文字在 story/*.js。
// 難度跟著任務的位置走：裝備世代每四場升一級，敵方駕駛員等級每兩場左右升一級。

// chapter: [zh, en]
export const CHAPTERS = [
  { zh: '第一章　統一日', en: 'Chapter 1 — Unity Day' },
  { zh: '第二章　霜旗', en: 'Chapter 2 — The Frost Banner' },
  { zh: '第三章　議會', en: 'Chapter 3 — The Assembly' },
  { zh: '第四章　守護法', en: 'Chapter 4 — The Guardian Act' },
  { zh: '第五章　裂痕', en: 'Chapter 5 — Fracture' },
  { zh: '第六章　北風', en: 'Chapter 6 — North Wind' },
  { zh: '第七章　牧者', en: 'Chapter 7 — The Shepherd' },
  { zh: '第八章　銀海', en: 'Chapter 8 — Silver Sea' },
];
// factions: their pilots and their paint
export const FACTIONS = {
  bandit: { paint: 'desert', pilot: () => 'bandit' },
  frost: { paint: 'arctic', pilot: (R) => (R() < 0.3 ? 'fvet' : 'frost') },
  helion: { paint: 'black', pilot: () => 'hguard' },
  drone: { paint: 'black', pilot: () => 'drone' },
  fed: { paint: 'navy', pilot: () => 'fed' },
  // used by older code paths
  alliance: { paint: null, pilot: (R) => (R() < 0.3 ? 'vet' : 'grunt') },
};
// one mission: id, chapter, title, then the spec (see mapgen.buildMission) and who joins or leaves
const S = (id, zh, en, spec) => ({ id, zh, en, ...spec });
const SPECS = [
  // ---- 第一章　統一日
  S('c1m1', '白鷗', 'The Gulls', { theme: 'plains', weather: 'clear', obj: 'all', mix: 'wz3 apc1', faction: 'bandit' }),
  S('c1m2', '舊城區的車隊', 'The Old Town Convoy', { theme: 'city', weather: 'clear', obj: 'escort', mix: 'wz4 apc1', reinf: [[3, 'wz1']], faction: 'bandit' }),
  S('c1m3', '港口的影子', 'Shadows at the Harbour', { theme: 'harbor', weather: 'night', obj: 'destroy', targets: 3, mix: 'wz4 spg1', faction: 'helion' }),
  S('c1m4', '統一日', 'Unity Day', { theme: 'city', weather: 'clear', obj: 'defend', turns: 6, mix: 'wz4 apc1', reinf: [[2, 'wz2'], [4, 'wz2']], faction: 'drone', leave: ['holt'] }),
  S('c1m5', '雪地裡的指揮機', 'The Commander in the Snow', { theme: 'snow', weather: 'dusk', obj: 'boss', mix: 'wz4 tank1', boss: { pilot: 'shade' }, faction: 'drone', joinBefore: ['dora'] }),
  // ---- 第二章　霜旗
  S('c2m1', '回鄉', 'Homecoming', { theme: 'snow', weather: 'snow', obj: 'reach', mix: 'wz5', faction: 'frost', joinBefore: ['theo'], join: ['alex'] }),
  S('c2m2', '牧羊人', 'The Shepherd of the Hills', { theme: 'mountain', weather: 'night', obj: 'defend', turns: 7, mix: 'wz4', reinf: [[3, 'wz2 apc1']], faction: 'bandit' }),
  S('c2m3', '雷恩', 'Rein', { theme: 'forest', weather: 'snow', obj: 'survive', turns: 6, mix: 'wz4', named: [{ pilot: 'rein', role: 'brawler' }], reinf: [[3, 'wz2']], faction: 'frost' }),
  S('c2m4', '失竊的機體', 'The Stolen Machines', { theme: 'industrial', weather: 'snow', obj: 'destroy', targets: 3, mix: 'wz5 apc1', faction: 'frost' }),
  S('c2m5', '柯德', 'Kord', { theme: 'snow', weather: 'dusk', obj: 'boss', mix: 'wz5 tank1', boss: { pilot: 'kord', role: 'burner' }, faction: 'frost', leave: ['alex'] }),
  // ---- 第三章　議會
  S('c3m1', '議會之路', 'The Road to the Assembly', { theme: 'city', weather: 'clear', obj: 'escort', mix: 'wz5', reinf: [[3, 'wz2']], faction: 'bandit' }),
  S('c3m2', '記者', 'The Reporter', { theme: 'city', weather: 'night', obj: 'reach', mix: 'wz5 apc1', faction: 'helion' }),
  S('c3m3', '廣場', 'The Square', { theme: 'city', weather: 'dusk', obj: 'defend', turns: 7, mix: 'wz3 heli1', reinf: [[3, 'wz2 heli1']], faction: 'drone', join: ['mirei'] }),
  S('c3m4', '赫利昂第四倉庫', 'Helion Warehouse Four', { theme: 'industrial', weather: 'night', obj: 'destroy', targets: 3, mix: 'wz5 tank1', faction: 'helion' }),
  S('c3m5', '表決之夜', 'The Night of the Vote', { theme: 'city', weather: 'night', obj: 'survive', turns: 7, mix: 'wz5', reinf: [[2, 'wz2 heli1'], [4, 'wz3'], [6, 'wz2']], faction: 'drone' }),
  // ---- 第四章　守護法
  S('c4m1', '宵禁', 'Curfew', { theme: 'city', weather: 'night', obj: 'all', mix: 'wz5 apc1', faction: 'frost' }),
  S('c4m2', '灰石', 'Greystone', { theme: 'hills', weather: 'dusk', obj: 'all', mix: 'wz5 tank1', faction: 'frost' }),
  S('c4m3', '兩公里', 'Two Kilometres', { theme: 'city', weather: 'night', obj: 'escort', mix: 'wz5 heli1', reinf: [[3, 'wz2']], faction: 'drone' }),
  S('c4m4', '通緝', 'Wanted', { theme: 'city', weather: 'rain', obj: 'reach', mix: 'wz5 apc1 heli1', faction: 'fed', leave: ['barto'] }),
  S('c4m5', '斷橋', 'The Broken Bridge', { theme: 'river', weather: 'dusk', obj: 'boss', mix: 'wz5 heli1', boss: { pilot: 'zev', role: 'scout' }, faction: 'helion' }),
  // ---- 第五章　裂痕
  S('c5m1', '深淵', 'The Deep', { theme: 'industrial', weather: 'night', obj: 'reach', mix: 'wz6', faction: 'drone' }),
  S('c5m2', '母親', 'Mother', { theme: 'forest', weather: 'night', obj: 'defend', turns: 7, mix: 'wz5', reinf: [[3, 'wz2 heli1'], [5, 'wz2']], faction: 'helion' }),
  S('c5m3', '巴托', 'Barto', { theme: 'plains', weather: 'clear', obj: 'survive', turns: 6, mix: 'wz5 tank1', named: [{ pilot: 'barto', role: 'heavy' }], faction: 'fed', join: ['barto'] }),
  S('c5m4', '教會醫院', 'The Mission Hospital', { theme: 'forest', weather: 'rain', obj: 'escort', mix: 'wz5 heli1', reinf: [[3, 'wz2'], [5, 'wz2']], faction: 'drone' }),
  S('c5m5', '狼牙', 'The Wolf Fang', { theme: 'snow', weather: 'snow', obj: 'boss', mix: 'wz6 heli1', boss: { pilot: 'zev', role: 'scout', lvUp: 7 }, faction: 'helion' }),
  // ---- 第六章　北風
  S('c6m1', '休戰旗', 'Flag of Truce', { theme: 'snow', weather: 'snow', obj: 'all', mix: 'wz5 heli2', faction: 'drone' }),
  S('c6m2', '蘋果樹', 'The Apple Tree', { theme: 'mountain', weather: 'clear', obj: 'reach', mix: 'wz6 tank1', faction: 'frost' }),
  S('c6m3', '沃倫的飛彈', "Voren's Missiles", { theme: 'fortress', weather: 'dusk', obj: 'destroy', targets: 3, mix: 'wz5 tank1 spg1', faction: 'frost', join: ['alex'] }),
  S('c6m4', '冰原', 'The Ice Field', { theme: 'snow', weather: 'night', obj: 'survive', turns: 7, mix: 'wz5', reinf: [[2, 'wz2 tank1'], [4, 'wz3'], [6, 'wz2 apc1']], faction: 'frost', join: ['rein'] }),
  S('c6m5', '凍土', 'Permafrost', { theme: 'fortress', weather: 'snow', obj: 'boss', size: [18, 13], mix: 'wz5 tank2 spg1', boss: { pilot: 'voren', role: 'heavy', lvUp: 3 }, faction: 'frost' }),
  // ---- 第七章　牧者
  S('c7m1', '備用發射站', 'The Backup Transmitter', { theme: 'hills', weather: 'rain', obj: 'defend', turns: 7, mix: 'wz5 heli1', reinf: [[2, 'wz3'], [4, 'wz2 heli1'], [6, 'wz3']], faction: 'drone' }),
  S('c7m2', '海岸的港口', 'The Coast Port', { theme: 'harbor', weather: 'rain', obj: 'reach', mix: 'wz6 tank1', faction: 'helion' }),
  S('c7m3', '空中走廊', 'The Sky Corridor', { theme: 'coast', weather: 'dusk', obj: 'all', mix: 'wz4 aa2 heli2', faction: 'helion' }),
  S('c7m4', '薇拉', 'Vera', { theme: 'harbor', weather: 'dusk', obj: 'escort', mix: 'wz6', reinf: [[3, 'wz3'], [5, 'heli1 wz2']], faction: 'helion' }),
  S('c7m5', '克雷', 'Kray', { theme: 'industrial', weather: 'night', obj: 'boss', size: [18, 13], mix: 'wz5 tank1', boss: { pilot: 'kray', role: 'rail' }, faction: 'helion' }),
  // ---- 第八章　銀海
  S('c8m1', '失控', 'Out of Control', { theme: 'coast', weather: 'rain', obj: 'survive', turns: 7, mix: 'wz6', reinf: [[2, 'wz3 heli1'], [4, 'wz3'], [6, 'wz4']], faction: 'drone' }),
  S('c8m2', '聯合陣線', 'The United Front', { theme: 'coast', weather: 'clear', obj: 'all', size: [20, 15], slots: 8, mix: 'wz6 tank1 heli2', faction: 'drone' }),
  S('c8m3', '中繼塔', 'The Relay Towers', { theme: 'harbor', weather: 'dusk', obj: 'destroy', targets: 3, mix: 'wz6 aa1 heli1', faction: 'drone' }),
  S('c8m4', '深處', 'The Depths', { theme: 'industrial', weather: 'night', obj: 'reach', size: [18, 14], mix: 'wz8', faction: 'drone' }),
  S('c8m5', '銀海', 'Silver Sea', { theme: 'industrial', weather: 'dusk', obj: 'boss', size: [20, 15], slots: 8, mix: 'wz5 tank1 heli1', boss: { pilot: 'shepherd', role: 'rail', tierUp: 1, lvUp: 6 }, faction: 'drone' }),
];

// the machines new squad members bring with them
export const JOINERS = {
  dora: { pilot: 'dora', body: 'B3', armL: 'A3', armR: 'A3', legs: 'L3', wL: 'SH2', wR: 'MG2', sh: 'MS1' },
  theo: { pilot: 'theo', body: 'B-KA2', armL: 'A-KA2', armR: 'A-KA2', legs: 'L-KA2', wR: 'W-sniper2', wL: null, sh: null },
  alex: { pilot: 'alex', body: 'B-GH3', armL: 'A-GH3', armR: 'A-GH3', legs: 'L-KA3', wR: 'W-hmg2', wL: 'W-axe3', sh: null, paint: 'sig' },
  mirei: { pilot: 'mirei', body: 'H-heli3', legs: 'D-rotor3', armR: 'M-turret3', armL: 'M-pylon3', wR: 'W-chaingun2', wL: 'W-rocketpod2', sh: 'W-atgm2' },
  rein: { pilot: 'rein', body: 'B-GH7', armL: 'A-GH7', armR: 'A-GH7', legs: 'L-KA7', wR: 'W-hmg6', wL: 'W-axe6', sh: 'W-hmissile5', acc: 'X-servo6', paint: 'sig' },
  barto: { pilot: 'barto', body: 'B-BI4', armL: 'A-BI4', armR: 'A-BI4', legs: 'L-BI4', wR: 'W-shotgun4', wL: 'W-shieldH4', sh: 'W-missile4' },
};
// how hard a mission is, from its place in the campaign
export function scaleOf(i) {
  const ch = Math.min(7, Math.floor(i / 5));
  return { ch, tier: Math.min(10, 1 + Math.floor(i / 4)), lv: 1 + Math.round(i * 0.37), reward: Math.round((3000 * Math.pow(1.45, ch) * (1 + (i % 5) * 0.08)) / 100) * 100 };
}
// the whole list, in order: the drawn missions first, then the built ones
export const CAMPAIGN = SPECS.map((m, i) => { const sc = scaleOf(i); return { ch: sc.ch, tier: sc.tier, lv: sc.lv, reward: sc.reward, seed: 1000 + i * 37, size: m.size || [14 + Math.min(4, sc.ch), 11 + Math.min(3, Math.floor(sc.ch / 2))], slots: m.slots || (sc.ch >= 2 ? 7 : 6), ...m }; });
// a patrol: an extra fight, built fresh each time, as hard as where the campaign stands
export function patrol(mi, n) {
  const i = Math.max(0, Math.min(CAMPAIGN.length - 1, mi)), sc = scaleOf(i), seed = 50000 + mi * 101 + n * 7919;
  const themes = ['plains', 'forest', 'hills', 'city', 'snow', 'desert', 'river', 'industrial', 'coast', 'mountain'], objs = ['all', 'all', 'destroy', 'survive', 'reach'];
  const th = themes[seed % themes.length], obj = objs[(seed >> 3) % objs.length], wx = ['clear', 'dusk', 'rain', 'night', 'clear'][(seed >> 5) % 5];
  const mix = sc.ch >= 2 ? `wz${4 + (seed % 3)} ${['tank1', 'heli1', 'apc1 heli1', 'tank1 spg1'][seed % 4]}` : `wz${4 + (seed % 2)}`;
  return { id: 'patrol', patrol: true, zh: '巡邏任務', en: 'Patrol', ch: sc.ch, tier: sc.tier, lv: Math.max(1, sc.lv - 1), reward: Math.round(sc.reward * 0.45 / 100) * 100, seed, size: [14, 11], slots: 6,
    theme: th, weather: th === 'snow' ? 'snow' : th === 'desert' && wx === 'rain' ? 'sand' : wx, obj, turns: 6, targets: 3, mix, reinf: obj === 'survive' ? [[2, 'wz2'], [4, 'wz2']] : [], faction: sc.ch >= 5 ? 'drone' : sc.ch >= 3 ? 'helion' : 'bandit' };
}
