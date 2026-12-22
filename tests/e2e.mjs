import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { chromium } from 'playwright';
import {
  BASE_URL,
  BOT_TOKEN,
  STUDENT_TG,
  ORGANIZER_TG,
  NEW_USER_TG,
  STUDENT_B_TG,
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

const browser = await chromium.launch();
const results = [];
fs.mkdirSync('screenshots', { recursive: true });

async function openContext(options) {
  const opts = options || {};
  const context = await browser.newContext({
    viewport: { width: opts.width || 390, height: opts.height || 844 },
    deviceScaleFactor: 1,
    locale: 'ru-RU',
    timezoneId: 'Europe/Minsk',
    colorScheme: opts.theme || 'light'
  });
  const page = await context.newPage();
  const requests = [];
  const pageErrors = [];
  page.on('request', req => requests.push(req.url()));
  page.on('pageerror', err => pageErrors.push(err.message));
  const initData = opts.initData !== undefined
    ? opts.initData
    : generateInitData({ tgId: opts.tgId, firstName: 'Иван', lastName: 'Иванов', startParam: opts.startParam || '' });
  await installTelegramStub(page, {
    tgId: opts.tgId,
    initData,
    colorScheme: opts.theme || 'light',
    firstName: 'Иван',
    lastName: 'Иванов',
    startParam: opts.startParam || ''
  });
  return { context, page, requests, pageErrors, initData };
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

await test('Регистрация → кабинет, requestWriteAccess и can_notify', async () => {
  const { context, page, requests, pageErrors, initData } = await openContext({ tgId: NEW_USER_TG });
  try {
    await page.goto(BASE_URL + '/#/register', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#regForm');
    await page.waitForTimeout(400);
    await page.fill('#full_name', 'Сидоров Алексей Петрович');
    await page.fill('#brsm_ticket', '741258');
    await page.fill('#phone', '375291112233');
    await page.fill('#birth_date', '2004-05-10');
    await page.fill('#login', 'sidorov.a');
    await page.fill('#password', 'password123');
    await page.locator('#course button[data-v="2"]').click();
    await page.selectOption('#faculty', 'Инженерный');
    await page.fill('#group_name', 'ИИ-22');
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(200);
    await page.locator('label.consent').click();
    await page.waitForTimeout(150);
    assert.equal(await page.locator('#consent').isChecked(), true);
    const tgLog = await page.evaluate(() => window.__TG_LOG);
    assert.ok(tgLog.writeAccess.includes('called'), 'requestWriteAccess не вызван');
    await page.locator('#save').click();
    await page.waitForURL(/#\/cabinet/, { timeout: 8000 });
    await page.waitForSelector('#cabinetContent:not(.hidden)', { timeout: 8000 });
    assert.equal(await page.locator('#passName').textContent(), 'Сидоров Алексей Петрович');
    assert.equal(await page.locator('#passTicket').textContent(), '741258');
    await page.waitForFunction(() => document.querySelector('#vBirthDate').textContent === '10.05.2004');
    await page.waitForFunction(() => document.querySelector('#passCourse').textContent === '2 курс');
    const me = await page.evaluate(async data => {
      const response = await fetch('/api/me', { headers: { Authorization: 'tma ' + data } });
      return response.json();
    }, initData);
    assert.equal(me.can_notify, true);
    assert.equal(me.profile_exists, true);
    assert.deepEqual(pageErrors, []);
    assert.ok(requests.some(url => new URL(url).pathname.endsWith('/app.js')));
  } finally {
    await context.close();
  }
});

await test('Невалидный initData → 401', async () => {
  const response = await fetch(BASE_URL + '/api/events', {
    headers: { Authorization: 'tma auth_date=1&user=%7B%22id%22%3A1%7D&hash=bad' }
  });
  assert.equal(response.status, 401);
  const body = await response.json();
  assert.equal(body.ok, false);
  const expired = generateInitData({ tgId: STUDENT_TG, authDate: Math.floor(Date.now() / 1000) - 90000 });
  const expiredResponse = await fetch(BASE_URL + '/api/me', { headers: { Authorization: 'tma ' + expired } });
  assert.equal(expiredResponse.status, 401);
});

await test('При открытии приложения открывается вкладка «Мероприятия»', async () => {
  for (const tgId of [STUDENT_TG, NEW_USER_TG]) {
    const { context, page } = await openContext({ tgId });
    try {
      await page.goto(BASE_URL + '/', { waitUntil: 'domcontentloaded' });
      await page.waitForURL(/#\/events$/, { timeout: 8000 });
      await page.waitForSelector('.event-card, #eventsEmpty:not(.hidden)');
      assert.equal(await page.locator('h1').first().textContent(), 'Мероприятия');
      assert.equal(await page.locator('#tabbar .tabbar-item.active').getAttribute('data-tab'), 'events');
    } finally {
      await context.close();
    }
  }
});

await test('Переключение вкладок без перезагрузки и постоянная панель', async () => {
  const { context, page } = await openContext({ tgId: STUDENT_TG });
  try {
    await page.goto(BASE_URL + '/', { waitUntil: 'domcontentloaded' });
    await page.waitForURL(/#\/events$/);
    await page.waitForSelector('.event-card');
    await page.evaluate(() => {
      window.__spaMarker = 'keep';
      window.__tabbarRef = document.getElementById('tabbar');
    });
    for (const [tab, hash] of [['achievements', '#/achievements'], ['cabinet', '#/cabinet'], ['events', '#/events'], ['cabinet', '#/cabinet'], ['events', '#/events']]) {
      await page.locator('#tabbar a[data-tab="' + tab + '"]').click();
      await page.waitForFunction(expected => location.hash === expected, hash);
      await page.waitForTimeout(250);
    }
    const state = await page.evaluate(() => ({
      marker: window.__spaMarker,
      sameTabbar: window.__tabbarRef === document.getElementById('tabbar'),
      navEntries: performance.getEntriesByType('navigation').length,
      active: document.querySelector('#tabbar .tabbar-item.active').dataset.tab
    }));
    assert.equal(state.marker, 'keep');
    assert.equal(state.sameTabbar, true);
    assert.equal(state.navEntries, 1);
    assert.equal(state.active, 'events');
  } finally {
    await context.close();
  }
});

await test('Восстановление прокрутки вкладки', async () => {
  const { context, page } = await openContext({ tgId: STUDENT_TG });
  try {
    await page.goto(BASE_URL + '/#/events', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.event-card');
    await page.waitForTimeout(400);
    await page.evaluate(() => window.scrollTo(0, 520));
    await page.waitForTimeout(150);
    const before = await page.evaluate(() => window.scrollY);
    assert.ok(before > 300, 'страница не прокрутилась: ' + before);
    await page.locator('#tabbar a[data-tab="cabinet"]').click();
    await page.waitForFunction(() => location.hash === '#/cabinet');
    await page.waitForTimeout(350);
    await page.locator('#tabbar a[data-tab="events"]').click();
    await page.waitForFunction(() => location.hash === '#/events');
    await page.waitForTimeout(450);
    const after = await page.evaluate(() => window.scrollY);
    assert.ok(Math.abs(after - before) < 5, 'прокрутка не восстановлена: ' + before + ' -> ' + after);
  } finally {
    await context.close();
  }
});

await test('Оптимистичная запись на мероприятие и отмена', async () => {
  const { context, page } = await openContext({ tgId: STUDENT_TG });
  try {
    await page.goto(BASE_URL + '/#/events', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.event-card');
    await page.route('**/api/events/12/signup', async route => {
      await new Promise(resolve => setTimeout(resolve, 450));
      await route.continue();
    });
    const card = page.locator('.event-card[data-id="12"]');
    const button = card.locator('button[data-action="signup"]');
    assert.equal((await button.textContent()).trim(), 'Иду');
    await button.click();
    await page.waitForFunction(() => document.querySelector('.event-card[data-id="12"] button[data-action="signup"]').textContent.includes('Вы идёте'), null, { timeout: 250 });
    await page.waitForFunction(() => document.querySelector('.event-card[data-id="12"] .event-going').textContent.includes('Идут: 1'), null, { timeout: 3000 });
    await page.unroute('**/api/events/12/signup');
    await page.waitForFunction(() => document.querySelector('#toast').textContent.includes('Вы записались'), null, { timeout: 5000 });
    await page.waitForTimeout(150);
    await page.locator('.event-card[data-id="12"] button[data-action="signup"]').click();
    await page.waitForSelector('.sheet.show');
    const confirmTitle = await page.locator('.sheet.show h2').textContent();
    assert.equal(confirmTitle, 'Отменить запись?');
    await page.locator('.sheet.show .btn-danger').click();
    await page.waitForFunction(() => document.querySelector('.event-card[data-id="12"] button[data-action="signup"]').textContent.trim() === 'Иду', null, { timeout: 4000 });
    await page.waitForFunction(() => document.querySelector('.event-card[data-id="12"] .event-going').textContent.includes('Идут: 0'), null, { timeout: 4000 });
  } finally {
    await context.close();
  }
});

await test('BackButton скрыт на вкладках, показан на карточке события', async () => {
  const { context, page } = await openContext({ tgId: STUDENT_TG });
  try {
    await page.goto(BASE_URL + '/#/events', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.event-card');
    assert.equal(await page.evaluate(() => window.__TG_BACK_STATE.visible), false);
    await page.locator('.event-card[data-id="12"] .event-open').click();
    await page.waitForFunction(() => location.hash === '#/events/12');
    await page.waitForSelector('#detailCard:not(.hidden)');
    assert.equal(await page.evaluate(() => window.__TG_BACK_STATE.visible), true);
    const log = await page.evaluate(() => window.__TG_LOG.backButton);
    assert.ok(log.includes('show'));
    await page.evaluate(() => window.__TG_BACK_STATE.callback());
    await page.waitForFunction(() => location.hash === '#/events', null, { timeout: 3000 });
    await page.waitForTimeout(200);
    assert.equal(await page.evaluate(() => window.__TG_BACK_STATE.visible), false);
  } finally {
    await context.close();
  }
});

await test('Организатор создаёт событие, пользователь без прав получает 403', async () => {
  const admin = await openContext({ tgId: ORGANIZER_TG });
  const studentInit = generateInitData({ tgId: STUDENT_TG });
  try {
    const forbidden = await fetch(BASE_URL + '/api/admin/events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'tma ' + studentInit },
      body: JSON.stringify({
        title: 'Запрещённое событие',
        description: '',
        location: 'Зал',
        starts_at: new Date(Date.now() + 86400000).toISOString()
      })
    });
    assert.equal(forbidden.status, 403);

    await admin.page.goto(BASE_URL + '/#/events', { waitUntil: 'domcontentloaded' });
    await admin.page.waitForSelector('.event-card');
    const fabVisible = await admin.page.locator('#fab').isVisible();
    assert.equal(fabVisible, true);
    await admin.page.locator('#fab').click();
    await admin.page.waitForSelector('.sheet.show #eventForm');
    await admin.page.fill('#fTitle', 'Событие E2E');
    await admin.page.fill('#fDesc', 'Описание события E2E');
    await admin.page.fill('#fLocation', 'Конференц-зал');
    await admin.page.selectOption('#fDirection', 'party');
    await admin.page.fill('#fStart', '2027-01-15T18:00');
    await admin.page.fill('#fEnd', '2027-01-15T20:00');
    await admin.page.fill('#fCapacity', '5');
    await admin.page.locator('#formSubmit').click();
    await admin.page.waitForSelector('.sheet.show #formSubmit.is-success', { timeout: 5000 });
    await admin.page.waitForFunction(() => Array.from(document.querySelectorAll('.event-title')).some(n => n.textContent === 'Событие E2E'), null, { timeout: 6000 });
    const events = await admin.page.evaluate(async data => {
      const response = await fetch('/api/events?scope=upcoming', { headers: { Authorization: 'tma ' + data } });
      return response.json();
    }, admin.initData);
    const created = events.events.find(ev => ev.title === 'Событие E2E');
    assert.ok(created, 'созданное событие отсутствует в API');
    assert.equal(created.capacity, 5);
    assert.equal(created.location, 'Конференц-зал');
    assert.equal(created.direction, 'party');
    const badge = await admin.page.locator('.event-card', { hasText: 'Событие E2E' }).locator('.event-badge.direction').textContent();
    assert.equal(badge, 'Вечеринка');
  } finally {
    await admin.context.close();
  }
});

await test('Deep link event_12 открывает карточку события', async () => {
  const { context, page } = await openContext({ tgId: STUDENT_TG, startParam: 'event_12' });
  try {
    await page.goto(BASE_URL + '/', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => location.hash === '#/events/12', null, { timeout: 8000 });
    await page.waitForSelector('#detailCard:not(.hidden)');
    const title = await page.locator('#detailCard h2').textContent();
    assert.equal(title, 'Новогодний бал актива БРСМ');
    assert.equal(await page.evaluate(() => window.__TG_BACK_STATE.visible), true);
  } finally {
    await context.close();
  }
});

await test('Кэш SWR: повторный вход на вкладки не запрашивает API повторно', async () => {
  const { context, page, requests } = await openContext({ tgId: STUDENT_TG });
  try {
    await page.goto(BASE_URL + '/', { waitUntil: 'domcontentloaded' });
    await page.waitForURL(/#\/events$/);
    await page.waitForSelector('.event-card');
    const meBefore = requests.filter(url => url.endsWith('/api/me')).length;
    const eventsBefore = requests.filter(url => url.includes('/api/events?scope=upcoming')).length;
    await page.locator('#tabbar a[data-tab="achievements"]').click();
    await page.waitForSelector('#grid .medal');
    await page.locator('#tabbar a[data-tab="cabinet"]').click();
    await page.waitForSelector('#cabinetContent:not(.hidden)');
    await page.locator('#tabbar a[data-tab="events"]').click();
    await page.waitForSelector('.event-card');
    await page.waitForTimeout(300);
    const meAfter = requests.filter(url => url.endsWith('/api/me')).length;
    const eventsAfter = requests.filter(url => url.includes('/api/events?scope=upcoming')).length;
    assert.equal(meAfter, meBefore);
    assert.equal(eventsAfter, eventsBefore);
  } finally {
    await context.close();
  }
});

await test('Диагностическая панель ?debug=1 и start_param debug, в обычном режиме не загружается', async () => {
  const normal = await openContext({ tgId: STUDENT_TG });
  try {
    await normal.page.goto(BASE_URL + '/#/cabinet', { waitUntil: 'domcontentloaded' });
    await normal.page.waitForSelector('#cabinetContent:not(.hidden)');
    assert.equal(normal.requests.some(url => url.includes('debug.js')), false);
    assert.equal(await normal.page.locator('.debug-panel').count(), 0);
  } finally {
    await normal.context.close();
  }
  const queryDebug = await openContext({ tgId: STUDENT_TG });
  try {
    await queryDebug.page.goto(BASE_URL + '/?debug=1#/cabinet', { waitUntil: 'domcontentloaded' });
    await queryDebug.page.waitForSelector('.debug-panel', { timeout: 6000 });
    await queryDebug.page.waitForTimeout(600);
    assert.ok(queryDebug.requests.some(url => url.includes('debug.js')));
    const text = await queryDebug.page.locator('.debug-panel').textContent();
    assert.ok(text.includes('tg.version'));
    assert.ok(text.includes('safeAreaInset'));
    assert.ok(text.includes('user.id'));
    assert.ok(text.includes('900001'));
    assert.ok(text.includes('GET /api/me → 200'));
    await queryDebug.page.locator('#tabbar a[data-tab="events"]').click();
    await queryDebug.page.waitForTimeout(700);
    assert.ok((await queryDebug.page.locator('.debug-panel').textContent()).includes('impactOccurred'));
    await queryDebug.page.screenshot({ path: 'screenshots/debug_panel.png' });
  } finally {
    await queryDebug.context.close();
  }
  const startDebug = await openContext({ tgId: STUDENT_TG, startParam: 'debug' });
  try {
    await startDebug.page.goto(BASE_URL + '/#/events', { waitUntil: 'domcontentloaded' });
    await startDebug.page.waitForSelector('.debug-panel', { timeout: 6000 });
  } finally {
    await startDebug.context.close();
  }
});

await test('Синхронизация цветов Telegram и смена темы', async () => {
  const { context, page } = await openContext({ tgId: STUDENT_TG, theme: 'light' });
  try {
    await page.goto(BASE_URL + '/#/events', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.event-card');
    let colors = await page.evaluate(() => window.__TG_LOG.colors);
    assert.ok(colors.some(c => c.method === 'setHeaderColor' && c.value === '#eef0f6'));
    assert.ok(colors.some(c => c.method === 'setBackgroundColor' && c.value === '#eef0f6'));
    assert.ok(colors.some(c => c.method === 'setBottomBarColor' && c.value === '#ffffff'));
    await page.evaluate(() => {
      window.Telegram.WebApp.colorScheme = 'dark';
      window.__TG_EVENTS.themeChanged();
    });
    await page.waitForTimeout(150);
    colors = await page.evaluate(() => window.__TG_LOG.colors);
    assert.ok(colors.some(c => c.method === 'setHeaderColor' && c.value === '#070b16'));
    assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'dark');
  } finally {
    await context.close();
  }
});

await test('Старые страницы перенаправляют на hash-маршруты', async () => {
  const { context, page } = await openContext({ tgId: STUDENT_TG });
  try {
    await page.goto(BASE_URL + '/cabinet.html', { waitUntil: 'domcontentloaded' });
    await page.waitForURL(/#\/cabinet/, { timeout: 5000 });
    await page.goto(BASE_URL + '/events.html', { waitUntil: 'domcontentloaded' });
    await page.waitForURL(/#\/events/, { timeout: 5000 });
  } finally {
    await context.close();
  }
});

await test('Кнопка «Добавить в календарь» открывает Google Calendar через openLink', async () => {
  const { context, page } = await openContext({ tgId: STUDENT_TG });
  try {
    await page.goto(BASE_URL + '/#/events/12', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#detailCard:not(.hidden)');
    await page.locator('#detailCalendar').click();
    const links = await page.evaluate(() => window.__TG_LOG.openLinks);
    assert.equal(links.length, 1);
    assert.ok(links[0].startsWith('https://calendar.google.com/calendar/render?action=TEMPLATE'));
    assert.ok(links[0].includes('text='));
  } finally {
    await context.close();
  }
});

await test('Визуальные исправления: билет, достижения, подписи и отступ панели', async () => {
  const { context, page } = await openContext({ tgId: STUDENT_TG });
  try {
    await page.goto(BASE_URL + '/#/cabinet', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#cabinetContent:not(.hidden)');
    const ticket = await page.evaluate(() => {
      const who = getComputedStyle(document.querySelector('.pass .who'));
      const ticketBox = getComputedStyle(document.querySelector('.pass .ticket'));
      const qrBtn = document.querySelector('#ticketQr');
      const label = getComputedStyle(document.querySelector('.cell label'));
      return {
        whoBg: who.backgroundImage,
        ticketBg: ticketBox.backgroundImage,
        hasQr: !!qrBtn,
        labelTransform: label.textTransform,
        appPadding: parseFloat(getComputedStyle(document.getElementById('app')).paddingBottom),
        tabbarHeight: document.getElementById('tabbar').getBoundingClientRect().height
      };
    });
    assert.notEqual(ticket.whoBg, 'none');
    assert.notEqual(ticket.ticketBg, 'none');
    assert.equal(ticket.hasQr, true);
    assert.equal(ticket.labelTransform, 'none');
    assert.ok(ticket.appPadding >= ticket.tabbarHeight);
    await page.locator('#tabbar a[data-tab="achievements"]').click();
    await page.waitForSelector('#grid .medal');
    await page.waitForTimeout(150);
    const ach = await page.evaluate(() => {
      const subtitle = document.querySelector('.top p').textContent;
      const lockedMenus = document.querySelectorAll('.medal.locked .medal-menu-btn').length;
      const cards = Array.from(document.querySelectorAll('#grid .medal')).slice(0, 3).map(m => m.getBoundingClientRect().height);
      return { subtitle, lockedMenus, heights: cards };
    });
    assert.ok(!/Получено\s+\d+\s+из\s+\d+/.test(ach.subtitle));
    assert.equal(ach.lockedMenus, 0);
    assert.ok(Math.max(...ach.heights) - Math.min(...ach.heights) < 1);
  } finally {
    await context.close();
  }
});

await test('Параметр go открывает экран, проверяет whitelist и очищает адресную строку', async () => {
  const { context, page } = await openContext({ tgId: STUDENT_TG });
  try {
    await context.setExtraHTTPHeaders({ 'CF-Connecting-IP': '198.51.100.221' });
    const cases = [
      ['cabinet', '#/cabinet'],
      ['ticket', '#/qr'],
      ['events', '#/events'],
      ['achievements', '#/achievements'],
      ['support', '#/support'],
      ['register', '#/register'],
      ['scanner', '#/scanner'],
      ['admin', '#/admin'],
      ['event&id=12', '#/events/12'],
      ['unknown', '#/events'],
      ['event&id=abc', '#/events'],
      ['event&id=0', '#/events'],
      ['event&id=-5', '#/events'],
      ['event&id=12abc', '#/events'],
      ['event&id=999999', '#/events/999999']
    ];
    for (const [query, expected] of cases) {
      await page.goto(BASE_URL + '/?go=' + query, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(target => location.hash === target && location.search === '', expected, { timeout: 8000 });
      assert.equal(new URL(page.url()).hash, expected, query);
      assert.equal(new URL(page.url()).search, '', query);
    }
  } finally {
    await context.close();
  }
  const guest = await openContext({ tgId: 999888777 });
  try {
    await guest.context.setExtraHTTPHeaders({ 'CF-Connecting-IP': '198.51.100.222' });
    for (const query of ['cabinet', 'event&id=12', 'support', 'unknown']) {
      await guest.page.goto(BASE_URL + '/?go=' + query, { waitUntil: 'domcontentloaded' });
      await guest.page.waitForFunction(() => location.hash === '#/register' && location.search === '', { timeout: 8000 });
      assert.equal(new URL(guest.page.url()).hash, '#/register', query);
      assert.equal(new URL(guest.page.url()).search, '', query);
    }
  } finally {
    await guest.context.close();
  }
});

await test('Счётчик мероприятий показывает количество в текущем фильтре', async () => {
  const { context, page } = await openContext({ tgId: STUDENT_TG });
  try {
    await context.setExtraHTTPHeaders({ 'CF-Connecting-IP': '198.51.100.223' });
    await page.goto(BASE_URL + '/#/events', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.event-card');
    const read = () => page.evaluate(() => ({
      counter: document.querySelector('#eventsCounter').textContent,
      hidden: document.querySelector('#eventsCounter').classList.contains('hidden'),
      cards: document.querySelectorAll('.event-card').length,
      empty: !document.querySelector('#eventsEmpty').classList.contains('hidden')
    }));
    for (const scope of ['upcoming', 'mine', 'past']) {
      if (scope !== 'upcoming') {
        await page.locator('#filter button[data-scope="' + scope + '"]').click();
        await page.waitForFunction(() => !document.querySelector('#eventsCounter').classList.contains('hidden'), { timeout: 8000 });
        await page.waitForTimeout(150);
      }
      const state = await read();
      assert.equal(state.hidden, false, scope);
      assert.equal(state.counter, state.cards + ' ' + (state.cards === 1 ? 'мероприятие' : (state.cards > 1 && state.cards < 5 ? 'мероприятия' : 'мероприятий')), scope);
      if (state.empty) assert.equal(state.cards, 0, scope);
    }
  } finally {
    await context.close();
  }
});

await test('Командная запись: капитан указывает номер билета участника', async () => {
  const { context, page } = await openContext({ tgId: ORGANIZER_TG });
  try {
    await context.setExtraHTTPHeaders({ 'CF-Connecting-IP': '198.51.100.224' });
    await page.goto(BASE_URL + '/#/events/12', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#detailCard:not(.hidden)');
    await page.locator('#detailTeamSignup').click();
    await page.waitForSelector('#teamTickets');
    await page.fill('#teamTickets', '12345');
    await page.locator('#teamSubmit').click();
    assert.equal(await page.locator('#teamError').textContent(), 'Номера билетов должны состоять из 6 цифр');
    await page.fill('#teamTickets', '735006');
    await page.locator('#teamSubmit').click();
    await page.waitForFunction(() => document.querySelector('#toast').textContent === 'Команда записана', { timeout: 8000 });
    const detail = await page.evaluate(() => ({
      signup: document.querySelector('#detailSignup').textContent.trim(),
      meta: document.querySelector('.event-detail .sheet-meta').textContent
    }));
    assert.equal(detail.signup, 'Вы идёте');
    assert.ok(detail.meta.includes('Идут: 2 из 120'), detail.meta);
    const initB = generateInitData({ tgId: STUDENT_B_TG });
    const mine = await page.evaluate(async data => {
      const response = await fetch('/api/events?scope=mine', { headers: { Authorization: 'tma ' + data } });
      return response.json();
    }, initB);
    assert.ok(mine.events.some(item => item.id === 12 && item.i_am_going), 'участник не видит мероприятие в «Мои»');
    await page.locator('#detailTeamSignup').click();
    await page.waitForSelector('#teamMembers:not(.hidden) .team-member');
    const memberText = await page.locator('.team-member').textContent();
    assert.ok(memberText.includes('Смирнова'), memberText);
    assert.ok(memberText.includes('735006'), memberText);
    await page.locator('.team-member-remove').click();
    await page.waitForSelector('.sheet.show .btn-danger');
    await page.locator('.sheet.show .btn-danger').click();
    await page.waitForFunction(() => document.querySelector('#toast').textContent === 'Участник убран', { timeout: 8000 });
    await page.waitForFunction(() => document.querySelector('#teamMembers').classList.contains('hidden'));
    await page.waitForFunction(() => document.querySelector('.event-detail .sheet-meta').textContent.includes('Идут: 1 из 120'));
    const mineAfter = await page.evaluate(async data => {
      const response = await fetch('/api/events?scope=mine', { headers: { Authorization: 'tma ' + data } });
      return response.json();
    }, initB);
    assert.ok(!mineAfter.events.some(item => item.id === 12), 'участник остался в «Мои» после удаления из команды');
  } finally {
    await context.close();
  }
});

await test('Завершённое мероприятие нельзя отменить из меню организатора', async () => {
  const { context, page } = await openContext({ tgId: ORGANIZER_TG });
  try {
    await context.setExtraHTTPHeaders({ 'CF-Connecting-IP': '198.51.100.225' });
    await page.goto(BASE_URL + '/#/events/16', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#detailCard:not(.hidden)');
    await page.waitForSelector('#detailAdmin:not(.hidden)');
    await page.locator('#detailAdmin').click();
    await page.waitForSelector('.sheet.show');
    const cancelBtn = page.locator('.sheet.show .btn-danger');
    assert.equal(await cancelBtn.textContent(), 'Мероприятие завершено');
    assert.equal(await cancelBtn.isDisabled(), true);
  } finally {
    await context.close();
  }
});

await browser.close();

const passed = results.filter(r => r.ok).length;
const failed = results.length - passed;
console.log('---');
console.log('passed=' + passed, 'failed=' + failed, 'total=' + results.length);
for (const item of results.filter(r => !r.ok)) console.log('FAILED:', item.name, item.error);
process.exit(failed ? 1 : 0);
