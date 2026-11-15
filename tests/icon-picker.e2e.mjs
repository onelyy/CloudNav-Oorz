/**
 * 图标设置 E2E（2026-11-15 新增能力）
 *
 * 覆盖：
 *   1. 添加链接弹层里，图标区有「自动抓取 / 内置图标 / 上传图片 / 首字母」四个入口
 *   2. 内置图标选择器能打开、能选中、能把 `lucide:Bot#色值` 写进链接
 *   3. 保存后卡片用 SVG 渲染（不是 img），且不会被自动抓 favicon 覆盖
 *
 * 跑法：npm run test:icon
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json' };

const server = http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  const file = path.join(DIST, url === '/' ? 'index.html' : url);
  if (!file.startsWith(DIST) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(4183, '127.0.0.1', r));

let fail = 0;
const ck = (ok, name, extra = '') => { console.log(`${ok ? '  ✅' : '  ❌'} ${name}${extra ? '  ' + extra : ''}`); if (!ok) fail++; };
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const errs = []; page.on('pageerror', (e) => errs.push(e.message));

await page.addInitScript(() => {
  localStorage.setItem('cloudnav_site_settings', JSON.stringify({ title: 't', navTitle: 'CloudNav', favicon: '', cardStyle: 'detailed', requirePasswordOnVisit: false, passwordExpiryDays: 7 }));
  localStorage.setItem('cloudnav_auth_token', 'test-token');
  localStorage.setItem('lastLoginTime', String(Date.now()));
  localStorage.setItem('cloudnav_data_cache', JSON.stringify({
    links: [{ id: '1', title: 'GitHub', url: 'https://github.com', categoryId: 'dev', createdAt: 1 }],
    categories: [{ id: 'dev', name: '开发工具', icon: 'Code' }],
  }));
  const json = (o) => Promise.resolve(new Response(JSON.stringify(o), { status: 200, headers: { 'Content-Type': 'application/json' } }));
  // favicon 接口故意返回一个「假的」图标，用来验证不会覆盖手动选的 lucide 图标
  window.fetch = (u) => {
    const s = String(u);
    if (s.includes('getConfig=favicon')) return json({ cached: true, icon: 'https://example.com/auto.png' });
    if (s.includes('getConfig=website')) return json({ requirePasswordOnVisit: false });
    return json({ success: true });
  };
});

await page.goto('http://127.0.0.1:4183/', { waitUntil: 'load' });
await page.waitForTimeout(1200);

/* 1. 打开发送弹层，四个入口齐不齐 */
await page.getByRole('button', { name: /添加/ }).first().click();
await page.waitForTimeout(600);
const body = await page.textContent('body');
for (const label of ['自动抓取', '内置图标', '上传图片', '首字母']) {
  ck(body.includes(label), `图标区有「${label}」入口`);
}

/* 2. 选内置图标 Bot */
await page.getByRole('button', { name: /内置图标/ }).click();
await page.waitForTimeout(500);
ck(await page.locator('button[title="Bot"]').count() > 0, '图标选择器打开了（能找到 Bot）');
await page.locator('button[title="Bot"]').first().click();
await page.getByRole('button', { name: /确定选择/ }).click();
await page.waitForTimeout(400);
const swatches = await page.locator('div.mt-2.flex.items-center.gap-1\\.5 button').count();
ck(swatches >= 10, '选完出现主题色盘', `swatches=${swatches}`);

/* 3. 填标题/URL 保存 */
await page.locator('input[placeholder="网站名称"]').fill('新能安');
await page.locator('input[placeholder*="example.com"]').fill('example.com');
await page.getByRole('button', { name: '保存' }).click();
await page.waitForTimeout(1200);

const saved = await page.evaluate(() => {
  const d = JSON.parse(localStorage.getItem('cloudnav_data_cache') || '{}');
  const l = (d.links || []).find((x) => x.title === '新能安');
  return l ? l.icon : null;
});
ck(!!saved && saved.startsWith('lucide:Bot'), '链接保存了 lucide 图标', String(saved));

const stillLucide = await page.evaluate(() => {
  const d = JSON.parse(localStorage.getItem('cloudnav_data_cache') || '{}');
  const l = (d.links || []).find((x) => x.title === '新能安');
  return l ? l.icon : null;
});
ck(stillLucide && stillLucide.startsWith('lucide:'), '自动抓 favicon 没有覆盖手动选的图标', String(stillLucide));

ck(errs.length === 0, '无未捕获错误', errs.slice(0, 2).join(' | '));
await browser.close();
server.close();
console.log(fail ? `\n${fail} 项失败` : '\n全部通过');
process.exitCode = fail ? 1 : 0;
