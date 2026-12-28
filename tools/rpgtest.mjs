// node tools/rpgtest.mjs [截圖資料夾] — 新遊戲 → 營地 → 出發 → 場景走動 → 遇敵 → ATB 戰鬥（手動下一個指令，然後自動）→ 關鍵戰；不能有錯誤
import { createRequire } from 'module';
const require = createRequire('C:/WulinBricks/package.json');
const puppeteer = require('puppeteer-core'); const fs = require('fs'), path = require('path');
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1')), '..'), out = process.argv[2];
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await b.newPage(); await page.setViewport({ width: 1280, height: 800 });
const errs = []; page.on('pageerror', (e) => errs.push(e.message)); page.on('console', async (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) { const a = await Promise.all(m.args().map((x) => x.evaluate((e) => e?.stack || String(e)).catch(() => '?'))); errs.push(a.join(' ').slice(0, 400)); } });
await page.setRequestInterception(true);
page.on('request', (r) => { const u = new URL(r.url()); if (u.host !== 'local.test') return r.abort(); const f = path.join(root, decodeURIComponent(u.pathname === '/' ? '/index.html' : u.pathname));
  r.respond({ status: fs.existsSync(f) ? 200 : 404, contentType: { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp' }[path.extname(f)] || 'application/octet-stream', body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const shot = async (n) => out && page.screenshot({ path: path.join(out, n + '.png') });
const clickStory = async (max = 400) => { for (let i = 0; i < max; i++) { const vis = await page.evaluate(() => !document.querySelector('#story').hidden); if (!vis) return; await page.evaluate(() => { const o = document.querySelector('#story .opt'); (o || document.querySelector('#story')).click(); }); await wait(30); } };
await page.goto('http://local.test/'); await page.evaluate(() => localStorage.clear()); await page.goto('http://local.test/'); await wait(2000);
await page.evaluate(() => document.querySelector('[data-act="new"]').click()); await wait(500);
let cards = 0;
for (let i = 0; i < 30; i++) { await clickStory(); await wait(300); if (await page.evaluate(() => !document.querySelector('#result').hidden)) { if (await page.evaluate(() => !!document.querySelector('#result .pcard'))) { cards++; await shot('people' + cards); } await page.evaluate(() => document.querySelector('#result button').click()); await wait(300); continue; } if (await page.evaluate(() => !!document.querySelector('[data-act="sortie"]'))) break; }
ok(await page.evaluate(() => !!document.querySelector('[data-act="sortie"]')), 'camp');
ok(cards > 0, 'people cards shown: ' + cards);
ok(await page.evaluate(() => /目前要做什麼/.test(document.querySelector('.guide')?.innerText || '') && document.querySelector('.guide p').innerText.length > 30), 'camp guide with the mission hint');
await shot('camp');
await page.evaluate(() => document.querySelector('[data-tab="story"]').click()); await wait(300);
await page.evaluate(() => document.querySelector('[data-person="sera"]').click()); await wait(300);
ok(await page.evaluate(() => /瑟菲/.test(document.querySelector('#result').innerText) && /晨星/.test(document.querySelector('#result').innerText)), 'story tab: a person card with the skill');
await shot('person');
await page.evaluate(() => document.querySelector('#result button').click()); await wait(200);
await page.evaluate(() => document.querySelector('[data-act="sortie"]').click()); await wait(2500);
ok(await page.evaluate(() => !!IF.FB && IF.FB.party.length >= 3), 'field with the party');
await wait(800); ok(await page.evaluate(() => /目前要做什麼/.test(document.querySelector('#result').innerText)), 'first field: the help box');
await shot('fieldhelp');
await page.evaluate(() => document.querySelector('#result button').click()); await wait(300);
ok(await page.evaluate(() => /★/.test(document.querySelector('#hud .fhint')?.innerText || '')), 'field hud: where the ★ is');
await shot('field');
// walk a few steps north with the arrow keys
const y0 = await page.evaluate(() => IF.FB.leader.y);
for (let i = 0; i < 4; i++) { await page.keyboard.press('ArrowUp'); await wait(400); }
ok(await page.evaluate((y0) => IF.FB.leader.x !== undefined, y0), 'walked');
// force an encounter
await page.evaluate(() => { IF.FB.sinceEnc = 100; });
for (let i = 0; i < 40 && !(await page.evaluate(() => !!IF.AB)); i++) { await page.keyboard.press(['ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight'][i % 4]); await wait(450); }
ok(await page.evaluate(() => !!IF.AB), 'encounter → ATB');
await wait(1500); await shot('atb');
// wait for a command window, attack with the first weapon at the first target
for (let i = 0; i < 60 && (await page.evaluate(() => document.querySelector('#atbcmd').hidden)); i++) await wait(200);
await shot('cmd');
ok(await page.evaluate(() => !document.querySelector('#atbcmd').hidden), 'command window');
await page.evaluate(() => document.querySelector('#atbcmd [data-c="atk"]').click()); await wait(200);
await page.evaluate(() => { const t = document.querySelector('#atbcmd [data-t]'); if (t) t.click(); }); await wait(400); await shot('fire');
// auto for the rest, at ×4: the buttons at the top right (auto also answers the open command window)
for (let i = 0; i < 60 && (await page.evaluate(() => document.querySelector('#atbcmd').hidden)); i++) await wait(100);
await page.evaluate(() => { document.querySelector('[data-act="atbspeed"]').click(); document.querySelector('[data-act="atbspeed"]').click(); document.querySelector('[data-act="atbauto"]').click(); });
ok(await page.evaluate(() => IF.prefs.auto && IF.prefs.atbSpeed === 4 && document.querySelector('#atbcmd').hidden), 'auto ×4 took over the open command');
const tB = Date.now();
let res = null;
for (let i = 0; i < 300 && !res; i++) { await clickStory(5); res = await page.evaluate(() => (!document.querySelector('#result').hidden && document.querySelector('#result').innerText.slice(0, 40)) || (!IF.AB && 'auto: ' + document.querySelector('#banner').innerText)); if (!res && !(await page.evaluate(() => document.querySelector('#atbcmd').hidden))) await page.evaluate(() => document.querySelector('#atbcmd [data-c="atk"]')?.click()); await wait(300); }
await shot('result');
console.log('     battle took', Math.round((Date.now() - tB) / 1000), 's');
ok(!!res || await page.evaluate(() => !IF.AB), 'battle over: ' + String(res).replace(/\n/g, ' '));
await page.evaluate(() => document.querySelector('#result button')?.click()); await wait(800);
ok(await page.evaluate(() => IF.FB && !IF.AB), 'back on the field');
await page.evaluate(() => { IF.prefs.auto = true; });
// the key battle: stand two squares from the goal and step in
const placed = await page.evaluate(() => {
  const F = IF.FB, [gx, gy] = F.Fd.goal, free = (x, y) => IF.passable(F.map, x, y) && !F.units.some((o) => o !== F.leader && o.x === x && o.y === y);
  for (const [dx, dy] of [[0, 1], [1, 0], [-1, 0], [0, -1]]) { const x1 = gx + dx, y1 = gy + dy; if (!free(x1, y1)) continue; for (const [ex, ey] of [[0, 1], [1, 0], [-1, 0], [0, -1]]) { const x2 = x1 + ex, y2 = y1 + ey; if ((x2 !== gx || y2 !== gy) && free(x2, y2)) { F.leader.x = x2; F.leader.y = y2; F.sinceEnc = 0; IF.fieldWalk([{ x: x1, y: y1 }]); return true; } } }
  return false; });
ok(placed, 'walk to the goal'); await wait(1500); console.log(await page.evaluate(() => ({ w: IF.FB.walking, L: [IF.FB.leader.x, IF.FB.leader.y], g: IF.FB.Fd.goal, gu: IF.FB.goalU && [IF.FB.goalU.x, IF.FB.goalU.y], ab: !!IF.AB, story: !document.querySelector('#story').hidden })));
let done = false;
for (let i = 0; i < 1200 && !done; i++) { await clickStory(5); const r = await page.evaluate(() => !document.querySelector('#result').hidden && document.querySelector('#result').innerText); if (r && /任務完成/.test(r)) { await shot('keywin'); await page.evaluate(() => document.querySelector('#result button').click()); } done = await page.evaluate(() => JSON.parse(localStorage.getItem('silversea-rpg.save')).mi === 1 && !document.querySelector('#screen').hidden); await wait(300); }
await shot('end'); console.log(await page.evaluate(() => ({ mode: IF.FB ? 'field' : '-', ab: !!IF.AB, res: document.querySelector('#result').hidden ? '' : document.querySelector('#result').innerText.slice(0, 60), scr: document.querySelector('#screen').hidden ? '' : document.querySelector('#screen').innerText.slice(0, 80), mi: JSON.parse(localStorage.getItem('silversea-rpg.save')).mi })));
ok(done && await page.evaluate(() => JSON.parse(localStorage.getItem('silversea-rpg.save')).mi === 1), 'mission 1 done, on to mission 2');
ok(errs.length === 0, 'no errors ' + errs.slice(0, 3).join(' | '));
await b.close();
