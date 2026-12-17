import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import { generateInitData, installTelegramStub, STUDENT_TG, NEW_USER_TG, BASE_URL } from './helpers.mjs';

const outDir = process.argv[2] || 'screenshots/current';
fs.mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch();

async function openPage(options) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    locale: 'ru-RU',
    timezoneId: 'Europe/Minsk',
    colorScheme: options.theme
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const initData = generateInitData({ tgId: options.tgId, firstName: 'Иван', lastName: 'Иванов' });
  await installTelegramStub(page, {
    tgId: options.tgId,
    initData,
    colorScheme: options.theme,
    firstName: 'Иван',
    lastName: 'Иванов'
  });
  if (options.setup) await options.setup(page);
  return { context, page, errors };
}

async function capture(name, options) {
  const { context, page, errors } = await openPage(options);
  await page.goto(BASE_URL + '/' + (options.hash || ''), { waitUntil: 'domcontentloaded' });
  if (options.waitFor) {
    try {
      await page.waitForSelector(options.waitFor, { state: 'visible', timeout: 6000 });
    } catch (err) {}
  }
  await page.evaluate(() => document.fonts && document.fonts.ready ? document.fonts.ready : null);
  await page.waitForTimeout(options.delay === undefined ? 500 : options.delay);
  await page.screenshot({ path: path.join(outDir, name + '.png') });
  if (errors.length) console.log('ERRORS', name, errors);
  await context.close();
}

for (const theme of ['light', 'dark']) {
  await capture(theme + '_cabinet', { theme, tgId: STUDENT_TG, hash: '#/cabinet', waitFor: '#cabinetContent' });
  await capture(theme + '_events', { theme, tgId: STUDENT_TG, hash: '#/events', waitFor: '.event-card' });
  await capture(theme + '_event_detail', { theme, tgId: STUDENT_TG, hash: '#/events/12', waitFor: '#detailCard' });
  await capture(theme + '_achievements', { theme, tgId: STUDENT_TG, hash: '#/achievements', waitFor: '#grid .medal' });
  await capture(theme + '_register', { theme, tgId: NEW_USER_TG, hash: '#/register', waitFor: '#regForm', delay: 650 });
  await capture(theme + '_login', { theme, tgId: STUDENT_TG, hash: '#/login', waitFor: '#loginForm' });

  for (const [tab, hash, waitFor] of [
    ['cabinet', '#/cabinet', '#cabinetLoading'],
    ['events', '#/events', '#eventsList .skel-card'],
    ['achievements', '#/achievements', '#achLoading']
  ]) {
    await capture(theme + '_loading_' + tab, {
      theme,
      tgId: STUDENT_TG,
      hash,
      waitFor,
      delay: 300,
      setup: async page => {
        await page.route('**/api/**', async route => {
          await new Promise(resolve => setTimeout(resolve, 4000));
          await route.continue();
        });
      }
    });
  }

  await capture(theme + '_empty_events', {
    theme,
    tgId: STUDENT_TG,
    hash: '#/events',
    waitFor: '#eventsEmpty:not(.hidden)',
    setup: async page => {
      await page.route('**/api/events**', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, events: [] }) }));
    }
  });
  await capture(theme + '_empty_cabinet', {
    theme,
    tgId: NEW_USER_TG,
    hash: '#/cabinet',
    waitFor: '#cabinetEmpty:not(.hidden)'
  });
  await capture(theme + '_empty_achievements', {
    theme,
    tgId: STUDENT_TG,
    hash: '#/achievements',
    waitFor: '#achEmpty:not(.hidden)',
    setup: async page => {
      await page.route('**/api/achievements', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ attended: 0, streak: 0, volunteer: 0, invited: 0, featured: null }) }));
    }
  });

  for (const [tab, hash, waitFor] of [
    ['cabinet', '#/cabinet', '#cabinetError:not(.hidden)'],
    ['events', '#/events', '#eventsError:not(.hidden)'],
    ['achievements', '#/achievements', '#achError:not(.hidden)']
  ]) {
    await capture(theme + '_error_' + tab, {
      theme,
      tgId: STUDENT_TG,
      hash,
      waitFor,
      setup: async page => {
        await page.route('**/api/**', route => route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ ok: false, error: 'Ошибка сервера' }) }));
      }
    });
  }
}

await browser.close();
console.log('saved to', outDir);
