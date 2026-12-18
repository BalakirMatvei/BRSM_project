import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { chromium } from 'playwright';
import {
  BASE_URL,
  STUDENT_TG,
  STUDENT_B_TG,
  ORGANIZER_TG,
  OTHER_ORGANIZER_TG,
  generateInitData,
  installTelegramStub
} from './helpers.mjs';

const QR_SECRET = 'test-qr-secret-local-1234567890';
const rootDir = process.cwd();
const envPath = '/opt/homebrew/bin:' + (process.env.PATH || '');
execFileSync('uv', ['run', 'pywrangler', 'd1', 'execute', 'brsm', '--local', '--file=tests/seed.sql'], {
  cwd: rootDir,
  env: Object.assign({}, process.env, { PATH: envPath }),
  stdio: 'ignore'
});
fs.mkdirSync('screenshots/features', { recursive: true });

function makeQrToken(tgId, options) {
  const opts = options || {};
  const now = Math.floor(Date.now() / 1000);
  const payload = {
    v: 1,
    tg_id: tgId,
    iat: opts.iat !== undefined ? opts.iat : now,
    exp: opts.exp !== undefined ? opts.exp : now + (opts.ttl || 60),
    jti: opts.jti || ('jti_' + crypto.randomBytes(8).toString('hex'))
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signing = 'brsm1.' + encoded;
  const sig = crypto.createHmac('sha256', opts.secret || QR_SECRET).update(signing).digest('hex');
  return signing + '.' + sig;
}

let ipCounter = 40;
function nextIp() {
  ipCounter += 1;
  return '198.51.100.' + ipCounter;
}

async function api(path, options) {
  const opts = options || {};
  const headers = Object.assign({ 'CF-Connecting-IP': nextIp() }, opts.headers || {});
  if (opts.tgId !== undefined) headers['X-Init-Data'] = generateInitData({ tgId: opts.tgId, firstName: 'Тест', lastName: 'Пользователь' });
  return fetch(BASE_URL + path, { method: opts.method || 'GET', headers, body: opts.body });
}

const browser = await chromium.launch();
const results = [];

async function openPage(tgId, options) {
  const opts = options || {};
  const context = await browser.newContext({
    viewport: opts.width ? { width: opts.width, height: opts.height || 844 } : { width: 390, height: 844 },
    deviceScaleFactor: opts.dpr || 1,
    locale: 'ru-RU',
    timezoneId: 'Europe/Minsk',
    colorScheme: opts.theme || 'light'
  });
  await context.setExtraHTTPHeaders({ 'CF-Connecting-IP': nextIp() });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));
  const initData = generateInitData({ tgId, firstName: 'Иван', lastName: 'Пользователь' });
  await installTelegramStub(page, { tgId, initData, colorScheme: opts.theme || 'light', firstName: 'Иван', lastName: 'Пользователь' });
  return { context, page, errors, initData };
}

async function test(name, fn) {
  try {
    await fn();
    results.push({ name, ok: true });
    console.log('PASS', name);
  } catch (err) {
    results.push({ name, ok: false, error: err.message });
    console.log('FAIL', name, '-', err.message);
  }
}

await test('Серверный QR: формат токена, срок 60 секунд, экран «Покажите организатору» и автообновление', async () => {
  const res = await api('/api/me/qr', { tgId: STUDENT_TG });
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.match(data.token, /^brsm1\.[A-Za-z0-9_-]+\.[0-9a-f]{64}$/);
  const expires = Date.parse(data.expires_at);
  assert.ok(expires - Date.now() > 40000 && expires - Date.now() <= 61000);
  const { context, page, errors } = await openPage(STUDENT_TG);
  try {
    await page.goto(BASE_URL + '/#/cabinet', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#cabinetContent:not(.hidden)');
    await page.waitForSelector('#ticketQr svg', { timeout: 5000 });
    let qrCalls = 0;
    await page.route('**/api/me/qr', async route => {
      qrCalls += 1;
      const token = makeQrToken(STUDENT_TG, { ttl: qrCalls === 1 ? 13 : 60 });
      const expiresAt = qrCalls === 1 ? new Date(Date.now() + 12500).toISOString() : new Date(Date.now() + 60000).toISOString();
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, token, expires_at: expiresAt }) });
    });
    await page.locator('#ticketQr').click();
    await page.waitForFunction(() => location.hash === '#/qr');
    await page.waitForSelector('#qrBox svg');
    assert.equal(await page.locator('#qrName').textContent(), 'Иванов Иван Иванович');
    assert.match(await page.locator('#qrTicket').textContent(), /734991/);
    await page.waitForFunction(() => Number(document.querySelector('#qrSeconds').textContent) <= 13, null, { timeout: 4000 });
    await page.waitForTimeout(1600);
    assert.ok(qrCalls >= 2, 'QR не обновился заранее: ' + qrCalls);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});

await test('Сканер: вкладка только у организатора и администратора, студент её не видит', async () => {
  const student = await openPage(STUDENT_TG);
  const org = await openPage(OTHER_ORGANIZER_TG);
  try {
    await student.page.goto(BASE_URL + '/#/events', { waitUntil: 'domcontentloaded' });
    await student.page.waitForSelector('.event-card');
    assert.equal(await student.page.locator('#tabbar a[data-tab="scanner"]').isVisible(), false);
    await org.page.goto(BASE_URL + '/#/events', { waitUntil: 'domcontentloaded' });
    await org.page.waitForSelector('.event-card');
    await org.page.waitForFunction(() => !document.querySelector('#tabbar a[data-tab="scanner"]').hidden, null, { timeout: 5000 });
    await org.page.locator('#tabbar a[data-tab="scanner"]').click();
    await org.page.waitForFunction(() => location.hash === '#/scanner');
    await org.page.waitForSelector('#scannerEvent option', { state: 'attached' });
    assert.match(await org.page.locator('#scannerEvent option').first().textContent(), /Смена волонтёров/);
  } finally {
    await student.context.close();
    await org.context.close();
  }
});

await test('Отметки: успех, повтор, просроченный и поддельный QR, ручной ввод, walk-in, undo', async () => {
  const org = await openPage(OTHER_ORGANIZER_TG);
  try {
    await org.page.goto(BASE_URL + '/#/scanner', { waitUntil: 'domcontentloaded' });
    await org.page.waitForSelector('#scannerEvent option', { state: 'attached' });
    const eventId = Number(await org.page.locator('#scannerEvent').inputValue());
    const scanWith = async token => {
      await org.page.evaluate(t => { window.__TG_SCAN_RESULT = t; }, token);
      await org.page.locator('#scanBtn').click();
      await org.page.waitForSelector('#scanResult .scan-result');
      return org.page.locator('#scanResult .scan-result').textContent();
    };
    let text = await scanWith(makeQrToken(STUDENT_TG));
    assert.match(text, /Отмечен/);
    assert.match(text, /Иванов Иван/);
    assert.match(await org.page.locator('#scannerCounter').textContent(), /Отмечено 1 из 1/);
    await org.page.evaluate(() => { window.__TG_SCAN_RESULT = ''; });
    await org.page.locator('#scanResult .btn', { hasText: 'Сканировать следующего' }).click();
    text = await scanWith(makeQrToken(STUDENT_TG));
    assert.match(text, /Уже отмечен в \d{2}:\d{2}/);
    await org.page.evaluate(() => { window.__TG_SCAN_RESULT = ''; });
    await org.page.locator('#scanResult .btn', { hasText: 'Сканировать следующего' }).click();
    text = await scanWith(makeQrToken(STUDENT_TG, { exp: Math.floor(Date.now() / 1000) - 10, iat: Math.floor(Date.now() / 1000) - 70 }));
    assert.match(text, /QR устарел, попросите обновить/);
    await org.page.evaluate(() => { window.__TG_SCAN_RESULT = ''; });
    await org.page.locator('#scanResult .btn', { hasText: 'Сканировать следующего' }).click();
    text = await scanWith('brsm1.bad.signature');
    assert.match(text, /Это не билет БРСМ/);
    await org.page.locator('#scannerRecent .scanner-row .btn').first().click();
    await org.page.waitForSelector('.sheet.show');
    await org.page.locator('.sheet.show .btn-danger').click();
    await org.page.waitForFunction(() => !document.querySelector('#scannerRecent .scanner-row'), null, { timeout: 5000 });
    await org.page.locator('#manualBtn').click();
    await org.page.waitForSelector('#manualTicket');
    await org.page.fill('#manualTicket', '734991');
    await org.page.locator('#manualSubmit').click();
    await org.page.waitForSelector('#scanResult .scan-result');
    text = await org.page.locator('#scanResult .scan-result').textContent();
    assert.match(text, /Отмечен/);
    await org.page.evaluate(() => { window.__TG_SCAN_RESULT = ''; });
    await org.page.locator('#scanResult .btn', { hasText: 'Сканировать следующего' }).click();
    await org.page.locator('#manualBtn').click();
    await org.page.waitForSelector('#manualTicket');
    await org.page.fill('#manualTicket', '735006');
    await org.page.locator('#manualSubmit').click();
    await org.page.waitForFunction(() => {
      const el = document.querySelector('#scanResult .scan-result');
      return el && el.textContent.includes('Не записан');
    }, null, { timeout: 5000 });
    await org.page.locator('#scanResult .btn', { hasText: 'Отметить без записи' }).click();
    await org.page.waitForFunction(() => {
      const el = document.querySelector('#scanResult .scan-result');
      return el && el.textContent.includes('Отмечен');
    }, null, { timeout: 5000 });
    const attendance = await (await api('/api/organizer/events/' + eventId + '/attendance', { headers: { 'X-Init-Data': generateInitData({ tgId: OTHER_ORGANIZER_TG }) } })).json();
    assert.equal(attendance.checked_count, 2);
    assert.equal(attendance.walk_in_count, 1);
    assert.ok(attendance.attendance.some(a => a.method === 'walk_in'));
    assert.ok(attendance.attendance.some(a => a.method === 'manual'));
  } finally {
    await org.context.close();
  }
});

await test('Студент видит окно «Новая медаль!» один раз', async () => {
  const first = await openPage(STUDENT_TG);
  try {
    await first.page.goto(BASE_URL + '/', { waitUntil: 'domcontentloaded' });
    await first.page.waitForSelector('.medal-modal-overlay', { timeout: 6000 });
    const text = await first.page.locator('.medal-modal').textContent();
    assert.match(text, /Новая медаль!/);
    assert.match(text, /Первый шаг/);
    await first.page.locator('.medal-modal .btn').click();
    await first.page.waitForFunction(() => !document.querySelector('.medal-modal-overlay'));
  } finally {
    await first.context.close();
  }
  const second = await openPage(STUDENT_TG);
  try {
    await second.page.goto(BASE_URL + '/', { waitUntil: 'domcontentloaded' });
    await second.page.waitForSelector('.event-card');
    await second.page.waitForTimeout(500);
    assert.equal(await second.page.locator('.medal-modal-overlay').count(), 0);
  } finally {
    await second.context.close();
  }
});

await test('Администратор назначает организатора через панель, пользователь получает доступ к сканеру', async () => {
  const admin = await openPage(ORGANIZER_TG);
  try {
    await admin.page.goto(BASE_URL + '/#/cabinet', { waitUntil: 'domcontentloaded' });
    await admin.page.waitForSelector('#cabinetContent:not(.hidden)');
    assert.equal(await admin.page.locator('#adminCard').isVisible(), true);
    await admin.page.locator('#adminCard').click();
    await admin.page.waitForFunction(() => location.hash === '#/admin');
    await admin.page.waitForSelector('a[href="#/admin/people"]');
    await admin.page.locator('a[href="#/admin/people"]').click();
    await admin.page.waitForFunction(() => location.hash === '#/admin/people');
    await admin.page.waitForSelector('#adminSearch');
    await admin.page.fill('#adminSearch', 'Смирнова');
    await admin.page.press('#adminSearch', 'Enter');
    await admin.page.waitForSelector('a.admin-item[href="#/admin/people/900006"]');
    await admin.page.locator('a.admin-item[href="#/admin/people/900006"]').click();
    await admin.page.waitForSelector('#grantRole');
    await admin.page.locator('#grantRole').click();
    await admin.page.waitForSelector('.sheet.show');
    await admin.page.locator('.sheet.show .btn-primary').click();
    await admin.page.waitForFunction(() => document.querySelector('#revokeRole'), null, { timeout: 5000 });
    assert.ok((await admin.page.locator('#adminPersonCard').textContent()).includes('Организатор'));
  } finally {
    await admin.context.close();
  }
  const newOrg = await openPage(STUDENT_B_TG);
  try {
    await newOrg.page.goto(BASE_URL + '/', { waitUntil: 'domcontentloaded' });
    await newOrg.page.waitForURL(/#\/events$/);
    await newOrg.page.waitForFunction(() => !document.querySelector('#tabbar a[data-tab="scanner"]').hidden, null, { timeout: 5000 });
    const me = await newOrg.page.evaluate(async data => {
      const r = await fetch('/api/me', { headers: { 'X-Init-Data': data } });
      return r.json();
    }, newOrg.initData);
    assert.ok(me.roles.includes('organizer'));
  } finally {
    await newOrg.context.close();
  }
  const studentAdmin = await openPage(STUDENT_TG);
  try {
    await studentAdmin.page.goto(BASE_URL + '/#/admin', { waitUntil: 'domcontentloaded' });
    await studentAdmin.page.waitForSelector('.state');
    assert.match(await studentAdmin.page.locator('.state').textContent(), /Недостаточно прав/);
  } finally {
    await studentAdmin.context.close();
  }
});

await browser.close();
const passed = results.filter(r => r.ok).length;
const failed = results.length - passed;
console.log('---');
console.log('passed=' + passed, 'failed=' + failed, 'total=' + results.length);
for (const item of results.filter(r => !r.ok)) console.log('FAILED:', item.name, item.error);
process.exit(failed ? 1 : 0);
