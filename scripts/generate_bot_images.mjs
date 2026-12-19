import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const root = process.cwd();
const appSource = fs.readFileSync(path.join(root, 'public/app.js'), 'utf8');
const logoMatch = appSource.match(/<svg viewBox="0 0 120 134" xmlns="http:\/\/www\.w3\.org\/2000\/svg" aria-hidden="true">[\s\S]*?<\/svg>/);
if (!logoMatch) throw new Error('Logo not found in public/app.js');
const logo = logoMatch[0];
const fontCyr = fs.readFileSync(path.join(root, 'public/fonts/onest-cyrillic.woff2')).toString('base64');
const fontLat = fs.readFileSync(path.join(root, 'public/fonts/onest-latin.woff2')).toString('base64');

const ornament = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='28' height='28' viewBox='0 0 28 28'%3E%3Cg fill='none' stroke='%23e5383b' stroke-width='1.6'%3E%3Cpath d='M14 2l12 12-12 12L2 14z'/%3E%3Cpath d='M14 8l6 6-6 6-6-6z'/%3E%3C/g%3E%3C/svg%3E")`;

function html(width, height, large) {
  const logoWidth = large ? 320 : 168;
  const titleSize = large ? 88 : 44;
  const pad = large ? 76 : 34;
  return `<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="utf-8">
<style>
@font-face{font-family:'Onest';src:url(data:font/woff2;base64,${fontCyr}) format('woff2');font-weight:400 800;font-display:block;unicode-range:U+0301,U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116}
@font-face{font-family:'Onest';src:url(data:font/woff2;base64,${fontLat}) format('woff2');font-weight:400 800;font-display:block;unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD}
*{box-sizing:border-box}
html,body{margin:0;width:${width}px;height:${height}px;overflow:hidden}
body{font-family:'Onest',sans-serif;background:#070b16;color:#eef1fa;position:relative}
.bg{position:absolute;inset:0;background:
radial-gradient(60% 70% at 100% 0%, rgba(229,56,59,.42), transparent 68%),
radial-gradient(55% 65% at 0% 100%, rgba(30,158,106,.34), transparent 70%),
linear-gradient(135deg,#070b16 0%,#0b1124 52%,#070b16 100%)}
.orn{position:absolute;left:0;right:0;height:${large?56:32}px;opacity:.75;background:${ornament} repeat-x 0 center/${large?32:20}px ${large?32:20}px}
.orn.top{top:0;border-bottom:1px solid rgba(255,255,255,.06)}
.orn.bottom{bottom:0;border-top:1px solid rgba(255,255,255,.06);transform:scaleY(-1)}
.wrap{position:absolute;inset:0;padding:${pad}px;display:flex;align-items:center;justify-content:space-between;gap:${large?56:28}px}
.copy{flex:1;min-width:0}
.chip{display:inline-flex;align-items:center;gap:10px;padding:${large?12:7}px ${large?20:12}px;border-radius:999px;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.14);color:#ffb3b5;font-weight:700;font-size:${large?22:12}px;letter-spacing:.04em;text-transform:uppercase;margin-bottom:${large?28:14}px}
.chip i{width:${large?10:6}px;height:${large?10:6}px;border-radius:2px;background:#e5383b;transform:rotate(45deg);display:block}
h1{margin:0;font-size:${titleSize}px;line-height:1.04;letter-spacing:-.045em;font-weight:800;text-wrap:balance}
h1 span{color:#ff8a8e}
.line{width:${large?150:76}px;height:${large?10:6}px;border-radius:999px;background:linear-gradient(90deg,#e5383b,#f2c14e);margin-top:${large?34:18}px}
.logo{flex:none;width:${logoWidth}px;display:grid;place-items:center;position:relative}
.logo::before{content:'';position:absolute;width:${large?420:230}px;height:${large?420:230}px;border-radius:50%;background:radial-gradient(circle,rgba(229,56,59,.36),transparent 68%);filter:blur(6px)}
.logo svg{position:relative;width:100%;height:auto;filter:drop-shadow(0 ${large?22:12}px ${large?26:14}px rgba(0,0,0,.5))}
</style>
</head>
<body>
<div class="bg"></div>
<div class="orn top"></div>
<div class="orn bottom"></div>
<div class="wrap">
<div class="copy">
<div class="chip"><i></i>Мини-приложение Telegram</div>
<h1>Членский билет <span>БРСМ ГРГУ</span></h1>
<div class="line"></div>
</div>
<div class="logo">${logo}</div>
</div>
</body>
</html>`;
}

const browser = await chromium.launch();
async function render(file, width, height, large) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  await page.setContent(html(width, height, large), { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.join(root, 'public/assets', file), type: 'png' });
  await page.close();
}
await render('bot-welcome.png', 1280, 720, true);
await render('bot-description-pic.png', 640, 360, false);
await browser.close();
console.log('generated public/assets/bot-welcome.png and public/assets/bot-description-pic.png');
