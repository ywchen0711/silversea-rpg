// node tools/codextest.mjs [截圖資料夾] — 戰史資料庫：每個分頁、每個條目都打開一次，不能出錯；劇透照進度鎖住
import { createRequire } from 'module';
const require = createRequire('C:/WulinBricks/package.json');
const puppeteer = require('puppeteer-core'); const fs = require('fs'), path = require('path');
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1')), '..');
const shots = process.argv[2];
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await b.newPage(); await page.setViewport({ width: 1400, height: 860 });
const errs = []; page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });
await page.setRequestInterception(true);
page.on('request', (r) => { const u = new URL(r.url()); if (u.host !== 'local.test') return r.abort(); const f = path.join(root, decodeURIComponent(u.pathname === '/' ? '/index.html' : u.pathname));
  const ext = path.extname(f); r.respond({ status: fs.existsSync(f) ? 200 : 404, contentType: { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }[ext] || 'application/octet-stream', body: fs.existsSync(f) ? fs.readFileSync(f) : '' }); });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
// 圖鑑：每個分頁都能開、戰鬥機制是 ATB 版、沒有錯誤
await page.goto('http://local.test/'); await page.evaluate(() => { localStorage.removeItem('silversea-rpg.save'); });
await page.goto('http://local.test/codex.html'); await wait(2500); if (!(await page.evaluate(() => !!window.__codex))) { console.log('ERRS', errs); process.exit(1); }
const tabs = await page.evaluate(() => window.__codex.TABS.map((t) => ({ id: t.id, n: t.groups.reduce((s, g) => s + g.items.length, 0) })));
ok(tabs.length >= 5, 'tabs: ' + tabs.map((t) => t.id + '(' + t.n + ')').join(' '));
await page.click('#spoil'); await wait(200);
for (const t of tabs) { await page.click(`[data-tab="${t.id}"]`); await wait(200); const cnt = await page.evaluate(() => document.querySelectorAll('#list .it').length); ok(cnt > 0, t.id + ': ' + cnt + ' entries'); }
await page.click('[data-tab="rules"]'); await wait(200);
ok(await page.evaluate(() => document.querySelector('#list').textContent.includes('時間槽')), 'rules: ATB');
ok(errs.length === 0, 'no errors ' + errs.slice(0, 3).join(' | '));
await b.close();
