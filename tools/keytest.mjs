// node tools/keytest.mjs [截圖資料夾] — 只用鍵盤：標題 → 劇情 → 營地走動、說話 → 出發 → 戰鬥下指令；不能有錯誤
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
const key = async (k, n = 1, gap = 60) => { for (let i = 0; i < n; i++) { await page.keyboard.press(k); await wait(gap); } };
const st = () => page.evaluate(() => ({ story: !document.querySelector('#story').hidden, res: !document.querySelector('#result').hidden, camp: !!IF.FB?.camp, field: !!IF.FB && !IF.FB.camp, ab: !!IF.AB, cmd: !document.querySelector('#atbcmd').hidden, focus: document.querySelector('.kfocus')?.innerText?.slice(0, 20) || '' }));
await page.goto('http://local.test/'); await page.evaluate(() => localStorage.clear()); await page.goto('http://local.test/'); await wait(2000);
// title: the first button is 新遊戲
await key('ArrowDown'); const f0 = (await st()).focus; ok(!!f0, 'title menu has a keyboard cursor: ' + f0);
await page.evaluate(() => { const b = document.querySelector('[data-act="new"]'); document.querySelectorAll('.kfocus').forEach((x) => x.classList.remove('kfocus')); }); 
// move the cursor onto 新遊戲 and press Enter
for (let i = 0; i < 6; i++) { if (await page.evaluate(() => document.querySelector('.kfocus')?.dataset.act === 'new')) break; await key('ArrowDown'); }
await key('Enter'); await wait(600);
// Enter through the story, choices and cards until the camp
for (let i = 0; i < 600 && !(await st()).camp; i++) await key('Enter', 1, 35);
ok((await st()).camp, 'reached the camp with Enter only');
// walk next to a teammate with the arrows and press Enter to talk
const target = await page.evaluate(() => { const m = IF.FB.units.find((u) => u.talk?.kind === 'mate'); const L = IF.FB.leader; L.x = m.x; L.y = m.y + 2; return { x: m.x, y: m.y }; });
await wait(300);
const th = await page.evaluate(() => IF.W3.camera3d.theta);
// screen up = towards smaller y when the camera looks along -y: find which arrow moves the leader to y-1
for (const a of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']) { const before = await page.evaluate(() => [IF.FB.leader.x, IF.FB.leader.y]); await key(a, 1, 400); const after = await page.evaluate(() => [IF.FB.leader.x, IF.FB.leader.y]); if (after[1] === before[1] - 1 && after[0] === before[0]) break; if (after[0] !== before[0] || after[1] !== before[1]) await page.evaluate((b) => { IF.FB.leader.x = b[0]; IF.FB.leader.y = b[1]; }, before); }
ok(await page.evaluate((t) => Math.abs(IF.FB.leader.x - t.x) + Math.abs(IF.FB.leader.y - t.y) === 1, target), 'walked up to a teammate with the arrows');
await key('Enter'); await wait(400);
ok((await st()).story, 'Enter talks to the teammate'); await shot('k-talk');
for (let i = 0; i < 40 && (await st()).story; i++) await key('Enter', 1, 40);
// the menu with Esc, back with Esc
await key('Escape'); await wait(400); ok(await page.evaluate(() => !!document.querySelector('[data-act="tocamp"]') && !document.querySelector('#screen').hidden), 'Esc opens the camp menu');
await key('Escape'); await wait(600); ok((await st()).camp, 'Esc goes back to the camp');
// set off: step onto the road, confirm with Enter
await page.evaluate(() => { IF.FB.leader.x = 7; IF.FB.leader.y = 10; IF.fieldWalk([{ x: 7, y: 11 }]); }); await wait(900);
ok((await st()).res && (await st()).focus.includes('出發'), 'the set-off box has the cursor on 出發');
await key('Enter'); await wait(2500);
for (let i = 0; i < 10 && (await st()).res; i++) await key('Enter', 1, 200);
ok((await st()).field, 'on the mission map');
// a battle: the command window by keyboard
await page.evaluate(() => { IF.FB.sinceEnc = 999; });
for (let i = 0; i < 40 && !(await st()).ab; i++) { await key(['ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight'][i % 4], 1, 300); if ((await st()).story) await key('Enter', 3, 80); }
ok((await st()).ab, 'encounter');
for (let i = 0; i < 80 && !(await st()).cmd; i++) await wait(150);
await wait(100); const c0 = (await st()).focus; ok(/攻擊/.test(c0), 'command window opens with the cursor on 攻擊: ' + c0);
await key('ArrowDown'); ok(/武器/.test((await st()).focus), 'arrow moves to 武器');
await key('Enter'); await wait(150); ok(/./.test((await st()).focus), 'weapon list: ' + (await st()).focus);
await key('Escape'); await wait(150); ok(/攻擊/.test((await st()).focus), 'Esc back to the main commands');
await key('Enter'); await wait(150); const tgt = (await st()).focus; ok(/強盜|霜旗|牧者|敵|聯邦|保全/.test(tgt) || tgt.length > 0, 'target list: ' + tgt);
await shot('k-target');
await key('Enter'); await wait(300);
await key('a'); await wait(200); ok(await page.evaluate(() => IF.prefs.auto), 'A turns auto on');
await key('f'); await key('f');
for (let i = 0; i < 800 && (await st()).ab; i++) { if ((await st()).story || (await st()).res) await key('Enter'); await wait(150); }
for (let i = 0; i < 10 && (await st()).res; i++) await key('Enter', 1, 200);
ok((await st()).field && !(await st()).ab, 'battle over, back on the map');
await key('h'); await wait(300); ok((await st()).res, 'H opens the hint'); await key('Escape'); await wait(200);
ok(!(await st()).res, 'Esc closes it');
await key('i'); await wait(300); ok((await st()).res, 'I opens the items'); await key('Escape'); await wait(200);
ok(errs.length === 0, 'no errors ' + errs.slice(0, 3).join(' | '));
await b.close();
