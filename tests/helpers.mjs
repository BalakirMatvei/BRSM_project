import crypto from 'node:crypto';

export const BOT_TOKEN = '123456:TEST_TOKEN';
export const STUDENT_TG = 900001;
export const ORGANIZER_TG = 900002;
export const NEW_USER_TG = 900003;
export const STUDENT_B_TG = 900006;
export const OTHER_ORGANIZER_TG = 900008;
export const BASE_URL = process.env.BASE_URL || 'http://127.0.0.1:8787';

export function generateInitData(options) {
  const opts = options || {};
  const tgId = opts.tgId;
  const token = opts.token || BOT_TOKEN;
  const now = Math.floor(Date.now() / 1000);
  const user = {
    id: tgId,
    first_name: opts.firstName || 'Тест',
    last_name: opts.lastName || '',
    username: opts.username || 'test_user'
  };
  const pairs = {
    auth_date: String(opts.authDate !== undefined ? opts.authDate : now),
    query_id: 'AAH' + String(tgId % 1000000),
    user: JSON.stringify(user)
  };
  if (opts.startParam) pairs.start_param = opts.startParam;
  const checkString = Object.keys(pairs).sort().map(key => key + '=' + pairs[key]).join('\n');
  const secret = crypto.createHmac('sha256', 'WebAppData').update(token).digest();
  const hash = crypto.createHmac('sha256', secret).update(checkString).digest('hex');
  pairs.hash = hash;
  return new URLSearchParams(pairs).toString();
}

export function telegramStubScript(options) {
  const opts = options || {};
  const initDataUnsafe = {
    user: {
      id: opts.tgId,
      first_name: opts.firstName || 'Тест',
      last_name: opts.lastName || '',
      username: opts.username || 'test_user'
    },
    start_param: opts.startParam || ''
  };
  return `(() => {
    const log = { haptics: [], openLinks: [], backButton: [], colors: [], writeAccess: [] };
    window.__TG_LOG = log;
    const backState = { visible: false, callback: null };
    window.__TG_BACK_STATE = backState;
    const colorScheme = ${JSON.stringify(opts.colorScheme || 'light')};
    window.Telegram = {
      WebApp: {
        initData: ${JSON.stringify(opts.initData || '')},
        initDataUnsafe: ${JSON.stringify(initDataUnsafe)},
        colorScheme: colorScheme,
        themeParams: {},
        version: '8.0',
        platform: 'ios',
        viewportHeight: 844,
        viewportStableHeight: 844,
        safeAreaInset: { top: 0, right: 0, bottom: 34, left: 0 },
        contentSafeAreaInset: { top: 0, right: 0, bottom: 0, left: 0 },
        isVersionAtLeast: function (v) { return parseFloat(v) <= 8.0; },
        ready: function () {},
        expand: function () {},
        close: function () {},
        onEvent: function (name, cb) { (window.__TG_EVENTS || (window.__TG_EVENTS = {}))[name] = cb; },
        offEvent: function (name) { if (window.__TG_EVENTS) delete window.__TG_EVENTS[name]; },
        showScanQrPopup: function (params) {
          log.scanPopups = log.scanPopups || [];
          log.scanPopups.push(params);
          window.__TG_SCAN_OPEN = true;
          setTimeout(function () {
            if (window.__TG_SCAN_OPEN && window.__TG_SCAN_RESULT && window.__TG_EVENTS && window.__TG_EVENTS.qrTextReceived) {
              window.__TG_EVENTS.qrTextReceived({ data: window.__TG_SCAN_RESULT });
            }
          }, 50);
          return true;
        },
        closeScanQrPopup: function () { window.__TG_SCAN_OPEN = false; log.scanClosed = (log.scanClosed || 0) + 1; },
        HapticFeedback: {
          impactOccurred: function (style) { log.haptics.push({ type: 'impact', arg: style }); },
          notificationOccurred: function (type) { log.haptics.push({ type: 'notification', arg: type }); },
          selectionChanged: function () { log.haptics.push({ type: 'selection' }); }
        },
        BackButton: {
          show: function () { backState.visible = true; log.backButton.push('show'); },
          hide: function () { backState.visible = false; log.backButton.push('hide'); },
          onClick: function (cb) { backState.callback = cb; log.backButton.push('onClick'); },
          offClick: function () {}
        },
        openLink: function (url) { log.openLinks.push(url); },
        openTelegramLink: function (url) { log.openLinks.push(url); },
        requestWriteAccess: function (cb) {
          log.writeAccess.push('called');
          setTimeout(function () { log.writeAccess.push('granted'); if (cb) cb(true); }, 0);
        },
        setHeaderColor: function (color) { log.colors.push({ method: 'setHeaderColor', value: color }); },
        setBackgroundColor: function (color) { log.colors.push({ method: 'setBackgroundColor', value: color }); },
        setBottomBarColor: function (color) { log.colors.push({ method: 'setBottomBarColor', value: color }); },
        CloudStorage: {
          getItem: function (key, cb) {
            let value = null;
            try { value = localStorage.getItem(key); } catch (e) {}
            setTimeout(function () { cb(null, value); }, 0);
          },
          setItem: function (key, value, cb) {
            try { localStorage.setItem(key, value); } catch (e) {}
            if (cb) setTimeout(function () { cb(null, true); }, 0);
          },
          removeItem: function (key, cb) {
            try { localStorage.removeItem(key); } catch (e) {}
            if (cb) setTimeout(function () { cb(null, true); }, 0);
          }
        },
        DeviceOrientation: { start: function () {}, stop: function () {} },
        MainButton: { show: function () {}, hide: function () {}, setText: function () {}, onClick: function () {} }
      }
    };
  })();`;
}

export async function installTelegramStub(page, options) {
  await page.route('https://telegram.org/js/telegram-web-app.js', route => route.fulfill({ status: 200, contentType: 'application/javascript', body: '' }));
  await page.addInitScript(telegramStubScript(options));
}

export function makePage(browser, options) {
  const opts = options || {};
  return browser.newContext({
    viewport: { width: opts.width || 390, height: opts.height || 844 },
    deviceScaleFactor: opts.deviceScaleFactor || 1,
    colorScheme: opts.colorScheme || 'light',
    locale: 'ru-RU',
    timezoneId: 'Europe/Minsk'
  }).then(async context => {
    const page = await context.newPage();
    await installTelegramStub(page, opts);
    return { context, page };
  });
}
