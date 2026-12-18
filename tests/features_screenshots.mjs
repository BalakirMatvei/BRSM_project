import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright';
import { BASE_URL, STUDENT_TG, STUDENT_B_TG, ORGANIZER_TG, OTHER_ORGANIZER_TG, generateInitData, installTelegramStub } from './helpers.mjs';

const QR_SECRET = 'test-qr-secret-local-1234567890';
const outDir = 'screenshots/features';
fs.mkdirSync(outDir, { recursive: true });
const rootDir = process.cwd();
const envPath = '/opt/homebrew/bin:' + (process.env.PATH || '');

function seed() {
  execFileSync('uv', ['run', 'pywrangler', 'd1', 'execute', 'brsm', '--local', '--file=tests/seed.sql'], {
    cwd: rootDir,
    env: Object.assign({}, process.env, { PATH: envPath }),
    stdio: 'ignore'
  });
}

function makeQr(tgId, options) {
  const opts = options || {};
  const now = Math.floor(Date.now() / 1000);
  const payload = { v: 1, tg_id: tgId, iat: opts.iat || now, exp: opts.exp || now + 60, jti: 'jti_' + crypto.randomBytes(8).toString('hex') };
  const enc = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signing = 'brsm1.' + enc;
  return signing + '.' + crypto.createHmac('sha256', opts.secret || QR_SECRET).update(signing).digest('hex');
}

const browser = await chromium.launch();
let ip = 10;

async function openPage(tgId, theme) {
  ip += 1;
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ru-RU', timezoneId: 'Europe/Minsk', colorScheme: theme });
  await context.setExtraHTTPHeaders({ 'CF-Connecting-IP': '198.51.100.' + ip });
  const page = await context.newPage();
  const initData = generateInitData({ tgId, firstName: 'Иван', lastName: 'Пользователь' });
  await installTelegramStub(page, { tgId, initData, colorScheme: theme, firstName: 'Иван', lastName: 'Пользователь' });
  return { context, page };
}

async function shot(page, name) {
  await page.waitForTimeout(350);
  await page.screenshot({ path: path.join(outDir, name + '.png') });
}

for (const theme of ['light', 'dark']) {
  seed();
  const student = await openPage(STUDENT_TG, theme);
  try {
    await student.page.goto(BASE_URL + '/#/cabinet', { waitUntil: 'domcontentloaded' });
    await student.page.waitForSelector('#cabinetContent:not(.hidden)');
    await student.page.waitForSelector('#ticketQr svg', { timeout: 5000 });
    await shot(student.page, theme + '_qr_ticket');
    await student.page.locator('#ticketQr').click();
    await student.page.waitForFunction(() => location.hash === '#/qr');
    await student.page.waitForSelector('#qrBox svg');
    await shot(student.page, theme + '_qr_screen');
  } finally {
    await student.context.close();
  }

  const org = await openPage(OTHER_ORGANIZER_TG, theme);
  try {
    await org.page.goto(BASE_URL + '/#/scanner', { waitUntil: 'domcontentloaded' });
    await org.page.waitForSelector('#scannerEvent option', { state: 'attached' });
    await shot(org.page, theme + '_scanner_ready');
    const scan = async token => {
      await org.page.evaluate(() => { window.__TG_SCAN_RESULT = ''; });
      await org.page.evaluate(t => { window.__TG_SCAN_RESULT = t; }, token);
      await org.page.locator('#scanBtn').click();
      await org.page.waitForSelector('#scanResult .scan-result');
      await org.page.waitForTimeout(250);
    };
    await scan(makeQr(STUDENT_TG));
    await shot(org.page, theme + '_scanner_success');
    await org.page.evaluate(() => { window.__TG_SCAN_RESULT = ''; });
    await org.page.locator('#scanResult .btn', { hasText: 'Сканировать следующего' }).click();
    await scan(makeQr(STUDENT_TG));
    await shot(org.page, theme + '_scanner_already');
    await org.page.evaluate(() => { window.__TG_SCAN_RESULT = ''; });
    await org.page.locator('#scanResult .btn', { hasText: 'Сканировать следующего' }).click();
    await scan(makeQr(STUDENT_TG, { iat: Math.floor(Date.now() / 1000) - 70, exp: Math.floor(Date.now() / 1000) - 5 }));
    await shot(org.page, theme + '_scanner_expired');
    await org.page.evaluate(() => { window.__TG_SCAN_RESULT = ''; });
    await org.page.locator('#scanResult .btn', { hasText: 'Сканировать следующего' }).click();
    await scan('brsm1.invalid.signature');
    await shot(org.page, theme + '_scanner_invalid');
    await org.page.evaluate(() => { window.__TG_SCAN_RESULT = ''; });
    await org.page.locator('#manualBtn').click();
    await org.page.waitForSelector('#manualTicket');
    await org.page.fill('#manualTicket', '735006');
    await org.page.locator('#manualSubmit').click();
    await org.page.waitForFunction(() => {
      const el = document.querySelector('#scanResult .scan-result');
      return el && el.textContent.includes('Не записан');
    });
    await shot(org.page, theme + '_scanner_not_registered');
    await org.page.locator('#scanResult .btn', { hasText: 'Отметить без записи' }).click();
    await org.page.waitForFunction(() => {
      const el = document.querySelector('#scanResult .scan-result');
      return el && el.textContent.includes('Отмечен') && !el.textContent.includes('Не записан');
    });
    await shot(org.page, theme + '_scanner_walkin');
  } finally {
    await org.context.close();
  }

  const admin = await openPage(ORGANIZER_TG, theme);
  try {
    await admin.page.addInitScript(() => {
      const orig = window.Telegram.WebApp.BackButton.show;
      window.Telegram.WebApp.BackButton.show = function () { return undefined; };
    });
    await admin.page.goto(BASE_URL + '/#/admin', { waitUntil: 'domcontentloaded' });
    await admin.page.waitForSelector('a[href="#/admin/people"]');
    await shot(admin.page, theme + '_admin_dashboard');
    const sections = [
      ['people', '#/admin/people', '#adminPeople .admin-item, #adminPeople .state'],
      ['organizers', '#/admin/organizers', '#adminOrganizers .admin-item, #adminOrganizers .state'],
      ['events', '#/admin/events', '#adminEvents .admin-item, #adminEvents .state'],
      ['stats', '#/admin/stats', '.admin-list .admin-item'],
      ['audit', '#/admin/audit', '#auditList .admin-item, #auditList .state'],
      ['export', '#/admin/export', '#exportUsers']
    ];
    for (const [key, hash, selector] of sections) {
      await admin.page.goto(BASE_URL + '/' + hash, { waitUntil: 'domcontentloaded' });
      try { await admin.page.waitForSelector(selector, { timeout: 5000 }); } catch (e) {}
      await shot(admin.page, theme + '_admin_' + key);
    }
  } finally {
    await admin.context.close();
  }
}

await browser.close();
console.log('screenshots saved to', outDir);
