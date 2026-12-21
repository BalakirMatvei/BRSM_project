import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright';
import {
  BASE_URL,
  BOT_TOKEN,
  STUDENT_TG,
  STUDENT_B_TG,
  ORGANIZER_TG,
  OTHER_ORGANIZER_TG,
  generateInitData,
  installTelegramStub
} from './helpers.mjs';

const rootDir = process.cwd();
const envPath = '/opt/homebrew/bin:' + (process.env.PATH || '');
execFileSync('uv', ['run', 'pywrangler', 'd1', 'execute', 'brsm', '--local', '--file=tests/seed.sql'], {
  cwd: rootDir,
  env: Object.assign({}, process.env, { PATH: envPath }),
  stdio: 'ignore'
});

let ipCounter = 10;
function nextIp() {
  ipCounter += 1;
  return '198.51.100.' + ipCounter;
}

function authHeaders(tgId, extra, options) {
  const opts = options || {};
  const initData = opts.initData !== undefined ? opts.initData : generateInitData({ tgId, firstName: 'Тест', lastName: 'Пользователь', authDate: opts.authDate, token: opts.token });
  const headers = Object.assign({}, extra || {});
  if (!opts.noIp) headers['CF-Connecting-IP'] = opts.ip || nextIp();
  if (!opts.noAuth) headers['X-Init-Data'] = initData;
  return headers;
}

async function api(path, options) {
  const opts = options || {};
  const headers = Object.assign({}, opts.headers || {});
  if (!Object.keys(headers).some(k => k.toLowerCase() === 'cf-connecting-ip')) headers['CF-Connecting-IP'] = nextIp();
  if (opts.tgId !== undefined && !opts.noAuth && !Object.keys(headers).some(k => k.toLowerCase() === 'x-init-data')) {
    headers['X-Init-Data'] = generateInitData({ tgId: opts.tgId, firstName: 'Тест', lastName: 'Пользователь', startParam: opts.startParam || '' });
  }
  const init = Object.assign({ method: opts.method || 'GET', headers }, opts.body !== undefined ? { body: opts.body } : {});
  return fetch(BASE_URL + path, init);
}

async function jsonApi(path, options) {
  const res = await api(path, options);
  const data = await res.json().catch(() => ({}));
  return { res, data };
}

function validProfile(overrides) {
  return Object.assign({
    full_name: 'Тестов Тест Тестович',
    course: 2,
    faculty: 'Инженерный',
    group_name: 'ИИ-22',
    brsm_ticket: '555001',
    phone: '+375291234567',
    birth_date: '2004-05-10',
    login: 'test.user1',
    password: 'password123',
    consent: true
  }, overrides || {});
}

const browser = await chromium.launch();
const results = [];

async function test(name, fn) {
  try {
    await fn();
    results.push({ name, status: 'PASS' });
    console.log('PASS', name);
  } catch (err) {
    results.push({ name, status: 'FAIL', error: err.message });
    console.log('FAIL', name, '-', err.message);
  }
}

await test('401 без initData, с поддельной подписью, чужим токеном и истёкшим auth_date', async () => {
  const noAuth = await api('/api/me', { noAuth: true });
  assert.equal(noAuth.status, 401);
  const valid = generateInitData({ tgId: STUDENT_TG, firstName: 'Тест' });
  const forged = await api('/api/me', { headers: { 'X-Init-Data': valid.replace(/hash=[0-9a-f]+/, 'hash=' + '0'.repeat(64)) } });
  assert.equal(forged.status, 401);
  const otherToken = await api('/api/me', { headers: { 'X-Init-Data': generateInitData({ tgId: STUDENT_TG, token: 'other-token-value' }) } });
  assert.equal(otherToken.status, 401);
  const expiredInit = generateInitData({ tgId: STUDENT_TG, authDate: Math.floor(Date.now() / 1000) - 7 * 3600 });
  const expired = await api('/api/me', { headers: { 'X-Init-Data': expiredInit } });
  assert.equal(expired.status, 401);
  const expiredBody = await expired.json();
  assert.equal(expiredBody.code, 'init_data_expired');
  assert.match(expiredBody.error, /истекла/);
  const validRes = await api('/api/me', { tgId: STUDENT_TG });
  assert.equal(validRes.status, 200);
  const legacy = await api('/api/me', { noAuth: true, headers: { 'Authorization': 'tma ' + valid } });
  assert.equal(legacy.status, 200);
});

await test('IDOR: пользователь A не читает и не меняет данные B и его записи', async () => {
  const bBefore = await jsonApi('/api/me', { tgId: STUDENT_B_TG });
  assert.equal(bBefore.data.full_name, 'Смирнова Анна Дмитриевна');
  const mass = await api('/api/profile', {
    method: 'POST',
    tgId: STUDENT_TG,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(validProfile({ tg_id: STUDENT_B_TG, full_name: 'Иванов Иван Иванович', brsm_ticket: '734991', login: 'ivanov.i', password: '' }))
  });
  assert.equal(mass.status, 400);
  const aMe = await jsonApi('/api/me', { tgId: STUDENT_TG });
  assert.equal(aMe.data.full_name, 'Иванов Иван Иванович');
  const bAfter = await jsonApi('/api/me', { tgId: STUDENT_B_TG });
  assert.equal(bAfter.data.full_name, 'Смирнова Анна Дмитриевна');
  const exportQuery = await jsonApi('/api/me/export?tg_id=' + STUDENT_B_TG, { tgId: STUDENT_TG });
  assert.equal(exportQuery.data.profile.full_name, 'Иванов Иван Иванович');
  await api('/api/events/17/signup', { method: 'DELETE', tgId: STUDENT_TG });
  const bMine = await jsonApi('/api/events?scope=mine', { tgId: STUDENT_B_TG });
  assert.ok(bMine.data.events.some(ev => ev.id === 17));
  const aSignup = await api('/api/events/12/signup', {
    method: 'POST',
    tgId: STUDENT_TG,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tg_id: STUDENT_B_TG })
  });
  assert.equal(aSignup.status, 200);
  const ownerSignups = await jsonApi('/api/admin/events/12/signups', { tgId: ORGANIZER_TG });
  assert.equal(ownerSignups.res.status, 200);
  const names = ownerSignups.data.signups.map(s => s.full_name);
  assert.ok(names.includes('Иванов Иван Иванович'));
  assert.ok(!names.includes('Смирнова Анна Дмитриевна'));
  assert.match(ownerSignups.data.signups[0].phone, /^\+375/);
  assert.ok(!ownerSignups.data.signups[0].phone.includes('291234567'));
  const regularSignups = await api('/api/admin/events/12/signups', { tgId: STUDENT_TG });
  assert.equal(regularSignups.status, 403);
  await api('/api/events/12/signup', { method: 'DELETE', tgId: STUDENT_TG });
});

await test('Обычный пользователь получает 403 на админских маршрутах, чужой организатор — 404', async () => {
  const cases = [
    ['POST', '/api/admin/events', { title: 'Попытка', location: 'Зал', starts_at: new Date(Date.now() + 86400000).toISOString() }],
    ['PATCH', '/api/admin/events/12', { title: 'Взлом события' }],
    ['POST', '/api/admin/events/12/cancel', null],
    ['GET', '/api/admin/events/12/signups', null]
  ];
  for (const [method, path, body] of cases) {
    const res = await api(path, { method, tgId: STUDENT_TG, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
    assert.equal(res.status, 403, method + ' ' + path);
  }
  const missing = await jsonApi('/api/admin/events/99999', { method: 'PATCH', tgId: OTHER_ORGANIZER_TG, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Чужая правка' }) });
  const otherUpdate = await jsonApi('/api/admin/events/12', { method: 'PATCH', tgId: OTHER_ORGANIZER_TG, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Чужая правка' }) });
  assert.equal(missing.res.status, 404);
  assert.equal(otherUpdate.res.status, 404);
  assert.deepEqual(otherUpdate.data, missing.data);
  const otherSignups = await api('/api/admin/events/12/signups', { tgId: OTHER_ORGANIZER_TG });
  assert.equal(otherSignups.status, 404);
  const event = await jsonApi('/api/events/12', { tgId: STUDENT_TG });
  assert.equal(event.data.event.title, 'Новогодний бал актива БРСМ');
});

await test('SQL-инъекции в полях профиля и события сохраняются как текст', async () => {
  const payload = validProfile({
    full_name: "О'Брайен Иван; DROP TABLE profiles; --",
    group_name: "x' OR 1=1 --",
    login: 'sqli.user',
    brsm_ticket: '555002'
  });
  const saved = await api('/api/profile', { method: 'POST', tgId: 900020, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
  assert.equal(saved.status, 200);
  const profile = await jsonApi('/api/profile', { tgId: 900020 });
  assert.equal(profile.data.full_name, "О'Брайен Иван; DROP TABLE profiles; --");
  assert.equal(profile.data.group_name, "x' OR 1=1 --");
  const injectionLogin = await api('/api/profile', {
    method: 'POST', tgId: 900020, headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(validProfile({ full_name: 'Иван Иванов', login: "' OR 1=1 --", brsm_ticket: '555002', password: '' }))
  });
  assert.equal(injectionLogin.status, 400);
  const eventPayload = {
    title: "'; DROP TABLE events; --",
    description: "<script>window.__xss=1</script>'; DROP TABLE profiles; --",
    location: "' OR 1=1 --",
    starts_at: new Date(Date.now() + 3 * 86400000).toISOString(),
    ends_at: null,
    capacity: 10
  };
  const created = await jsonApi('/api/admin/events', { method: 'POST', tgId: ORGANIZER_TG, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(eventPayload) });
  assert.equal(created.res.status, 201);
  assert.equal(created.data.event.title, "'; DROP TABLE events; --");
  assert.equal(created.data.event.location, "' OR 1=1 --");
  const stillWorks = await api('/api/me', { tgId: STUDENT_TG });
  assert.equal(stillWorks.status, 200);
  const list = await jsonApi('/api/events?scope=upcoming', { tgId: STUDENT_TG });
  assert.ok(Array.isArray(list.data.events));
});

await test('Лишние поля, неверные типы, размер тела, Content-Type и глубина JSON', async () => {
  const wrongType = await api('/api/profile', { method: 'POST', tgId: 900021, headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(validProfile({ login: 'wt.user', brsm_ticket: '555003' })) });
  assert.equal(wrongType.status, 415);
  const tooBig = await api('/api/profile', { method: 'POST', tgId: 900021, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ full_name: 'x'.repeat(12000) }) });
  assert.equal(tooBig.status, 413);
  const badJson = await api('/api/profile', { method: 'POST', tgId: 900021, headers: { 'Content-Type': 'application/json' }, body: '{bad' });
  assert.equal(badJson.status, 400);
  let deep = { value: 'x' };
  for (let i = 0; i < 10; i++) deep = { nested: deep };
  const deepRes = await api('/api/profile', { method: 'POST', tgId: 900021, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(deep) });
  assert.equal(deepRes.status, 400);
 for (const bad of [
    validProfile({ login: 'types.user', brsm_ticket: '555004', full_name: ['Иванов', 'Иван'] }),
    validProfile({ login: 123, brsm_ticket: '555004' }),
    validProfile({ login: 'types.user', brsm_ticket: '555004', consent: 'true' }),
    validProfile({ login: 'types.user', brsm_ticket: '555004', course: true }),
    validProfile({ login: 'types.user', brsm_ticket: '555004', birth_date: '10.05.2004' }),
    validProfile({ login: 'types.user', brsm_ticket: '555004', birth_date: '2004-02-30' }),
    validProfile({ login: 'types.user', brsm_ticket: '555004', birth_date: '2999-01-01' }),
    validProfile({ login: 'types.user', brsm_ticket: '555004', birth_date: 20040510 })
  ]) {
    const res = await api('/api/profile', { method: 'POST', tgId: 900021, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(bad) });
    assert.equal(res.status, 400);
  }
  const mass = await api('/api/profile', {
    method: 'POST', tgId: 900022, headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(validProfile({ login: 'mass.user', brsm_ticket: '555005', tg_id: STUDENT_B_TG, is_admin: true, extra: 'ignored' }))
  });
  assert.equal(mass.status, 200);
  const me = await jsonApi('/api/me', { tgId: 900022 });
  assert.equal(me.data.login, 'mass.user');
  assert.equal(me.data.is_admin, false);
  const eventBad = await api('/api/admin/events', {
    method: 'POST', tgId: ORGANIZER_TG, headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: ['плохое'], location: 'Зал', starts_at: new Date(Date.now() + 86400000).toISOString() })
  });
  assert.equal(eventBad.status, 400);
});

await test('Экспорт своих данных и удаление аккаунта', async () => {
  const tg = 900023;
  const created = await api('/api/profile', {
    method: 'POST', tgId: tg, headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(validProfile({ login: 'export.user', brsm_ticket: '555006', full_name: 'Экспорт Тестовый Пользователь' }))
  });
  assert.equal(created.status, 200);
  await api('/api/events/12/signup', { method: 'POST', tgId: tg });
  const exported = await jsonApi('/api/me/export', { tgId: tg });
  assert.equal(exported.res.status, 200);
  assert.equal(exported.data.profile.full_name, 'Экспорт Тестовый Пользователь');
  assert.ok(exported.data.profile.consent_at);
  assert.ok(!JSON.stringify(exported.data).includes('password_hash'));
  assert.equal(exported.data.signups.length, 1);
  const deleted = await api('/api/me', { method: 'DELETE', tgId: tg });
  assert.equal(deleted.status, 200);
  const after = await jsonApi('/api/me', { tgId: tg });
  assert.equal(after.data.profile_exists, false);
  const bAfter = await jsonApi('/api/me', { tgId: STUDENT_B_TG });
  assert.equal(bAfter.data.full_name, 'Смирнова Анна Дмитриевна');
});

await test('Лимиты частоты: 429 и Retry-After по tg_id и IP', async () => {
  const tg = 900024;
  const ip = '203.0.113.77';
  let limited = null;
  for (let i = 0; i < 21; i++) {
    const res = await api('/api/events/12/signup', { method: 'POST', tgId: tg, headers: { 'CF-Connecting-IP': ip } });
    if (res.status === 429) {
      limited = res;
      break;
    }
    assert.equal(res.status, 200);
  }
  assert.ok(limited, 'лимит записи не сработал');
  assert.ok(Number(limited.headers.get('retry-after')) > 0);
  const readTg = 900025;
  const readIp = '203.0.113.78';
  let readLimited = null;
  for (let i = 0; i < 122; i++) {
    const res = await api('/api/me', { tgId: readTg, headers: { 'CF-Connecting-IP': readIp } });
    if (res.status === 429) {
      readLimited = res;
      break;
    }
    assert.equal(res.status, 200);
  }
  assert.ok(readLimited, 'лимит чтения не сработал');
  assert.ok(Number(readLimited.headers.get('retry-after')) > 0);
});

await test('CORS preflight, Sec-Fetch-Site, Origin и отсутствие ACAO', async () => {
  const preflight = await api('/api/me', { method: 'OPTIONS', noAuth: true, headers: { Origin: 'https://evil.example', 'Access-Control-Request-Method': 'GET' } });
  assert.equal(preflight.status, 403);
  assert.equal(preflight.headers.get('access-control-allow-origin'), null);
  const foreignOrigin = await api('/api/me', { tgId: STUDENT_TG, headers: { Origin: 'https://evil.example' } });
  assert.equal(foreignOrigin.status, 403);
  const crossSite = await api('/api/me', { tgId: STUDENT_TG, headers: { 'Sec-Fetch-Site': 'cross-site' } });
  assert.equal(crossSite.status, 403);
  const sameOrigin = await api('/api/me', { tgId: STUDENT_TG, headers: { 'Sec-Fetch-Site': 'same-origin' } });
  assert.equal(sameOrigin.status, 200);
  assert.equal(sameOrigin.headers.get('access-control-allow-origin'), null);
  assert.equal(sameOrigin.headers.get('set-cookie'), null);
});

await test('Заголовки безопасности на API и статике, без X-Frame-Options', async () => {
  const paths = ['/', '/app.js', '/styles.css', '/tokens.css', '/buttons.css', '/fonts/onest-latin.woff2'];
  for (const path of paths) {
    const res = await fetch(BASE_URL + path);
    assert.equal(res.status, 200, path);
    const csp = res.headers.get('content-security-policy') || '';
    assert.match(csp, /default-src 'self'/);
    assert.match(csp, /script-src 'self' https:\/\/telegram\.org/);
    assert.match(csp, /style-src 'self'/);
    assert.match(csp, /frame-ancestors https:\/\/web\.telegram\.org/);
    assert.doesNotMatch(csp, /unsafe-inline/);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('referrer-policy'), 'no-referrer');
    assert.match(res.headers.get('strict-transport-security') || '', /max-age=31536000/);
    assert.match(res.headers.get('permissions-policy') || '', /camera=\(\)/);
    assert.equal(res.headers.get('x-frame-options'), null);
    assert.equal(res.headers.get('access-control-allow-origin'), null);
  }
  const apiRes = await api('/api/me', { tgId: STUDENT_TG });
  assert.match(apiRes.headers.get('content-security-policy') || '', /default-src 'self'/);
  assert.equal(apiRes.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(apiRes.headers.get('x-frame-options'), null);
  assert.equal(apiRes.headers.get('access-control-allow-origin'), null);
});

await test('Ошибки без стеков и внутренних деталей', async () => {
  const unknown = await jsonApi('/api/unknown', { tgId: STUDENT_TG });
  assert.equal(unknown.res.status, 404);
  const text = JSON.stringify(unknown.data);
  for (const needle of ['Traceback', 'sqlite', 'SELECT', 'profiles', 'Flask', 'D1', 'workers']) {
    assert.ok(!text.includes(needle), needle);
  }
  const badJson = await api('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{bad' });
  assert.equal(badJson.status, 400);
  const bodyText = await badJson.text();
  assert.ok(!/Traceback|sqlite|Flask/.test(bodyText));
});

let xssEventId = 12;
await test('XSS в названии, описании, месте и ФИО выводится как текст (Chromium)', async () => {
  const payloadTitle = '<img src=x onerror="window.__xss=1">';
  const payloadDesc = '<script>window.__xss=2</script>';
  const payloadLocation = '"><svg onload="window.__xss=3">';
  const created = await jsonApi('/api/admin/events', {
    method: 'POST', tgId: ORGANIZER_TG, headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: payloadTitle,
      description: payloadDesc,
      location: payloadLocation,
      starts_at: new Date(Date.now() + 5 * 86400000).toISOString(),
      ends_at: null,
      capacity: 20
    })
  });
  assert.equal(created.res.status, 201);
  xssEventId = created.data.event.id;
  const xssTg = 900026;
  const profilePayload = validProfile({
    full_name: '<img src=x onerror="window.__xss=4"> Иванов',
    login: 'xss.user',
    brsm_ticket: '555007'
  });
  const profileRes = await api('/api/profile', { method: 'POST', tgId: xssTg, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(profilePayload) });
  assert.equal(profileRes.status, 200);
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ru-RU' });
  await context.setExtraHTTPHeaders({ 'CF-Connecting-IP': '203.0.113.90' });
  const page = await context.newPage();
  const consoleMessages = [];
  page.on('console', msg => consoleMessages.push(msg.text()));
  const initData = generateInitData({ tgId: STUDENT_TG, firstName: 'Иван' });
  await installTelegramStub(page, { tgId: STUDENT_TG, initData, colorScheme: 'light' });
  await page.goto(BASE_URL + '/#/events', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.event-card');
  await page.waitForFunction(title => Array.from(document.querySelectorAll('.event-title')).some(n => n.textContent === title), payloadTitle, { timeout: 6000 });
  assert.equal(await page.evaluate(() => window.__xss), undefined);
  assert.equal(await page.locator('#app img').count(), 0);
  assert.equal(await page.locator('#app [onerror]').count(), 0);
  await page.goto(BASE_URL + '/#/events/' + xssEventId, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#detailCard:not(.hidden)');
  const detailText = await page.locator('#detailCard').textContent();
  assert.ok(detailText.includes(payloadTitle));
  assert.ok(detailText.includes(payloadDesc));
  assert.ok(detailText.includes(payloadLocation));
  assert.equal(await page.evaluate(() => window.__xss), undefined);
  assert.equal(await page.locator('#detailCard img').count(), 0);
  assert.equal(await page.locator('#detailCard script').count(), 0);
  assert.equal(await page.locator('#detailCard [onload]').count(), 0);
  await context.close();
  const xssContext = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ru-RU' });
  await xssContext.setExtraHTTPHeaders({ 'CF-Connecting-IP': '203.0.113.91' });
  const xssPage = await xssContext.newPage();
  const xssInit = generateInitData({ tgId: xssTg, firstName: 'Иван' });
  await installTelegramStub(xssPage, { tgId: xssTg, initData: xssInit, colorScheme: 'light' });
  await xssPage.goto(BASE_URL + '/#/cabinet', { waitUntil: 'domcontentloaded' });
  await xssPage.waitForSelector('#cabinetContent:not(.hidden)');
  assert.equal(await xssPage.locator('#passName').textContent(), profilePayload.full_name);
  assert.equal(await xssPage.evaluate(() => window.__xss), undefined);
  assert.equal(await xssPage.locator('#app img').count(), 0);
  await xssContext.close();
});

await test('CSP: страницы работают без нарушений, шрифты и запросы только со своего домена', async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ru-RU' });
  await context.setExtraHTTPHeaders({ 'CF-Connecting-IP': '203.0.113.92' });
  const page = await context.newPage();
  const violations = [];
  const requests = [];
  const pageErrors = [];
  page.on('console', msg => {
    const text = msg.text();
    if (/Content Security Policy|Refused to (load|execute|apply|connect)/i.test(text)) violations.push(text);
  });
  page.on('pageerror', err => pageErrors.push(err.message));
  page.on('request', req => requests.push(req.url()));
  await page.route('https://telegram.org/js/telegram-web-app.js', route => route.fulfill({ status: 200, contentType: 'application/javascript', body: '' }));
  const initData = generateInitData({ tgId: STUDENT_TG, firstName: 'Иван' });
  await page.addInitScript(({ initData }) => {
    window.__TG_LOG = { haptics: [], openLinks: [], backButton: [], colors: [], writeAccess: [] };
    window.Telegram = { WebApp: {
      initData: initData,
      initDataUnsafe: { user: { id: 900001, first_name: 'Иван' }, start_param: '' },
      colorScheme: 'light', version: '8.0', platform: 'ios',
      viewportHeight: 844, viewportStableHeight: 844,
      safeAreaInset: { top: 0, right: 0, bottom: 34, left: 0 },
      contentSafeAreaInset: { top: 0, right: 0, bottom: 0, left: 0 },
      isVersionAtLeast: () => true, ready: () => {}, expand: () => {}, onEvent: () => {},
      HapticFeedback: { impactOccurred: () => {}, notificationOccurred: () => {} },
      BackButton: { show: () => {}, hide: () => {}, onClick: () => {} },
      openLink: () => {}, setHeaderColor: () => {}, setBackgroundColor: () => {}, setBottomBarColor: () => {},
      CloudStorage: { getItem: (k, cb) => cb(null, null), setItem: (k, v, cb) => cb && cb(null, true), removeItem: (k, cb) => cb && cb(null, true) },
      DeviceOrientation: { start: () => {}, stop: () => {} }
    } };
  }, { initData });
  for (const hash of ['#/cabinet', '#/events', '#/events/12', '#/achievements', '#/register', '#/login']) {
    await page.goto(BASE_URL + '/' + hash, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(500);
  }
  await page.evaluate(() => document.fonts.ready);
  const fontOk = await page.evaluate(() => document.fonts.check('16px Onest'));
  assert.equal(fontOk, true);
  assert.deepEqual(violations, []);
  assert.deepEqual(pageErrors, []);
  assert.ok(!requests.some(url => /fonts\.googleapis\.com|fonts\.gstatic\.com/.test(url)));
  await context.close();
});

results.push({ name: 'Одноразовый QR и просроченный токен (проверяются в tests/features_e2e.mjs)', status: 'SKIP' });
console.log('SKIP QR-сценарии вынесены в tests/features_e2e.mjs');

await browser.close();
const passed = results.filter(r => r.status === 'PASS').length;
const failed = results.filter(r => r.status === 'FAIL').length;
const skipped = results.filter(r => r.status === 'SKIP').length;
console.log('---');
console.log('passed=' + passed, 'failed=' + failed, 'skipped=' + skipped, 'total=' + results.length);
for (const item of results.filter(r => r.status === 'FAIL')) console.log('FAILED:', item.name, item.error);
process.exit(failed ? 1 : 0);
