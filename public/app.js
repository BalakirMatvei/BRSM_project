(function () {
  'use strict';

  const tg = window.Telegram && window.Telegram.WebApp;
  if (tg) {
    try {
      tg.ready();
      tg.expand();
    } catch (err) {}
  }

  const startParam = (tg && tg.initDataUnsafe && tg.initDataUnsafe.start_param) || '';
  const queryParams = new URLSearchParams(location.search);
  const debugEnabled = queryParams.get('debug') === '1' || startParam === 'debug';

  const appEl = document.getElementById('app');
  const tabbar = document.getElementById('tabbar');
  const toastEl = document.getElementById('toast');
  const sheetOverlay = document.getElementById('sheet-overlay');
  const sheetRoot = document.getElementById('sheet-root');
  const debugRoot = document.getElementById('debug-root');

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const ICON_PIN = '<path d="M12 21s7-5.5 7-11a7 7 0 1 0-14 0c0 5.5 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/>';
  const ICON_CLOCK = '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>';
  const ICON_USERS = '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.4c2 .7 3.5 2.4 3.5 5.6"/>';
  const ICON_CHECK = '<path d="M5 12.5l4.5 4.5L19 7.5"/>';
  const ICON_X = '<path d="M6 6l12 12M18 6L6 18"/>';
  const ICON_BACK = '<path d="M15 6l-6 6 6 6"/>';
  const ICON_CALENDAR = '<rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>';
  const ICON_COPY = '<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>';
  const ICON_PLUS = '<path d="M12 5v14M5 12h14"/>';
  const ICON_DOTS = '<circle cx="12" cy="5" r="1.7" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.7" fill="currentColor" stroke="none"/><circle cx="12" cy="19" r="1.7" fill="currentColor" stroke="none"/>';
  const ICON_PERSON = '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/>';
  const ICON_TICKET = '<path d="M3 8.5a2 2 0 0 0 0 7V18a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1v-2.5a2 2 0 0 1 0-7V6a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1z"/><path d="M14.5 5.5v2M14.5 11v2M14.5 16.5v2"/>';
  const ICON_PHONE = '<path d="M5 4h3.6l1.9 4.7-2.3 1.4a11 11 0 0 0 5.7 5.7l1.4-2.3 4.7 1.9V19a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/>';
  const ICON_CARD = '<rect x="3" y="5" width="18" height="14" rx="3"/><circle cx="9" cy="12" r="2.2"/><path d="M13.5 10H18M13.5 14H18"/>';
  const ICON_LOCK = '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/><path d="M12 15v2"/>';
  const ICON_GROUP = '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.4c2 .7 3.5 2.4 3.5 5.6"/>';
  const ICON_STUDY = '<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11.5V16c0 1.5 3 3 6 3s6-1.5 6-3v-4.5"/>';
  const ICON_SHIELD = '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>';
  const ICON_CHAT = '<path d="M20.5 11.5a8.5 8.5 0 0 1-12.5 7.4L3.5 20l1.2-4.2A8.5 8.5 0 1 1 20.5 11.5z"/><path d="M8.5 11.5h7M8.5 8.5h4.5"/>';
  const EVENT_DIRECTIONS = {
    volunteer: 'Волонтёрство',
    dialogue: 'Диалог',
    quiz: 'Викторина',
    sport: 'Спорт',
    party: 'Вечеринка'
  };
  const BRIGADE_DIRECTIONS = {
    construction: 'Строительный',
    pedagogical: 'Педагогический',
    production: 'Производственный',
    agricultural: 'Сельскохозяйственный',
    ecological: 'Экологический',
    service: 'Сервисный',
    other: 'Другой'
  };
  const BRIGADE_STATUS_LABELS = {
    pending: 'На проверке',
    approved: 'Подтверждено',
    rejected: 'Отклонено'
  };
  const ICON_SUN = '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/>';
  const ICON_MOON = '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>';

  const debugState = {
    lastApi: null,
    api: [],
    haptics: [],
    openLinks: [],
    backButton: []
  };

  function recordDebug(list, entry) {
    if (!debugEnabled) return;
    list.push(Object.assign({ t: Date.now() }, entry));
    if (list.length > 60) list.shift();
  }

  if (debugEnabled) {
    const script = document.createElement('script');
    script.src = 'debug.js';
    script.onload = () => {
      if (window.BRSM_DEBUG && typeof window.BRSM_DEBUG.init === 'function') {
        window.BRSM_DEBUG.init({
          root: debugRoot,
          state: debugState,
          tg: tg,
          getAuth: () => ({
            hasInitData: !!((tg && tg.initData) || ''),
            userId: tg && tg.initDataUnsafe && tg.initDataUnsafe.user ? tg.initDataUnsafe.user.id : null,
            hasToken: !!token,
            startParam: startParam || ''
          })
        });
      }
    };
    document.head.appendChild(script);
  }

  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function makeSvg(markup, cls) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    if (cls) svg.setAttribute('class', cls);
    svg.innerHTML = markup;
    return svg;
  }

  function haptic(kind, style) {
    if (kind === 'success' || kind === 'error' || kind === 'warning') {
      recordDebug(debugState.haptics, { call: 'notificationOccurred', arg: kind });
      try {
        if (tg && tg.HapticFeedback) tg.HapticFeedback.notificationOccurred(kind);
      } catch (err) {}
      return;
    }
    const impact = style || 'light';
    recordDebug(debugState.haptics, { call: 'impactOccurred', arg: impact });
    try {
      if (tg && tg.HapticFeedback) tg.HapticFeedback.impactOccurred(impact);
    } catch (err) {}
  }

  const THEME_KEY = 'brsm_theme';
  const THEME_COLORS = {
    light: { header: '#eef0f6', background: '#eef0f6', bottom: '#ffffff' },
    dark: { header: '#070b16', background: '#070b16', bottom: '#121931' }
  };

  function normalizeTheme(value) {
    return value === 'light' || value === 'dark' ? value : '';
  }

  function prefersReducedMotion() {
    try {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch (err) {
      return false;
    }
  }

  function readLocalTheme() {
    try {
      return normalizeTheme(localStorage.getItem(THEME_KEY));
    } catch (err) {
      return '';
    }
  }

  function writeLocalTheme(value) {
    try {
      localStorage.setItem(THEME_KEY, value);
    } catch (err) {}
  }

  function cloudStorageAvailable() {
    if (!tg || !tg.CloudStorage) return false;
    try {
      if (tg.isVersionAtLeast && !tg.isVersionAtLeast('6.9')) return false;
    } catch (err) {
      return false;
    }
    return typeof tg.CloudStorage.getItem === 'function' && typeof tg.CloudStorage.setItem === 'function';
  }

  function telegramTheme() {
    if (tg && (tg.colorScheme === 'dark' || tg.colorScheme === 'light')) return tg.colorScheme;
    try {
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    } catch (err) {
      return 'light';
    }
  }

  let currentTheme = normalizeTheme(document.documentElement.dataset.theme) || telegramTheme();
  let themeLocked = !!readLocalTheme();
  let userToggledTheme = false;
  let themeAnimTimer = null;

  function updateThemeButtonLabel() {
    const button = document.getElementById('themeToggle');
    if (!button) return;
    button.setAttribute('aria-label', currentTheme === 'dark' ? 'Включить светлую тему' : 'Включить тёмную тему');
  }

  function beginThemeAnimation() {
    if (prefersReducedMotion()) return;
    const root = document.documentElement;
    root.classList.add('theme-animating');
    clearTimeout(themeAnimTimer);
    themeAnimTimer = setTimeout(() => root.classList.remove('theme-animating'), 300);
  }

  function applyTheme(themeName, options) {
    const value = themeName === 'dark' ? 'dark' : 'light';
    const opts = options || {};
    if (opts.animate) beginThemeAnimation();
    currentTheme = value;
    document.documentElement.dataset.theme = value;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', THEME_COLORS[value].background);
    if (tg) {
      try {
        if (typeof tg.setHeaderColor === 'function') tg.setHeaderColor(THEME_COLORS[value].header);
      } catch (err) {}
      try {
        if (typeof tg.setBackgroundColor === 'function') tg.setBackgroundColor(THEME_COLORS[value].background);
      } catch (err) {}
      try {
        if (typeof tg.setBottomBarColor === 'function') tg.setBottomBarColor(THEME_COLORS[value].bottom);
      } catch (err) {}
    }
    updateThemeButtonLabel();
  }

  function writeCloudTheme(value) {
    if (!cloudStorageAvailable()) return;
    try {
      tg.CloudStorage.setItem(THEME_KEY, value, () => {});
    } catch (err) {}
  }

  function toggleTheme(originButton) {
    const next = currentTheme === 'dark' ? 'light' : 'dark';
    userToggledTheme = true;
    themeLocked = true;
    writeLocalTheme(next);
    writeCloudTheme(next);
    const reduced = prefersReducedMotion();
    if (!reduced && typeof document.startViewTransition === 'function' && originButton) {
      const rect = originButton.getBoundingClientRect();
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      const radius = Math.ceil(Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y)));
      const root = document.documentElement;
      try {
        const transition = document.startViewTransition(() => {
          applyTheme(next, { animate: true });
        });
        if (transition && transition.ready) {
          transition.ready.then(() => {
            if (typeof root.animate !== 'function') return;
            root.animate({
              clipPath: ['circle(0px at ' + x + 'px ' + y + 'px)', 'circle(' + radius + 'px at ' + x + 'px ' + y + 'px)']
            }, {
              duration: 300,
              easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)',
              pseudoElement: '::view-transition-new(root)'
            });
          }).catch(() => {});
        }
        if (transition && transition.finished && typeof transition.finished.catch === 'function') transition.finished.catch(() => {});
        return;
      } catch (err) {}
    }
    applyTheme(next, { animate: !reduced });
  }

  function syncThemeFromCloud() {
    if (!cloudStorageAvailable()) return;
    try {
      tg.CloudStorage.getItem(THEME_KEY, (err, value) => {
        if (userToggledTheme) return;
        if (err) {
          const local = readLocalTheme();
          if (local) writeCloudTheme(local);
          return;
        }
        const stored = normalizeTheme(value);
        if (stored) {
          themeLocked = true;
          writeLocalTheme(stored);
          if (stored !== currentTheme) applyTheme(stored);
          return;
        }
        const local = readLocalTheme();
        if (local) writeCloudTheme(local);
      });
    } catch (err) {}
  }

  applyTheme(currentTheme);
  syncThemeFromCloud();
  if (tg && typeof tg.onEvent === 'function') {
    tg.onEvent('themeChanged', () => {
      if (themeLocked || userToggledTheme) return;
      applyTheme(telegramTheme());
    });
  }

  const SUPPORT_CONFIG = Object.assign({
    SUPPORT_USERNAME: 'brsm_grsu',
    APP_VERSION: '1.0.0',
    SUPPORT_REPLY_HINT: ''
  }, window.BRSM_CONFIG || {});
  const SUPPORT_USERNAME = String(SUPPORT_CONFIG.SUPPORT_USERNAME || 'brsm_grsu').replace(/^@+/, '').replace(/[^A-Za-z0-9_]/g, '') || 'brsm_grsu';
  const APP_VERSION = String(SUPPORT_CONFIG.APP_VERSION || '1.0.0');
  const SUPPORT_REPLY_HINT = String(SUPPORT_CONFIG.SUPPORT_REPLY_HINT || '');
  const SUPPORT_FAQ = Array.isArray(window.BRSM_SUPPORT_FAQ)
    ? window.BRSM_SUPPORT_FAQ.filter(item => item && typeof item.q === 'string' && typeof item.a === 'string')
    : [];
  const SUPPORT_SCREENS = {
    cabinet: 'Кабинет',
    events: 'Мероприятия',
    event: 'Карточка мероприятия',
    achievements: 'Достижения',
    register: 'Регистрация',
    login: 'Вход',
    qr: 'QR-код',
    scanner: 'Сканер',
    admin: 'Админ-панель',
    brigades: 'Студенческие отряды',
    points: 'Баллы активности',
    promo: 'Промокод',
    app: 'Приложение'
  };
  const SUPPORT_TYPES = {
    bug: { label: 'Ошибка', hint: 'Что произошло, что вы ожидали увидеть и что делали перед этим?' },
    idea: { label: 'Предложение', hint: 'Что стоит добавить или улучшить и зачем?' },
    question: { label: 'Вопрос', hint: 'О чём хотите спросить?' }
  };
  const SUPPORT_MIN = 10;
  const SUPPORT_MAX = 1500;
  const SUPPORT_DRAFT_KEY = 'brsm_support_draft';
  let supportDraftMemory = null;

  function supportCodeValid(value) {
    return /^[A-Z0-9_]{1,24}$/.test(String(value || ''));
  }

  function supportUrl(options) {
    const opts = options || {};
    const parts = ['type=' + encodeURIComponent(SUPPORT_TYPES[opts.type] ? opts.type : 'bug')];
    if (opts.screen && SUPPORT_SCREENS[opts.screen]) parts.push('screen=' + encodeURIComponent(opts.screen));
    if (opts.code && supportCodeValid(opts.code)) parts.push('code=' + encodeURIComponent(String(opts.code)));
    return '#/support/new?' + parts.join('&');
  }

  function supportErrorCode(err) {
    if (typeof err === 'string') return supportCodeValid(err) ? err : '';
    const status = err && Number(err.status);
    if (Number.isInteger(status) && status >= 400 && status <= 599) return 'HTTP_' + status;
    return 'NO_CONNECTION';
  }

  function setSupportErrorLink(container, id, screen, err) {
    const link = container && container.querySelector('#' + id);
    if (link) link.setAttribute('href', supportUrl({ type: 'bug', screen: screen, code: supportErrorCode(err) }));
  }

  function loadSupportDraft() {
    if (supportDraftMemory) return supportDraftMemory;
    const draft = { text: '', type: 'bug', attachDevice: true, includeProfile: false };
    let raw = null;
    try {
      raw = localStorage.getItem(SUPPORT_DRAFT_KEY);
    } catch (err) {}
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          if (typeof parsed.text === 'string') draft.text = parsed.text.slice(0, SUPPORT_MAX);
          if (SUPPORT_TYPES[parsed.type]) draft.type = parsed.type;
          if (typeof parsed.attachDevice === 'boolean') draft.attachDevice = parsed.attachDevice;
          if (typeof parsed.includeProfile === 'boolean') draft.includeProfile = parsed.includeProfile;
        }
      } catch (err) {}
    }
    supportDraftMemory = draft;
    return draft;
  }

  function saveSupportDraft(updates) {
    const draft = loadSupportDraft();
    Object.assign(draft, updates);
    try {
      localStorage.setItem(SUPPORT_DRAFT_KEY, JSON.stringify(draft));
    } catch (err) {}
  }

  async function copyToClipboard(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch (err) {}
    }
    try {
      const area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      const ok = document.execCommand('copy');
      area.remove();
      return ok;
    } catch (err) {
      return false;
    }
  }

  function openTelegramChat(url) {
    recordDebug(debugState.openLinks, { url });
    if (tg && typeof tg.openTelegramLink === 'function') {
      try {
        tg.openTelegramLink(url);
        return true;
      } catch (err) {}
    }
    if (tg && typeof tg.openLink === 'function') {
      try {
        tg.openLink(url);
        return true;
      } catch (err) {}
    }
    try {
      window.open(url, '_blank', 'noopener');
    } catch (err) {}
    return true;
  }

  function collectSupportDevice() {
    let lang = 'неизвестно';
    try {
      lang = String(navigator.language || document.documentElement.lang || 'неизвестно').slice(0, 16);
    } catch (err) {}
    let viewport = 'неизвестно';
    try {
      viewport = window.innerWidth + '×' + window.innerHeight;
    } catch (err) {}
    return {
      platform: tg && tg.platform ? String(tg.platform).slice(0, 24) : 'неизвестно',
      tgVersion: tg && tg.version ? String(tg.version).slice(0, 16) : 'неизвестно',
      lang: lang,
      viewport: viewport,
      theme: currentTheme
    };
  }

  function cleanProfileValue(value) {
    return String(value == null ? '' : value).replace(/\s+/g, ' ').trim().slice(0, 120);
  }

  function buildSupportMessage(state) {
    const type = SUPPORT_TYPES[state.type] ? state.type : 'bug';
    const lines = [];
    lines.push('Обращение в поддержку БРСМ');
    lines.push('Тип: ' + SUPPORT_TYPES[type].label);
    lines.push('');
    lines.push('Текст обращения:');
    lines.push(String(state.text || '').trim());
    if (state.attachDevice) {
      const device = collectSupportDevice();
      lines.push('');
      lines.push('Сведения об устройстве:');
      lines.push('Версия приложения: ' + APP_VERSION);
      lines.push('Платформа: ' + device.platform);
      lines.push('Версия Telegram: ' + device.tgVersion);
      lines.push('Язык: ' + device.lang);
      lines.push('Тема: ' + (device.theme === 'dark' ? 'Тёмная' : 'Светлая'));
      lines.push('Экран: ' + device.viewport);
      if (state.context && state.context.screen && SUPPORT_SCREENS[state.context.screen]) {
        lines.push('Экран приложения: ' + SUPPORT_SCREENS[state.context.screen]);
      }
      if (state.context && state.context.code && supportCodeValid(state.context.code)) {
        lines.push('Код ошибки: ' + state.context.code);
      }
    }
    if (state.includeProfile && state.profile) {
      lines.push('');
      lines.push('Данные профиля:');
      lines.push('ФИО: ' + (cleanProfileValue(state.profile.full_name) || '—'));
      lines.push('Группа: ' + (cleanProfileValue(state.profile.group_name) || '—'));
      lines.push('Номер билета: ' + (cleanProfileValue(state.profile.brsm_ticket) || '—'));
    }
    return lines.join('\n');
  }

  const initData = (tg && tg.initData) || '';
  function getStoredToken() {
    try {
      return localStorage.getItem('brsm_token') || '';
    } catch (err) {
      return '';
    }
  }
  let token = getStoredToken();
  let authHeader = token ? 'Bearer ' + token : (initData ? 'tma ' + initData : '');

  function authHeaders() {
    if (!authHeader) return {};
    if (authHeader.startsWith('Bearer ')) return { Authorization: authHeader };
    if (authHeader.startsWith('tma ')) return { 'X-Init-Data': authHeader.slice(4) };
    return { 'X-Init-Data': authHeader };
  }

  function setToken(next) {
    token = next || '';
    try {
      if (token) localStorage.setItem('brsm_token', token);
      else localStorage.removeItem('brsm_token');
    } catch (err) {}
    authHeader = token ? 'Bearer ' + token : (initData ? 'tma ' + initData : '');
  }

  function resetTokenToInitData() {
    token = '';
    try {
      localStorage.removeItem('brsm_token');
    } catch (err) {}
    authHeader = initData ? 'tma ' + initData : '';
  }

  async function api(path, options) {
    const opts = options || {};
    const method = (opts.method || 'GET').toUpperCase();
    const send = () => fetch(path, Object.assign({}, opts, {
      headers: Object.assign({}, opts.headers || {}, authHeaders())
    }));
    let response = await send();
    if (response.status === 401 && token && initData) {
      resetTokenToInitData();
      response = await send();
    }
    if (response.status === 401) {
      try {
        const data = await response.clone().json();
        if (data && data.code === 'init_data_expired') {
          showToast(data.error || 'Сессия Telegram истекла. Откройте приложение заново через бота', true);
        }
      } catch (err) {}
    }
    if (debugEnabled) {
      const entry = { method, path, status: response.status };
      debugState.lastApi = Object.assign({ t: Date.now() }, entry);
      recordDebug(debugState.api, entry);
    }
    return response;
  }

  async function apiJson(path, options) {
    const response = await api(path, options);
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(data.error || 'Не удалось выполнить запрос');
      error.status = response.status;
      error.data = data;
      throw error;
    }
    return data;
  }

  const CACHE_TTL = 30000;
  const cache = new Map();
  function cacheGet(key) {
    return cache.get(key) || null;
  }
  function cacheSet(key, data) {
    cache.set(key, { data, ts: Date.now() });
  }
  function invalidateCache(prefix) {
    for (const key of Array.from(cache.keys())) {
      if (key.startsWith(prefix)) cache.delete(key);
    }
  }
  function isCacheFresh(item) {
    return !!item && Date.now() - item.ts < CACHE_TTL;
  }

  let toastTimer = null;
  function showToast(text, isError) {
    toastEl.textContent = text;
    toastEl.classList.toggle('error', !!isError);
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2600);
  }

  function setLoading(btn, loading) {
    if (!btn) return;
    if (loading) {
      if (!btn.querySelector(':scope > .btn-spinner')) {
        const sp = document.createElement('span');
        sp.className = 'btn-spinner';
        sp.setAttribute('aria-hidden', 'true');
        sp.innerHTML = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2.6" opacity=".25"/><path d="M21 12a9 9 0 0 0-9-9" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>';
        btn.appendChild(sp);
      }
      if (!btn.classList.contains('is-loading')) {
        btn.dataset.prevDisabled = btn.disabled ? '1' : '0';
        btn.dataset.prevAriaDisabled = btn.getAttribute('aria-disabled') === 'true' ? '1' : '0';
      }
      btn.classList.add('is-loading');
      btn.setAttribute('aria-busy', 'true');
      btn.setAttribute('aria-disabled', 'true');
      if ('disabled' in btn) btn.disabled = true;
    } else {
      btn.classList.remove('is-loading');
      btn.removeAttribute('aria-busy');
      const prev = btn.dataset.prevDisabled;
      const prevAria = btn.dataset.prevAriaDisabled;
      if ('disabled' in btn && prev !== undefined) btn.disabled = prev === '1';
      if (prevAria === '1') btn.setAttribute('aria-disabled', 'true');
      else btn.removeAttribute('aria-disabled');
      delete btn.dataset.prevDisabled;
      delete btn.dataset.prevAriaDisabled;
    }
  }

  function flashSuccess(btn, label, duration) {
    if (!btn) return Promise.resolve();
    const original = Array.from(btn.childNodes);
    const clones = original.map(node => node.cloneNode(true));
    const prevDisabled = btn.disabled;
    const prevAria = btn.getAttribute('aria-disabled');
    btn.classList.remove('is-loading');
    btn.removeAttribute('aria-busy');
    const width = btn.getBoundingClientRect().width;
    if (width) btn.style.minWidth = width + 'px';
    btn.classList.add('is-success');
    if ('disabled' in btn) btn.disabled = true;
    btn.setAttribute('aria-disabled', 'true');
    btn.textContent = '';
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.innerHTML = ICON_CHECK;
    const text = el('span', '', label || 'Готово');
    btn.appendChild(svg);
    btn.appendChild(text);
    haptic('success');
    return new Promise(resolve => {
      setTimeout(() => {
        btn.classList.remove('is-success');
        btn.textContent = '';
        clones.forEach(node => btn.appendChild(node));
        btn.style.minWidth = '';
        if ('disabled' in btn) btn.disabled = prevDisabled;
        if (prevAria === null) btn.removeAttribute('aria-disabled');
        else btn.setAttribute('aria-disabled', prevAria);
        resolve();
      }, duration || 1500);
    });
  }

  const openSheets = [];
  function openSheet(sheet) {
    if (!sheet.parentNode) sheetRoot.appendChild(sheet);
    if (sheet.classList.contains('show')) return;
    openSheets.push(sheet);
    sheetOverlay.classList.add('show');
    requestAnimationFrame(() => sheet.classList.add('show'));
  }
  function closeSheet(sheet) {
    const idx = openSheets.lastIndexOf(sheet);
    if (idx >= 0) openSheets.splice(idx, 1);
    if (typeof sheet._onDismiss === 'function') sheet._onDismiss();
    sheet.classList.remove('show');
    if (!openSheets.length) sheetOverlay.classList.remove('show');
    setTimeout(() => {
      if (!sheet.classList.contains('show') && sheet.parentNode) sheet.parentNode.removeChild(sheet);
    }, 320);
  }
  function closeTopSheet() {
    const sheet = openSheets[openSheets.length - 1];
    if (sheet) closeSheet(sheet);
  }
  function clearSheets() {
    const list = openSheets.splice(0);
    list.forEach(sheet => {
      sheet.classList.remove('show');
      if (sheet.parentNode) sheet.parentNode.removeChild(sheet);
    });
    sheetOverlay.classList.remove('show');
    Array.from(sheetRoot.children).forEach(node => node.remove());
  }
  sheetOverlay.addEventListener('click', closeTopSheet);
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && openSheets.length) closeTopSheet();
  });

  function sheetHeader(title, id) {
    const head = el('div', 'sheet-head');
    const h2 = el('h2', '', title);
    if (id) h2.id = id;
    const close = el('button', 'btn-icon sheet-close');
    close.type = 'button';
    close.setAttribute('aria-label', 'Закрыть');
    close.appendChild(makeSvg(ICON_X));
    close.addEventListener('click', closeTopSheet);
    head.appendChild(h2);
    head.appendChild(close);
    return head;
  }

  function openConfirm(options) {
    return new Promise(resolve => {
      const sheet = el('div', 'sheet');
      sheet.setAttribute('role', 'dialog');
      sheet.setAttribute('aria-modal', 'true');
      const grab = el('div', 'grab');
      const title = el('h2', '', options.title || 'Подтвердите действие');
      const text = el('p', 'sheet-sub', options.text || '');
      const actions = el('div', 'sheet-actions');
      const okBtn = el('button', 'btn ' + (options.danger === false ? 'btn-primary' : 'btn-danger'), options.okLabel || 'Подтвердить');
      okBtn.type = 'button';
      const cancelBtn = el('button', 'btn btn-secondary', options.cancelLabel || 'Отмена');
      cancelBtn.type = 'button';
      let settled = false;
      const finish = value => {
        if (settled) return;
        settled = true;
        closeSheet(sheet);
        resolve(value);
      };
      sheet._onDismiss = () => {
        if (!settled) {
          settled = true;
          resolve(false);
        }
      };
      okBtn.addEventListener('click', () => finish(true));
      cancelBtn.addEventListener('click', () => finish(false));
      actions.appendChild(okBtn);
      actions.appendChild(cancelBtn);
      sheet.appendChild(grab);
      sheet.appendChild(title);
      sheet.appendChild(text);
      sheet.appendChild(actions);
      openSheet(sheet);
    });
  }

  document.addEventListener('pointerdown', e => {
    const target = e.target;
    if (!target || !target.closest) return;
    const node = target.closest('button, a.btn, a.event-open, a.menu-card, .menu-card, a.tabbar-item, .chip, .medal-open, .medal-menu-btn, .medal-opt, .segmented button');
    if (!node) return;
    if (node.disabled || node.getAttribute('aria-disabled') === 'true' || node.classList.contains('is-loading')) return;
    haptic('impact', 'light');
  }, { passive: true });

  const ACHIEVEMENTS = [
    { id: 'first', title: 'Первый шаг', desc: 'Посетите своё первое мероприятие БРСМ.', stat: 'attended', need: 1, tier: 'bronze', icon: 'star' },
    { id: 'five', title: 'Активист', desc: 'Посетите 5 мероприятий.', stat: 'attended', need: 5, tier: 'silver', icon: 'num' },
    { id: 'ten', title: 'Десятка', desc: 'Посетите 10 мероприятий.', stat: 'attended', need: 10, tier: 'gold', icon: 'num' },
    { id: 'vet', title: 'Ветеран', desc: 'Посетите 25 мероприятий.', stat: 'attended', need: 25, tier: 'ruby', icon: 'num' },
    { id: 'streak', title: 'В огне', desc: 'Придите на 3 мероприятия подряд, не пропустив ни одного.', stat: 'streak', need: 3, tier: 'silver', icon: 'flame' },
    { id: 'vol', title: 'Волонтёр', desc: 'Поучаствуйте в 3 волонтёрских акциях.', stat: 'volunteer', need: 3, tier: 'emerald', icon: 'heart' },
    { id: 'team', title: 'Команда', desc: 'Приведите на мероприятия 3 друзей из своей группы.', stat: 'invited', need: 3, tier: 'bronze', icon: 'team' },
    { id: 'flag', title: 'Знаменосец', desc: 'Посетите 50 мероприятий. Так держать!', stat: 'attended', need: 50, tier: 'ruby', icon: 'flag' },
    { id: 'disco', title: 'Звезда дискотеки', desc: 'Посетите вечеринку БРСМ.', stat: 'party', need: 1, tier: 'gold', icon: 'disco' },
    { id: 'disco_legend', title: 'Диско-легенда', desc: 'Посетите 3 вечеринки БРСМ.', stat: 'party', need: 3, tier: 'ruby', icon: 'discoball' },
    { id: 'sport', title: 'Спортивный дух', desc: 'Посетите спортивное мероприятие БРСМ.', stat: 'sport', need: 1, tier: 'silver', icon: 'dumbbell' },
    { id: 'lucky', title: 'Счастливый билет', desc: 'Посетите мероприятие в свой день рождения.', stat: 'birthday', need: 1, tier: 'gold', icon: 'ticket' },
    { id: 'everywhere', title: 'Везде успел', desc: 'Посетите мероприятия трёх разных направлений за один месяц.', stat: 'directions', need: 3, tier: 'ruby', icon: 'compass' },
    { id: 'fighter', title: 'Боец', desc: 'Отработайте один студенческий отряд.', stat: 'brigades', need: 1, tier: 'bronze', icon: 'helmet' },
    { id: 'commander', title: 'Будущий командир', desc: 'Отработайте три студенческих отряда.', stat: 'brigades', need: 3, tier: 'gold', icon: 'chevrons' },
    { id: 'pride', title: 'Гордость движения', desc: 'Отработайте 36 календарных дней в студенческих отрядах.', stat: 'brigade_days', need: 36, tier: 'ruby', icon: 'num' }
  ];

  const TIERS = {
    bronze: { rim: ['#f7c59a', '#a8643a', '#e8aa7a'], face: ['#d4905c', '#8f5530'], orn: '#7a4220', ink: '#4f280f' },
    silver: { rim: ['#ffffff', '#9aa4b5', '#e3e8f1'], face: ['#d7dde8', '#8e98aa'], orn: '#6b7587', ink: '#313a4c' },
    gold: { rim: ['#fff0b0', '#c8921c', '#fdd868'], face: ['#f6cb5a', '#b98414'], orn: '#8a600b', ink: '#5e3d03' },
    ruby: { rim: ['#ffe9a8', '#c8921c', '#fdd868'], face: ['#ee464a', '#870d16'], orn: '#b0791c', ink: '#ffe39a' },
    emerald: { rim: ['#ffe9a8', '#c8921c', '#fdd868'], face: ['#31bb89', '#0a5738'], orn: '#b0791c', ink: '#ffe39a' }
  };

  function initMedalDefs() {
    if (document.getElementById('medal-defs')) return;
    const holder = document.createElementNS(SVG_NS, 'svg');
    holder.setAttribute('width', '0');
    holder.setAttribute('height', '0');
    holder.setAttribute('aria-hidden', 'true');
    holder.style.position = 'absolute';
    const defs = document.createElementNS(SVG_NS, 'defs');
    defs.id = 'medal-defs';
    defs.innerHTML = Object.keys(TIERS).map(k => {
      const t = TIERS[k];
      return '<linearGradient id="rim-' + k + '" x1="0" y1="0" x2="1" y2="1">' +
        '<stop offset="0" stop-color="' + t.rim[0] + '"/><stop offset=".5" stop-color="' + t.rim[1] + '"/><stop offset="1" stop-color="' + t.rim[2] + '"/></linearGradient>' +
        '<linearGradient id="face-' + k + '" x1="0" y1="0" x2="0.4" y2="1">' +
        '<stop offset="0" stop-color="' + t.face[0] + '"/><stop offset="1" stop-color="' + t.face[1] + '"/></linearGradient>';
    }).join('') +
      '<linearGradient id="rb-red" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ee464a"/><stop offset="1" stop-color="#a8141b"/></linearGradient>' +
      '<linearGradient id="rb-green" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2fb887"/><stop offset="1" stop-color="#0b6a45"/></linearGradient>';
    holder.appendChild(defs);
    document.body.appendChild(holder);
  }
  initMedalDefs();

  function starPoints(cx, cy, ro, ri) {
    const pts = [];
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 5;
      const r = i % 2 === 0 ? ro : ri;
      pts.push((cx + r * Math.cos(a)).toFixed(1) + ',' + (cy + r * Math.sin(a)).toFixed(1));
    }
    return pts.join(' ');
  }

  function iconSVG(a, t) {
    const ink = t.ink;
    if (a.icon === 'num') {
      const s = String(a.need);
      const size = s.length > 2 ? 22 : (s.length > 1 ? 29 : 34);
      const y = 86 + size * 0.36;
      return '<text x="60" y="' + (y + 1.2).toFixed(1) + '" text-anchor="middle" font-family="Onest,system-ui,sans-serif" font-weight="800" font-size="' + size + '" fill="#fff" opacity=".32">' + s + '</text>' +
        '<text x="60" y="' + y.toFixed(1) + '" text-anchor="middle" font-family="Onest,system-ui,sans-serif" font-weight="800" font-size="' + size + '" fill="' + ink + '">' + s + '</text>';
    }
    const g = (inner, extra) => '<g transform="translate(60 86)' + (extra || '') + '" fill="' + ink + '">' + inner + '</g>';
    if (a.icon === 'star') {
      return '<polygon points="' + starPoints(60, 87, 21, 8.8) + '" fill="#fff" opacity=".32" transform="translate(0 1.2)"/>' +
        '<polygon points="' + starPoints(60, 87, 21, 8.8) + '" fill="' + ink + '"/>';
    }
    if (a.icon === 'flame') {
      return g('<path d="M0 -25 C5 -15 17 -7 17 7 C17 18 9 25 0 25 C-9 25 -17 18 -17 7 C-17 -1 -11 -5 -9 -13 C-5 -9 -3 -7 -1 -3 C3 -11 1 -18 0 -25Z"/>' +
        '<path d="M0 4 C4 9 9 12 9 17 C9 21 5 24 0 24 C-5 24 -9 21 -9 17 C-9 12 -4 9 0 4Z" fill="#fff" opacity=".4"/>');
    }
    if (a.icon === 'heart') {
      return g('<path d="M0 21 C-27 3 -21 -18 -8 -16 C-3 -15 0 -11 0 -8 C0 -11 3 -15 8 -16 C21 -18 27 3 0 21Z"/>');
    }
    if (a.icon === 'flag') {
      return g('<rect x="-13" y="-23" width="3.4" height="46" rx="1.7"/>' +
        '<path d="M-9.6 -22 C1 -28 7 -15 19 -21 V3 C7 9 1 -4 -9.6 2Z"/>');
    }
    if (a.icon === 'team') {
      return g('<circle cx="-15" cy="-6" r="5.5"/><circle cx="15" cy="-6" r="5.5"/><circle cx="0" cy="-10" r="7"/>' +
        '<path d="M-26 20 a11 13 0 0 1 22 0Z"/><path d="M4 20 a11 13 0 0 1 22 0Z"/><path d="M-13 20 a13 16 0 0 1 26 0Z"/>');
    }
    if (a.icon === 'disco') {
      return g('<polygon points="' + starPoints(0, 2, 20, 8.4) + '"/>' +
        '<path d="M-24 -16 l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2z" opacity=".85"/>' +
        '<path d="M25 -14 l1.6 4 4 1.6 -4 1.6 -1.6 4 -1.6 -4 -4 -1.6 4 -1.6z" opacity=".85"/>' +
        '<path d="M22 17 l1.3 3.2 3.2 1.3 -3.2 1.3 -1.3 3.2 -1.3 -3.2 -3.2 -1.3 3.2 -1.3z" opacity=".7"/>');
    }
    if (a.icon === 'dumbbell') {
      return g('<g transform="rotate(-20)">' +
        '<rect x="-5" y="-3" width="10" height="6" rx="2"/>' +
        '<rect x="-22" y="-12" width="7" height="24" rx="3"/>' +
        '<rect x="-15" y="-10" width="5" height="20" rx="2"/>' +
        '<rect x="15" y="-12" width="7" height="24" rx="3"/>' +
        '<rect x="10" y="-10" width="5" height="20" rx="2"/>' +
        '</g>' +
        '<path d="M-22 19 l1.4 3.4 3.4 1.4 -3.4 1.4 -1.4 3.4 -1.4 -3.4 -3.4 -1.4 3.4 -1.4z" opacity=".85"/>');
    }
    if (a.icon === 'helmet') {
      return g('<path d="M-20 4 C-20 -10 -12 -19 0 -19 C12 -19 20 -10 20 4 Z"/>' +
        '<rect x="-3.5" y="-24" width="7" height="9" rx="3"/>' +
        '<rect x="-26" y="2" width="52" height="7" rx="3.5"/>' +
        '<path d="M-6 -13 C-2 -16 2 -16 6 -13" stroke="#fff" stroke-width="2" stroke-linecap="round" fill="none" opacity=".45"/>');
    }
    if (a.icon === 'chevrons') {
      return g('<path d="M-18 -14 L0 -26 L18 -14 L18 -5 L0 -17 L-18 -5 Z"/>' +
        '<path d="M-18 0 L0 -12 L18 0 L18 9 L0 -3 L-18 9 Z"/>' +
        '<path d="M-18 14 L0 2 L18 14 L18 23 L0 11 L-18 23 Z"/>');
    }
    if (a.icon === 'ticket') {
      return g('<path d="M-25 -14 H25 V-5 a5 5 0 0 0 0 10 V14 H-25 V5 a5 5 0 0 0 0 -10 Z"/>' +
        '<path d="M-8 -14 V14" stroke="#fff" stroke-width="2" stroke-dasharray="3 3" opacity=".55"/>' +
        '<polygon points="' + starPoints(9, 0, 10, 4.2) + '" fill="#fff" opacity=".55"/>');
    }
    if (a.icon === 'compass') {
      return g('<circle cx="0" cy="0" r="20" fill="none" stroke="' + ink + '" stroke-width="3.4"/>' +
        '<path d="M12 -13 L3 3 L-12 13 L-3 -3 Z"/>' +
        '<path d="M12 -13 L3 3 L0 0 Z" fill="#fff" opacity=".5"/>' +
        '<circle cx="0" cy="0" r="2.6" fill="' + ink + '"/>');
    }
    if (a.icon === 'discoball') {
      return g('<rect x="-1.3" y="-30" width="2.6" height="13" rx="1.3"/>' +
        '<rect x="-5" y="-19" width="10" height="4" rx="1.5"/>' +
        '<circle cx="0" cy="2" r="19"/>' +
        '<circle cx="0" cy="2" r="13" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="1.2"/>' +
        '<g fill="#fff" opacity=".55">' +
        '<rect x="-3.5" y="-13" width="6.5" height="5" rx="1"/>' +
        '<rect x="4.5" y="-9" width="5" height="5" rx="1"/>' +
        '<rect x="-11" y="-5" width="5.5" height="5" rx="1"/>' +
        '<rect x="-2" y="-1" width="6" height="5" rx="1"/>' +
        '<rect x="-8" y="6" width="5" height="5" rx="1"/>' +
        '<rect x="1.5" y="9" width="5" height="5" rx="1"/>' +
        '<rect x="7" y="2" width="5" height="5" rx="1"/>' +
        '</g>');
    }
    return '';
  }

  function medalSVG(a) {
    const t = TIERS[a.tier];
    let diamonds = '';
    for (let i = 0; i < 20; i++) {
      diamonds += '<rect x="-2.3" y="-2.3" width="4.6" height="4.6" rx=".6" fill="' + t.orn + '" opacity=".85" transform="translate(60 86) rotate(' + (i * 18) + ') translate(0 -39) rotate(45)"/>';
    }
    return '<svg viewBox="0 0 120 134" role="img" aria-label="' + a.title + '">' +
      '<polygon points="30,0 52,0 74,66 52,66" fill="url(#rb-red)"/>' +
      '<polygon points="90,0 68,0 46,66 68,66" fill="url(#rb-green)"/>' +
      '<polygon points="30,0 52,0 52.6,2.4 30.6,2.4" fill="#000" opacity=".18"/>' +
      '<polygon points="90,0 68,0 67.4,2.4 89.4,2.4" fill="#000" opacity=".18"/>' +
      '<circle cx="60" cy="86" r="45" fill="#000" opacity=".16"/>' +
      '<circle cx="60" cy="86" r="44" fill="url(#rim-' + a.tier + ')"/>' +
      '<circle cx="60" cy="86" r="44" fill="none" stroke="#000" stroke-opacity=".22" stroke-width="1"/>' +
      diamonds +
      '<circle cx="60" cy="86" r="33.5" fill="url(#face-' + a.tier + ')"/>' +
      '<circle cx="60" cy="86" r="33.5" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="1.4"/>' +
      '<circle cx="60" cy="86" r="30" fill="none" stroke="#000" stroke-opacity=".16" stroke-width="1"/>' +
      '<path d="M32 78 A29 29 0 0 1 66 57.6 A40 40 0 0 0 32 78Z" fill="#fff" opacity=".24"/>' +
      iconSVG(a, t) +
      '</svg>';
  }

  function achievementProgress(stats, a) {
    const have = Math.min(Number(stats[a.stat]) || 0, a.need);
    return { have, done: have >= a.need, pct: Math.round(have / a.need * 100) };
  }

  function achievementUnit(stat) {
    if (stat === 'invited') return ['друг', 'друга', 'друзей'];
    if (stat === 'party') return ['вечеринка', 'вечеринки', 'вечеринок'];
    if (stat === 'sport') return ['спортивное мероприятие', 'спортивных мероприятия', 'спортивных мероприятий'];
    if (stat === 'birthday') return ['день рождения', 'дня рождения', 'дней рождения'];
    if (stat === 'directions') return ['направление', 'направления', 'направлений'];
    if (stat === 'brigades') return ['отряд', 'отряда', 'отрядов'];
    if (stat === 'brigade_days') return ['день', 'дня', 'дней'];
    return ['мероприятие', 'мероприятия', 'мероприятий'];
  }

  const MONTHS_SHORT = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
  const MONTHS_FULL = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  const zonedFormatter = new Intl.DateTimeFormat('ru-RU', {
    timeZone: 'Europe/Minsk',
    year: 'numeric',
    day: 'numeric',
    month: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  });

  function zonedParts(iso) {
    const date = new Date(iso);
    const map = {};
    zonedFormatter.formatToParts(date).forEach(part => { map[part.type] = part.value; });
    return {
      year: map.year,
      day: String(Number(map.day)),
      month: Number(map.month),
      hour: map.hour === '24' ? '00' : map.hour,
      minute: map.minute
    };
  }

  function minskDateKey(value) {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/Minsk',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).formatToParts(new Date(value));
    const map = {};
    parts.forEach(part => { map[part.type] = part.value; });
    return map.year + '-' + map.month + '-' + map.day;
  }

  function isPast(iso) {
    const time = new Date(iso).getTime();
    return !Number.isNaN(time) && time <= Date.now();
  }

  function eventDirectionLabel(value) {
    return value && EVENT_DIRECTIONS[value] ? EVENT_DIRECTIONS[value] : '';
  }

  function isEventFinished(event) {
    if (!event) return false;
    const endValue = event.ends_at || event.starts_at;
    const time = new Date(endValue).getTime();
    return !Number.isNaN(time) && time <= Date.now();
  }

  function pluralDays(n) {
    const mod10 = n % 10;
    const mod100 = n % 100;
    if (mod100 > 10 && mod100 < 20) return 'дней';
    if (mod10 === 1) return 'день';
    if (mod10 > 1 && mod10 < 5) return 'дня';
    return 'дней';
  }

  function pluralEvents(n) {
    const mod10 = n % 10;
    const mod100 = n % 100;
    if (mod100 > 10 && mod100 < 20) return 'мероприятий';
    if (mod10 === 1) return 'мероприятие';
    if (mod10 > 1 && mod10 < 5) return 'мероприятия';
    return 'мероприятий';
  }

  function pluralPeople(n) {
    const mod10 = n % 10;
    const mod100 = n % 100;
    if (mod100 > 10 && mod100 < 20) return 'человек';
    if (mod10 === 1) return 'человек';
    if (mod10 > 1 && mod10 < 5) return 'человека';
    return 'человек';
  }

  function relativeDay(iso) {
    const today = Date.parse(minskDateKey(Date.now()) + 'T00:00:00Z');
    const target = Date.parse(minskDateKey(iso) + 'T00:00:00Z');
    const diff = Math.round((target - today) / 86400000);
    if (diff === 0) return 'Сегодня';
    if (diff === 1) return 'Завтра';
    if (diff > 1) return 'Через ' + diff + ' ' + pluralDays(diff);
    return '';
  }

  function formatTime(iso) {
    const p = zonedParts(iso);
    return p.hour + ':' + p.minute;
  }

  function formatTimeRange(ev) {
    let text = formatTime(ev.starts_at);
    if (ev.ends_at) {
      if (minskDateKey(ev.starts_at) === minskDateKey(ev.ends_at)) {
        text += '–' + formatTime(ev.ends_at);
      } else {
        const end = zonedParts(ev.ends_at);
        text += ' – ' + end.day + ' ' + MONTHS_SHORT[end.month - 1] + ', ' + formatTime(ev.ends_at);
      }
    }
    return text;
  }

  function formatFullDate(iso) {
    const p = zonedParts(iso);
    const weekday = new Intl.DateTimeFormat('ru-RU', { timeZone: 'Europe/Minsk', weekday: 'short' })
      .format(new Date(iso)).replace('.', '');
    return p.day + ' ' + MONTHS_FULL[p.month - 1] + ' ' + p.year + ', ' + weekday + ', ' + p.hour + ':' + p.minute;
  }

  function formatDateTimeShort(iso) {
    const p = zonedParts(iso);
    return p.day + ' ' + MONTHS_FULL[p.month - 1] + ' ' + p.year + ', ' + p.hour + ':' + p.minute;
  }

  function formatPhoneDisplay(raw) {
    const digits = String(raw || '').replace(/\D/g, '');
    if (digits.length !== 12) return String(raw || '');
    return '+375 (' + digits.slice(3, 5) + ') ' + digits.slice(5, 8) + '-' + digits.slice(8, 10) + '-' + digits.slice(10, 12);
  }

  function formatBirthDate(raw) {
    const value = String(raw || '');
    const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return match ? match[3] + '.' + match[2] + '.' + match[1] : (value || '—');
  }

  function todayIsoDate() {
    const now = new Date();
    return now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
  }

  function formatPhoneInput(raw) {
    let d = String(raw || '').replace(/\D/g, '');
    if (d.startsWith('80')) d = '375' + d.slice(2);
    else if (d && !d.startsWith('375') && !'375'.startsWith(d)) d = '375' + d;
    d = d.slice(0, 12);
    const cc = d.slice(0, 3);
    const op = d.slice(3, 5);
    const a = d.slice(5, 8);
    const b = d.slice(8, 10);
    const c = d.slice(10, 12);
    if (!cc) return '';
    let out = '+' + cc;
    if (op) out += ' (' + op + (op.length === 2 ? ')' : '');
    if (a) out += ' ' + a;
    if (b) out += '-' + b;
    if (c) out += '-' + c;
    return out;
  }

  function toMinskInput(iso) {
    if (!iso) return '';
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return '';
    return new Date(date.getTime() + 3 * 3600 * 1000).toISOString().slice(0, 16);
  }

  function minskInputToIso(value) {
    if (!value) return '';
    const normalized = value.length === 16 ? value + ':00+03:00' : value + '+03:00';
    const date = new Date(normalized);
    return Number.isNaN(date.getTime()) ? '' : date.toISOString();
  }

  function calendarUrl(ev) {
    const start = new Date(ev.starts_at);
    const end = ev.ends_at ? new Date(ev.ends_at) : new Date(start.getTime() + 3600000);
    const fmt = d => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
    const params = new URLSearchParams({
      action: 'TEMPLATE',
      text: ev.title,
      dates: fmt(start) + '/' + fmt(end),
      details: ev.description || '',
      location: ev.location
    });
    return 'https://calendar.google.com/calendar/render?' + params.toString();
  }

  function openExternal(url) {
    recordDebug(debugState.openLinks, { url });
    if (tg && typeof tg.openLink === 'function') {
      try {
        tg.openLink(url);
        return;
      } catch (err) {}
    }
    window.open(url, '_blank', 'noopener');
  }

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const tgUser = tg && tg.initDataUnsafe && tg.initDataUnsafe.user;

  function hasRole(meData, role) {
    const roles = meData && Array.isArray(meData.roles) ? meData.roles : [];
    if (role === 'organizer') return roles.includes('organizer') || roles.includes('admin') || !!(meData && meData.is_admin);
    if (role === 'admin') return roles.includes('admin') || !!(meData && meData.is_admin);
    return roles.includes(role);
  }

  function renderQrInto(container, token) {
    if (!container || !window.qrcode) return false;
    try {
      const qr = window.qrcode(0, 'M');
      qr.addData(token);
      qr.make();
      container.innerHTML = qr.createSvgTag({ cellSize: 4, margin: 1 });
      const svg = container.querySelector('svg');
      if (svg) {
        svg.removeAttribute('width');
        svg.removeAttribute('height');
        svg.setAttribute('aria-hidden', 'true');
        svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
      }
      return true;
    } catch (err) {
      return false;
    }
  }

  function skeletonCards(count) {
    let html = '';
    for (let i = 0; i < count; i++) {
      html += '<div class="skel-card" aria-hidden="true">' +
        '<div class="skeleton skel-date"></div>' +
        '<div class="skel-lines">' +
        '<div class="skeleton skel-line w40"></div>' +
        '<div class="skeleton skel-line w85"></div>' +
        '<div class="skeleton skel-line w60"></div>' +
        '</div></div>';
    }
    return html;
  }

  function bindTicketTilt(wrap, sweep, options) {
    const cleanup = [];
    const tilt = (x, y) => {
      const strengthX = options && options.strengthX ? options.strengthX : 9;
      const strengthY = options && options.strengthY ? options.strengthY : 7;
      wrap.style.setProperty('--rx', (-y * strengthY).toFixed(2) + 'deg');
      wrap.style.setProperty('--ry', (x * strengthX).toFixed(2) + 'deg');
      wrap.style.setProperty('--mx', (50 + x * 50).toFixed(1) + '%');
      wrap.style.setProperty('--my', (50 + y * 50).toFixed(1) + '%');
    };
    const playSweep = () => {
      if (reduceMotion || !sweep) return;
      sweep.classList.remove('play');
      void sweep.offsetWidth;
      sweep.classList.add('play');
    };
    const untilt = () => {
      wrap.classList.remove('live');
      wrap.style.setProperty('--rx', '0deg');
      wrap.style.setProperty('--ry', '0deg');
      wrap.style.setProperty('--mx', '28%');
      wrap.style.setProperty('--my', '18%');
    };
    let orientationStarted = false;
    if (!reduceMotion) {
      const move = e => {
        const r = wrap.getBoundingClientRect();
        const x = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width - 0.5) * 2));
        const y = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height - 0.5) * 2));
        wrap.classList.add('live');
        tilt(x, y);
      };
      const leave = () => untilt();
      wrap.addEventListener('pointermove', move);
      wrap.addEventListener('pointerleave', leave);
      wrap.addEventListener('pointercancel', leave);
      wrap.addEventListener('pointerup', leave);
      cleanup.push(() => {
        wrap.removeEventListener('pointermove', move);
        wrap.removeEventListener('pointerleave', leave);
        wrap.removeEventListener('pointercancel', leave);
        wrap.removeEventListener('pointerup', leave);
      });
      if (tg && tg.DeviceOrientation && tg.isVersionAtLeast && tg.isVersionAtLeast('8.0')) {
        try {
          tg.DeviceOrientation.start({ refresh_rate: 60, need_absolute: false });
          orientationStarted = true;
          const handler = () => {
            const deg = 180 / Math.PI;
            const gx = Math.max(-1, Math.min(1, (tg.DeviceOrientation.gamma * deg) / 25));
            const by = Math.max(-1, Math.min(1, ((tg.DeviceOrientation.beta * deg) - 50) / 25));
            wrap.classList.add('live');
            tilt(gx, by);
          };
          tg.onEvent('deviceOrientationChanged', handler);
        } catch (err) {}
      }
    }
    const timer = setTimeout(playSweep, 80);
    cleanup.push(() => clearTimeout(timer));
    if (orientationStarted && tg && tg.DeviceOrientation && typeof tg.DeviceOrientation.stop === 'function') {
      cleanup.push(() => {
        try { tg.DeviceOrientation.stop(); } catch (err) {}
      });
    }
    return () => cleanup.forEach(fn => fn());
  }

  function renderBars(svg, value) {
    const src = String(value || '000000').slice(0, 6);
    let x = 0;
    let out = '';
    const add = (w, dark) => {
      if (dark) out += '<rect x="' + x + '" y="0" width="' + w + '" height="30"/>';
      x += w;
    };
    add(2, 1); add(1, 0); add(1, 1); add(2, 0);
    for (const ch of src) {
      const c = ch.charCodeAt(0);
      for (let i = 0; i < 5; i++) add(((c * (i + 3) + i * 7) % 3) + 1, i % 2 === 0);
      add(2, 0);
    }
    add(1, 1); add(1, 0); add(2, 1);
    svg.setAttribute('viewBox', '0 0 ' + x + ' 30');
    svg.innerHTML = out;
  }

  function ticketMarkup(prefix) {
    return '<div class="ticket-wrap" id="' + prefix + 'Wrap">' +
      '<section class="pass" aria-label="Членский билет БРСМ">' +
      '<div class="orn-tl"></div><div class="green"></div><div class="glow"></div><div class="sweep" id="' + prefix + 'Sweep"></div>' +
      '<div class="main" id="' + prefix + 'Main">' +
      '<div class="brand-row"><span class="mark"><svg viewBox="0 0 120 134" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
      '<defs><linearGradient id="brsmGold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe28a"/><stop offset="1" stop-color="#d89630"/></linearGradient></defs>' +
      '<path d="M9 8h102v71c0 24-20 39-51 47C29 118 9 103 9 79V8z" fill="#b3141c" stroke="url(#brsmGold)" stroke-width="5" stroke-linejoin="round"/>' +
      '<path d="M9 79c15 8 31 11 51 11s36-3 51-11c0 24-20 39-51 47C29 118 9 103 9 79z" fill="#1f8a45"/>' +
      '<path d="M9 72c15 9 31 13 51 13s36-4 51-13v7c-15 8-31 11-51 11S24 87 9 79z" fill="#f5efe2"/>' +
      '<text x="60" y="60" text-anchor="middle" font-family="Onest, Arial, sans-serif" font-size="31" font-weight="800" fill="url(#brsmGold)">БРСМ</text>' +
      '</svg>БРСМ</span><span class="kind">Членский билет</span></div>' +
      '<div class="person"><div class="who"><div class="pass-name" id="' + prefix + 'Name"></div><div class="pass-spec" id="' + prefix + 'Spec"></div></div></div>' +
      '<div class="meta" id="' + prefix + 'Meta"><span class="tag" id="' + prefix + 'Course"></span><span class="tag" id="' + prefix + 'Group"></span></div>' +
      (prefix === 'pass' ? '<button type="button" class="ticket-medal" id="ticketMedal" aria-label="Медаль на билете — выбрать"></button>' : '') +
      '</div>' +
      '<div class="stub"><div class="ticket"><small>Билет №</small><strong id="' + prefix + 'Ticket"></strong></div>' +
      (prefix === 'pass'
        ? '<button type="button" class="ticket-qr" id="ticketQr" aria-label="Показать QR для организатора"></button>'
        : '<svg class="bars" id="' + prefix + 'Bars" preserveAspectRatio="none" aria-hidden="true"></svg>') +
      '</div></section></div>';
  }

  function renderCabinetView(container, ctx) {
    const alive = { value: true };
    container.innerHTML =
      '<header class="top"><div class="top-head"><h1>Личный кабинет</h1>' +
      '<button type="button" class="btn-icon theme-toggle" id="themeToggle">' +
      makeSvg(ICON_SUN, 'icon-sun').outerHTML + makeSvg(ICON_MOON, 'icon-moon').outerHTML +
      '</button></div><p id="hello">Ваш членский билет и данные профиля</p></header>' +
      '<div id="cabinetLoading"><div class="skeleton skel-ticket"></div><div class="skel-list">' +
      '<div class="skel-card"><div class="skeleton skel-date"></div><div class="skel-lines"><div class="skeleton skel-line w60"></div><div class="skeleton skel-line w85"></div></div></div>' +
      '<div class="skel-card"><div class="skeleton skel-date"></div><div class="skel-lines"><div class="skeleton skel-line w60"></div><div class="skeleton skel-line w85"></div></div></div>' +
      '</div></div>' +
      '<section class="state hidden" id="cabinetGate"><strong>Требуется вход</strong><span>Откройте приложение через Telegram или войдите по логину и паролю.</span><a class="btn btn-primary" href="#/login">Войти</a></section>' +
      '<section class="state hidden" id="cabinetEmpty"><strong>Вы ещё не зарегистрированы</strong><span>Заполните форму регистрации, чтобы получить членский билет.</span><a class="btn btn-primary" href="#/register">Зарегистрироваться</a></section>' +
      '<section class="state hidden" id="cabinetError"><strong>Не удалось загрузить данные</strong><span>Проверьте соединение и попробуйте ещё раз.</span><div class="state-actions"><button type="button" class="btn btn-secondary" id="cabinetRetry">Повторить</button><a class="btn btn-secondary" id="cabinetSupport" href="' + supportUrl({ type: 'bug', screen: 'cabinet', code: 'NO_CONNECTION' }) + '">Написать в поддержку</a></div></section>' +
      '<main id="cabinetContent" class="hidden">' +
      ticketMarkup('pass') +
      '<a class="menu-card cabinet-menu" href="#/achievements"><span class="ic"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="9" r="5"/><path d="M8.5 13.5L7 22l5-2.5L17 22l-1.5-8.5"/></svg></span><span class="menu-txt"><strong>Достижения</strong><span>Медали и прогресс активности</span></span><svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></a>' +
      '<a class="menu-card cabinet-menu" id="promoCard" href="#/promo"><span class="ic"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0l-7-7A2 2 0 0 1 3 12.2V5a2 2 0 0 1 2-2h7.2a2 2 0 0 1 1.4.6l7 7a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.5"/></svg></span><span class="menu-txt"><strong>Ввести промокод</strong><span>Промокод дня и +1 балл активности</span></span><svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></a>' +
      '<a class="menu-card cabinet-menu" id="pointsCard" href="#/points"><span class="ic"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l2.6 5.5 6 .9-4.3 4.2 1 6L12 16.8 6.7 19.6l1-6L3.4 9.4l6-.9z"/></svg></span><span class="menu-txt"><strong>Баллы активности</strong><span>Ваши баллы и рейтинг студентов</span></span><svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></a>' +
      '<a class="menu-card cabinet-menu" id="brigadesCard" href="#/brigades"><span class="ic"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="7" width="18" height="13" rx="3"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 12h18"/></svg></span><span class="menu-txt"><strong>Студенческие отряды</strong><span>Количество отрядов и дни работы</span></span><svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></a>' +
      '<a class="menu-card cabinet-menu support-card" id="supportCard" href="#/support"><span class="ic">' + makeSvg(ICON_CHAT).outerHTML + '</span><span class="menu-txt"><strong>Поддержка</strong><span>Ошибки, идеи и вопросы</span></span><svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></a>' +
      '<a class="menu-card cabinet-menu admin-card hidden" id="adminCard" href="#/admin"><span class="ic"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/></svg></span><span class="menu-txt"><strong>Панель администратора</strong><span>Люди, роли, события и статистика</span></span><svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></a>' +
      '<h2 class="section-title">Данные профиля</h2>' +
      '<div class="group">' +
      '<div class="cell"><span class="ic">' + makeSvg(ICON_PERSON).outerHTML + '</span><div class="body"><label>ФИО</label><div class="value" id="vFullName"></div></div></div>' +
      '<div class="cell"><span class="ic">' + makeSvg(ICON_TICKET).outerHTML + '</span><div class="body"><label>Номер билета БРСМ</label><div class="value" id="vTicket"></div></div></div>' +
      '<div class="cell"><span class="ic">' + makeSvg(ICON_PHONE).outerHTML + '</span><div class="body"><label>Телефон для связи</label><div class="value" id="vPhone"></div></div></div>' +
      '<div class="cell"><span class="ic">' + makeSvg(ICON_CALENDAR).outerHTML + '</span><div class="body"><label>Дата рождения</label><div class="value" id="vBirthDate"></div></div></div>' +
      '<div class="cell" id="loginCell"><span class="ic">' + makeSvg(ICON_CARD).outerHTML + '</span><div class="body"><label>Логин для входа</label><div class="value" id="vLogin"></div></div></div>' +
      '<div class="cell"><span class="ic">' + makeSvg(ICON_CALENDAR).outerHTML + '</span><div class="body"><label>Курс</label><div class="value" id="vCourse"></div></div></div>' +
      '<div class="cell"><span class="ic">' + makeSvg(ICON_GROUP).outerHTML + '</span><div class="body"><label>Группа</label><div class="value" id="vGroup"></div></div></div>' +
      '<div class="cell"><span class="ic">' + makeSvg(ICON_STUDY).outerHTML + '</span><div class="body"><label>Факультет</label><div class="value" id="vFaculty"></div></div></div>' +
      '</div>' +
      '<div class="cabinet-actions"><a class="btn btn-primary" href="#/register">Редактировать данные</a><button type="button" class="btn btn-secondary" id="logoutBtn">Выйти из аккаунта</button></div>' +
      '</main>' +
      '<a class="support-help-link" href="#/support">Нужна помощь?</a>';

    const themeToggle = container.querySelector('#themeToggle');
    if (themeToggle) {
      themeToggle.setAttribute('aria-label', currentTheme === 'dark' ? 'Включить светлую тему' : 'Включить тёмную тему');
      themeToggle.addEventListener('click', () => {
        try {
          if (tg && tg.HapticFeedback && typeof tg.HapticFeedback.selectionChanged === 'function') tg.HapticFeedback.selectionChanged();
        } catch (err) {}
        toggleTheme(themeToggle);
      });
    }
    const menuIcon = container.querySelector('.menu-card.cabinet-menu .ic');
    if (menuIcon) menuIcon.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="9" r="5"/><path d="M8.5 13.5L7 22l5-2.5L17 22l-1.5-8.5"/></svg>';
    const hello = container.querySelector('#hello');
    if (tgUser && tgUser.first_name) hello.textContent = 'Здравствуйте, ' + tgUser.first_name;

    const states = ['cabinetLoading', 'cabinetGate', 'cabinetEmpty', 'cabinetError', 'cabinetContent'];
    function show(id) {
      states.forEach(s => container.querySelector('#' + s).classList.toggle('hidden', s !== id));
    }

    let achStats = { attended: 0, streak: 0, volunteer: 0, invited: 0, party: 0, sport: 0, birthday: 0, directions: 0, brigades: 0, brigade_days: 0 };
    let achFeatured = null;
    let achEarned = [];
    let ticketMedalEl = null;
    let passMainEl = null;
    let cleanupTilt = null;
    let medalSheet = null;
    let medalOverlay = null;

    function resolveTicketMedal() {
      if (!achEarned.length) return null;
      if (achFeatured === '') return null;
      if (achFeatured) {
        const chosen = achEarned.find(a => a.id === achFeatured);
        if (chosen) return chosen;
      }
      return achEarned.reduce((best, a) => (a.need > best.need ? a : best), achEarned[0]);
    }

    function updateTicketMedal() {
      if (!ticketMedalEl || !passMainEl) return;
      const medal = resolveTicketMedal();
      if (medal) {
        ticketMedalEl.innerHTML = medalSVG(medal);
        ticketMedalEl.classList.add('show');
        passMainEl.classList.add('has-medal');
      } else {
        ticketMedalEl.innerHTML = '';
        ticketMedalEl.classList.remove('show');
        passMainEl.classList.remove('has-medal');
      }
      if (medalSheet && medalSheet.classList.contains('show')) renderMedalOptions();
    }

    function renderMedalOptions() {
      if (!medalSheet) return;
      const medal = resolveTicketMedal();
      const currentId = medal ? medal.id : '';
      const check = '<span class="opt-check"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span>';
      const options = medalSheet.querySelector('.medal-options');
      let html = '<button type="button" class="medal-opt none-opt single' + (achFeatured === '' ? ' selected' : '') + '" data-id="">' +
        '<span class="opt-medal"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/></svg></span>' +
        '<span class="opt-name">Без медали</span>' + check + '</button>';
      html += achEarned.map(a =>
        '<button type="button" class="medal-opt' + (currentId === a.id ? ' selected' : '') + '" data-id="' + a.id + '">' +
        '<span class="opt-medal">' + medalSVG(a) + '</span>' +
        '<span class="opt-name">' + a.title + '</span>' + check + '</button>'
      ).join('');
      options.innerHTML = html;
    }

    async function setFeaturedMedal(id) {
      const msg = medalSheet ? medalSheet.querySelector('.medal-sheet-msg') : null;
      if (msg) msg.textContent = '';
      try {
        const data = await apiJson('/api/achievements/featured', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ achievement_id: id })
        });
        achFeatured = data.featured;
        invalidateCache('/api/achievements');
        updateTicketMedal();
        haptic('success');
      } catch (err) {
        if (msg) msg.textContent = err.message || 'Не удалось сохранить';
        haptic('error');
      }
    }

    function ensureMedalSheet() {
      if (medalSheet) return;
      medalOverlay = el('div', 'medal-overlay');
      medalOverlay.id = 'medalOverlay';
      medalSheet = el('div', 'sheet medal-sheet');
      medalSheet.id = 'medalSheet';
      medalSheet.setAttribute('role', 'dialog');
      medalSheet.setAttribute('aria-modal', 'true');
      medalSheet.setAttribute('aria-labelledby', 'medalSheetTitle');
      medalSheet.innerHTML = '<div class="grab"></div>' +
        '<h3 id="medalSheetTitle">Медаль на билете</h3>' +
        '<p class="hint">Выберите одно достижение, которое будет показано на билете</p>' +
        '<div class="medal-options"></div>' +
        '<p class="medal-sheet-msg"></p>' +
        '<button type="button" class="btn btn-primary btn-block" id="medalClose">Готово</button>';
      medalSheet.querySelector('#medalClose').addEventListener('click', () => closeSheet(medalSheet));
      medalSheet.querySelector('.medal-options').addEventListener('click', e => {
        const btn = e.target.closest('.medal-opt');
        if (btn) setFeaturedMedal(btn.dataset.id);
      });
      medalSheet._onDismiss = () => {};
      sheetRoot.appendChild(medalSheet);
    }

    function openMedalSheet() {
      if (!achEarned.length) return;
      ensureMedalSheet();
      const msg = medalSheet.querySelector('.medal-sheet-msg');
      if (msg) msg.textContent = '';
      renderMedalOptions();
      openSheet(medalSheet);
    }

    function renderProfile(data) {
      if (!alive.value) return;
      const setText = (id, text) => {
        const node = container.querySelector('#' + id);
        if (node) node.textContent = text;
      };
      setText('passName', data.full_name || '');
      setText('passSpec', data.faculty || '');
      setText('passCourse', data.course ? data.course + ' курс' : '');
      setText('passGroup', data.group_name || '');
      setText('passTicket', data.brsm_ticket || '');
      const bars = container.querySelector('#passBars');
      if (bars) renderBars(bars, data.brsm_ticket);
      setText('vFullName', data.full_name || '');
      setText('vTicket', data.brsm_ticket || '');
      setText('vPhone', formatPhoneDisplay(data.phone));
      setText('vBirthDate', formatBirthDate(data.birth_date));
      setText('vLogin', data.login || '—');
      const loginCell = container.querySelector('#loginCell');
      if (loginCell) loginCell.classList.toggle('hidden', !data.login);
      setText('vCourse', data.course ? data.course + ' курс' : '');
      setText('vGroup', data.group_name || '');
      setText('vFaculty', data.faculty || '');
      const adminCard = container.querySelector('#adminCard');
      if (adminCard) adminCard.classList.toggle('hidden', !hasRole(data, 'admin'));
      show('cabinetContent');
      ctx.restoreScroll();
    }

    async function loadAchievements() {
      try {
        const cached = cacheGet('/api/achievements');
        let data;
        if (cached && isCacheFresh(cached)) data = cached.data;
        else {
          data = await apiJson('/api/achievements');
          cacheSet('/api/achievements', data);
        }
        if (!alive.value) return;
        achStats = {
          attended: Number(data.attended) || 0,
          streak: Number(data.streak) || 0,
          volunteer: Number(data.volunteer) || 0,
          invited: Number(data.invited) || 0,
          party: Number(data.party) || 0,
          sport: Number(data.sport) || 0,
          birthday: Number(data.birthday) || 0,
          directions: Number(data.directions) || 0,
          brigades: Number(data.brigades) || 0,
          brigade_days: Number(data.brigade_days) || 0
        };
        achFeatured = typeof data.featured === 'string' ? data.featured : null;
        const earned = Array.isArray(data.earned) ? data.earned : ACHIEVEMENTS.filter(a => achievementProgress(achStats, a).done).map(a => a.id);
        achEarned = ACHIEVEMENTS.filter(a => earned.includes(a.id));
        updateTicketMedal();
      } catch (err) {}
    }

    function bindTicket() {
      const wrap = container.querySelector('#passWrap');
      const sweep = container.querySelector('#passSweep');
      ticketMedalEl = container.querySelector('#ticketMedal');
      passMainEl = container.querySelector('#passMain');
      cleanupTilt = bindTicketTilt(wrap, sweep, { strengthX: 9, strengthY: 7 });
      if (ticketMedalEl) ticketMedalEl.addEventListener('click', openMedalSheet);
      const ticketQr = container.querySelector('#ticketQr');
      if (ticketQr) {
        ticketQr.addEventListener('click', () => navigate('#/qr'));
        if (authHeader) {
          apiJson('/api/me/qr').then(data => {
            if (alive.value && data.token) renderQrInto(ticketQr, data.token);
          }).catch(() => {});
        }
      }
    }

    async function load(force) {
      if (!authHeader) {
        show('cabinetGate');
        return;
      }
      const cached = cacheGet('/api/me');
      if (cached && cached.data && cached.data.profile_exists) {
        renderProfile(cached.data);
        if (!force && isCacheFresh(cached)) return;
      } else if (!cached) {
        show('cabinetLoading');
      }
      try {
        const data = await apiJson('/api/me');
        cacheSet('/api/me', data);
        if (!alive.value) return;
        if (!data.profile_exists) {
          show('cabinetEmpty');
          return;
        }
        renderProfile(data);
      } catch (err) {
        if (!alive.value) return;
        if (err.status === 401) {
          if (token && !initData) setToken('');
          show('cabinetGate');
        } else if (!cached) {
          setSupportErrorLink(container, 'cabinetSupport', 'cabinet', err);
          show('cabinetError');
        } else {
          showToast('Не удалось обновить данные', true);
        }
      }
    }

    const retryBtn = container.querySelector('#cabinetRetry');
    retryBtn.addEventListener('click', () => {
      cache.delete('/api/me');
      load(true);
    });

    const logoutBtn = container.querySelector('#logoutBtn');
    logoutBtn.addEventListener('click', async () => {
      setLoading(logoutBtn, true);
      if (token) {
        try {
          await api('/api/logout', { method: 'POST' });
        } catch (err) {}
      }
      setToken('');
      cache.clear();
      haptic('success');
      navigate('#/login');
    });

    bindTicket();
    if (authHeader) loadAchievements();
    load(false);
    return () => {
      alive.value = false;
      if (cleanupTilt) cleanupTilt();
      if (medalSheet && medalSheet.parentNode) medalSheet.parentNode.removeChild(medalSheet);
      if (medalOverlay && medalOverlay.parentNode) medalOverlay.parentNode.removeChild(medalOverlay);
    };
  }

  function renderAchievementsView(container, ctx) {
    const alive = { value: true };
    container.innerHTML =
      '<header class="top"><h1>Достижения</h1><p>Медали за активность и посещение мероприятий</p></header>' +
      '<section class="overall" id="overall" hidden aria-label="Общий прогресс"><div class="overall-head"><span>Общий прогресс</span><b id="overallText">0 из 0</b></div><div class="bar"><i id="overallBar"></i></div></section>' +
      '<div id="achLoading" class="skel-list">' + skeletonCards(4) + '</div>' +
      '<section class="state hidden" id="achGate"><strong>Требуется вход</strong><span>Войдите в аккаунт, чтобы увидеть достижения.</span><a class="btn btn-primary" href="#/login">Войти</a></section>' +
      '<section class="state hidden" id="achError"><strong>Не удалось загрузить достижения</strong><span>Проверьте соединение и попробуйте ещё раз.</span><div class="state-actions"><button type="button" class="btn btn-secondary" id="achRetry">Повторить</button><a class="btn btn-secondary" id="achSupport" href="' + supportUrl({ type: 'bug', screen: 'achievements', code: 'NO_CONNECTION' }) + '">Написать в поддержку</a></div></section>' +
      '<section class="state hidden" id="achEmpty"><strong>Пока нет полученных медалей</strong><span>Посетите первое мероприятие, чтобы открыть «Первый шаг».</span></section>' +
      '<section class="next" id="next" hidden></section>' +
      '<section class="grid" id="grid" hidden aria-label="Медали"></section>';

    const states = ['achLoading', 'achGate', 'achError', 'achEmpty'];
    const overall = container.querySelector('#overall');
    const nextEl = container.querySelector('#next');
    const grid = container.querySelector('#grid');
    const overallText = container.querySelector('#overallText');
    const overallBar = container.querySelector('#overallBar');

    let stats = { attended: 0, streak: 0, volunteer: 0, invited: 0, party: 0, sport: 0, birthday: 0, directions: 0, brigades: 0, brigade_days: 0 };
    let earnedSet = new Set();
    let featuredId = null;
    let detailSheet = null;
    let actionSheet = null;
    let actionAchId = null;
    let activeMedal = null;
    let menuHoverMedal = null;

    function showOnly(id) {
      states.forEach(s => container.querySelector('#' + s).classList.toggle('hidden', s !== id));
      if (id) {
        overall.hidden = true;
        nextEl.hidden = true;
        grid.hidden = true;
      }
    }

    function progress(a) {
      const p = achievementProgress(stats, a);
      p.done = earnedSet.has(a.id);
      return p;
    }

    function render() {
      grid.innerHTML = ACHIEVEMENTS.map(a => {
        const p = progress(a);
        const pinned = featuredId && featuredId === a.id ? ' pinned' : '';
        return '<div class="medal ' + (p.done ? 'done' : 'locked') + pinned + '" data-id="' + a.id + '">' +
          (p.done ? '' : '<span class="lock"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg></span>') +
          (p.done ? '<button type="button" class="medal-menu-btn" data-menu-id="' + a.id + '" aria-label="Закрепить медаль на билете"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="5" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="12" cy="19" r="1.7"/></svg></button>' : '') +
          '<button type="button" class="medal-open" aria-label="' + a.title + '">' +
          medalSVG(a) +
          '<span class="name">' + a.title + '</span>' +
          '<span class="state">' + (p.done ? 'Получено' : p.have + ' из ' + a.need) + '</span>' +
          '</button></div>';
      }).join('');
      if (!reduceMotion) {
        grid.querySelectorAll('.medal').forEach((m, i) => {
          m.style.setProperty('--d', (i * 0.045) + 's');
          m.classList.remove('sweep');
          void m.offsetWidth;
          m.classList.add('sweep');
        });
      }
      const earned = ACHIEVEMENTS.filter(a => progress(a).done).length;
      overallText.textContent = earned + ' из ' + ACHIEVEMENTS.length;
      overallBar.style.width = Math.round(earned / ACHIEVEMENTS.length * 100) + '%';
      container.querySelector('#achEmpty').classList.toggle('hidden', earned > 0);
      if (earned === 0) states.forEach(s => { if (s !== 'achEmpty') container.querySelector('#' + s).classList.add('hidden'); });
      const upcoming = ACHIEVEMENTS.map(a => ({ a, p: progress(a) })).filter(x => !x.p.done).sort((x, y) => y.p.pct - x.p.pct)[0];
      if (upcoming) {
        const left = upcoming.a.need - upcoming.p.have;
        const unit = achievementUnit(upcoming.a.stat);
        const word = (n, f) => {
          const m = n % 10;
          const h = n % 100;
          return h > 10 && h < 20 ? f[2] : (m === 1 ? f[0] : (m > 1 && m < 5 ? f[1] : f[2]));
        };
        nextEl.hidden = false;
        nextEl.innerHTML = '<div class="mini">' + medalSVG(upcoming.a) + '</div>' +
          '<div class="txt"><b>Ближайшая: «' + upcoming.a.title + '»</b>' +
          '<span>Осталось ' + left + ' ' + word(left, unit) + '</span>' +
          '<div class="bar"><i></i></div></div>';
        const nextBar = nextEl.querySelector('.bar i');
        if (nextBar) nextBar.style.width = upcoming.p.pct + '%';
      } else {
        nextEl.hidden = true;
        nextEl.innerHTML = '';
      }
    }

    function ensureDetailSheet() {
      if (detailSheet) return;
      detailSheet = el('div', 'sheet');
      detailSheet.id = 'sheet';
      detailSheet.setAttribute('role', 'dialog');
      detailSheet.setAttribute('aria-modal', 'true');
      detailSheet.setAttribute('aria-labelledby', 'sheetTitle');
      detailSheet.innerHTML = '<div class="grab"></div><div class="big" id="sheetMedal"></div>' +
        '<h2 id="sheetTitle"></h2><p id="sheetDesc"></p><div class="bar" id="sheetBar"><i></i></div>' +
        '<div class="count" id="sheetCount"></div>' +
        '<button class="close btn btn-primary" id="sheetClose" type="button">Закрыть</button>';
      detailSheet.querySelector('#sheetClose').addEventListener('click', () => closeSheet(detailSheet));
      detailSheet._onDismiss = () => {};
      sheetRoot.appendChild(detailSheet);
    }

    function openDetail(id) {
      const a = ACHIEVEMENTS.find(x => x.id === id);
      if (!a) return;
      const p = progress(a);
      ensureDetailSheet();
      const big = detailSheet.querySelector('#sheetMedal');
      big.className = 'big' + (p.done ? '' : ' locked');
      big.innerHTML = medalSVG(a);
      detailSheet.querySelector('#sheetTitle').textContent = a.title;
      detailSheet.querySelector('#sheetDesc').textContent = a.desc;
      detailSheet.querySelector('#sheetBar i').style.width = p.pct + '%';
      detailSheet.querySelector('#sheetCount').textContent = p.done ? 'Получено' : p.have + ' из ' + a.need;
      openSheet(detailSheet);
    }

    function ensureActionSheet() {
      if (actionSheet) return;
      actionSheet = el('div', 'sheet action-sheet');
      actionSheet.id = 'actionSheet';
      actionSheet.setAttribute('role', 'dialog');
      actionSheet.setAttribute('aria-modal', 'true');
      actionSheet.setAttribute('aria-labelledby', 'actionTitle');
      actionSheet.innerHTML = '<div class="grab"></div><div class="action-medal" id="actionMedal"></div>' +
        '<h2 id="actionTitle"></h2><p id="actionDesc"></p><p class="action-status" id="actionStatus"></p>' +
        '<button class="close btn btn-primary" id="actionPin" type="button">Закрепить на билете</button>' +
        '<button class="close action-cancel btn btn-secondary" id="actionCancel" type="button">Отмена</button>';
      actionSheet.querySelector('#actionCancel').addEventListener('click', () => closeSheet(actionSheet));
      actionSheet.querySelector('#actionPin').addEventListener('click', pinMedal);
      actionSheet._onDismiss = () => {};
      sheetRoot.appendChild(actionSheet);
    }

    function openAction(id) {
      const a = ACHIEVEMENTS.find(x => x.id === id);
      if (!a) return;
      const p = progress(a);
      actionAchId = id;
      ensureActionSheet();
      const medalBox = actionSheet.querySelector('#actionMedal');
      medalBox.className = 'action-medal' + (p.done ? '' : ' locked');
      medalBox.innerHTML = medalSVG(a);
      actionSheet.querySelector('#actionTitle').textContent = a.title;
      actionSheet.querySelector('#actionDesc').textContent = a.desc;
      actionSheet.querySelector('#actionStatus').textContent = '';
      const pinBtn = actionSheet.querySelector('#actionPin');
      if (!p.done) {
        pinBtn.disabled = true;
        pinBtn.dataset.action = 'none';
        pinBtn.textContent = 'Сначала получите медаль';
      } else if (featuredId === id) {
        pinBtn.disabled = false;
        pinBtn.dataset.action = 'unpin';
        pinBtn.textContent = 'Открепить медаль';
      } else {
        pinBtn.disabled = false;
        pinBtn.dataset.action = 'pin';
        pinBtn.textContent = 'Закрепить на билете';
      }
      openSheet(actionSheet);
    }

    async function pinMedal() {
      if (!actionAchId || !actionSheet) return;
      const pinBtn = actionSheet.querySelector('#actionPin');
      const status = actionSheet.querySelector('#actionStatus');
      const unpin = pinBtn.dataset.action === 'unpin';
      status.textContent = '';
      setLoading(pinBtn, true);
      try {
        const data = await apiJson('/api/achievements/featured', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ achievement_id: unpin ? '' : actionAchId })
        });
        featuredId = typeof data.featured === 'string' ? data.featured : null;
        invalidateCache('/api/achievements');
        grid.querySelectorAll('.medal').forEach(m => {
          m.classList.toggle('pinned', !!featuredId && m.dataset.id === featuredId);
        });
        haptic('success');
        closeSheet(actionSheet);
      } catch (err) {
        setLoading(pinBtn, false);
        status.textContent = err.message || 'Не удалось сохранить';
        pinBtn.disabled = false;
        pinBtn.textContent = unpin ? 'Открепить медаль' : 'Закрепить на билете';
        haptic('error');
      }
    }

    function tiltMedal(m, x, y) {
      m.style.setProperty('--rx', (-y * 10).toFixed(2) + 'deg');
      m.style.setProperty('--ry', (x * 12).toFixed(2) + 'deg');
      m.style.setProperty('--mx', (50 + x * 50).toFixed(1) + '%');
      m.style.setProperty('--my', (50 + y * 50).toFixed(1) + '%');
      m.classList.add('live');
    }
    function resetMedal(m) {
      if (!m) return;
      m.classList.remove('live');
      m.style.setProperty('--rx', '0deg');
      m.style.setProperty('--ry', '0deg');
      m.style.setProperty('--mx', '50%');
      m.style.setProperty('--my', '30%');
    }

    const onPointerMove = e => {
      const hovered = e.target.closest('.medal');
      if (hovered) {
        const btn = hovered.querySelector('.medal-menu-btn');
        if (btn) {
          const b = btn.getBoundingClientRect();
          const pad = 16;
          if (e.clientX >= b.left - pad && e.clientX <= b.right + pad && e.clientY >= b.top - pad && e.clientY <= b.bottom + pad) {
            if (activeMedal && activeMedal !== hovered) resetMedal(activeMedal);
            resetMedal(hovered);
            activeMedal = null;
            menuHoverMedal = hovered;
            return;
          }
        }
      }
      const m = hovered;
      if (!m) return;
      if (menuHoverMedal && menuHoverMedal !== m) resetMedal(menuHoverMedal);
      menuHoverMedal = null;
      if (activeMedal && activeMedal !== m) resetMedal(activeMedal);
      activeMedal = m;
      const r = m.getBoundingClientRect();
      const x = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width - 0.5) * 2));
      const y = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height - 0.5) * 2));
      tiltMedal(m, x, y);
    };
    const onPointerOut = e => {
      const m = e.target.closest('.medal');
      if (!m) return;
      if (e.relatedTarget && m.contains(e.relatedTarget)) return;
      resetMedal(m);
      if (activeMedal === m) activeMedal = null;
      if (menuHoverMedal === m) menuHoverMedal = null;
    };
    const onPointerRelease = e => {
      const m = e.target.closest ? e.target.closest('.medal') : null;
      if (m) resetMedal(m);
      if (activeMedal && activeMedal === m) activeMedal = null;
      if (menuHoverMedal && menuHoverMedal === m) menuHoverMedal = null;
    };
    const onGridClick = e => {
      const menuBtn = e.target.closest('.medal-menu-btn');
      if (menuBtn) {
        e.stopPropagation();
        openAction(menuBtn.dataset.menuId);
        return;
      }
      const card = e.target.closest('.medal');
      if (card) openDetail(card.dataset.id);
    };
    if (!reduceMotion) {
      grid.addEventListener('pointermove', onPointerMove);
      grid.addEventListener('pointerout', onPointerOut);
      grid.addEventListener('pointerup', onPointerRelease);
      grid.addEventListener('pointercancel', onPointerRelease);
    }
    grid.addEventListener('click', onGridClick);

    let gyroHandler = null;
    if (!reduceMotion && tg && tg.DeviceOrientation && tg.isVersionAtLeast && tg.isVersionAtLeast('8.0')) {
      try {
        tg.DeviceOrientation.start({ refresh_rate: 60, need_absolute: false });
        gyroHandler = () => {
          if (activeMedal) return;
          const deg = 180 / Math.PI;
          const gx = Math.max(-1, Math.min(1, (tg.DeviceOrientation.gamma * deg) / 25));
          const by = Math.max(-1, Math.min(1, ((tg.DeviceOrientation.beta * deg) - 50) / 25));
          grid.querySelectorAll('.medal').forEach(m => {
            if (m === menuHoverMedal) return;
            tiltMedal(m, gx, by);
          });
        };
        tg.onEvent('deviceOrientationChanged', gyroHandler);
      } catch (err) {}
    }

    async function load(force) {
      if (!authHeader) {
        showOnly('achGate');
        return;
      }
      const cached = cacheGet('/api/achievements');
      if (cached) {
        applyData(cached.data);
        if (!force && isCacheFresh(cached)) return;
      } else {
        showOnly('achLoading');
      }
      try {
        const data = await apiJson('/api/achievements');
        cacheSet('/api/achievements', data);
        if (!alive.value) return;
        applyData(data);
      } catch (err) {
        if (!alive.value) return;
        if (err.status === 401) {
          if (token && !initData) setToken('');
          showOnly('achGate');
        } else if (!cached) {
          setSupportErrorLink(container, 'achSupport', 'achievements', err);
          showOnly('achError');
        } else {
          showToast('Не удалось обновить достижения', true);
        }
      }
    }

    function applyData(data) {
      states.forEach(s => container.querySelector('#' + s).classList.add('hidden'));
      stats = {
        attended: Number(data.attended) || 0,
        streak: Number(data.streak) || 0,
        volunteer: Number(data.volunteer) || 0,
        invited: Number(data.invited) || 0,
        party: Number(data.party) || 0,
        sport: Number(data.sport) || 0,
        birthday: Number(data.birthday) || 0,
        directions: Number(data.directions) || 0,
        brigades: Number(data.brigades) || 0,
        brigade_days: Number(data.brigade_days) || 0
      };
      featuredId = typeof data.featured === 'string' && data.featured ? data.featured : null;
      earnedSet = new Set(Array.isArray(data.earned) ? data.earned : []);
      overall.hidden = false;
      grid.hidden = false;
      render();
      ctx.restoreScroll();
    }

    container.querySelector('#achRetry').addEventListener('click', () => {
      cache.delete('/api/achievements');
      load(true);
    });

    load(false);
    return () => {
      alive.value = false;
      grid.removeEventListener('click', onGridClick);
      grid.removeEventListener('pointermove', onPointerMove);
      grid.removeEventListener('pointerout', onPointerOut);
      grid.removeEventListener('pointerup', onPointerRelease);
      grid.removeEventListener('pointercancel', onPointerRelease);
      if (gyroHandler && tg && tg.DeviceOrientation && typeof tg.DeviceOrientation.stop === 'function') {
        try { tg.DeviceOrientation.stop(); } catch (err) {}
      }
      if (detailSheet && detailSheet.parentNode) detailSheet.parentNode.removeChild(detailSheet);
      if (actionSheet && actionSheet.parentNode) actionSheet.parentNode.removeChild(actionSheet);
    };
  }

  function registerTemplate() {
    const options = [
      'Военный', 'Инженерный', 'Педагогический', 'Биологии и экологии', 'Искусств и дизайна',
      'Истории, коммуникации и туризма', 'Математики и информатики', 'Психологии',
      'Физической культуры', 'Экономики и управления', 'Физико-технический', 'Филологический', 'Юридический'
    ].map(name => '<option value="' + name + '">' + name + '</option>').join('');
    const icon = markup => makeSvg(markup).outerHTML;
    return '<a class="btn btn-ghost back hidden" id="regBack" href="#/cabinet" aria-label="Назад">' + icon(ICON_BACK) + 'Назад</a>' +
      '<header class="top"><h1>Регистрация</h1><p id="hello">Ваш членский билет и контакты для связи</p>' +
      '<a class="btn btn-ghost switch-link" id="toLogin" href="#/login">Уже есть аккаунт? Войти</a></header>' +
      ticketMarkup('reg').replace(/id="regWrap"/, 'id="regWrap"').replace('id="regName"', 'id="regName"') +
      '<div class="progress"><div class="segs" id="segs"><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span></div><output id="progText">0 из 9</output></div>' +
      '<form id="regForm" novalidate>' +
      '<h2 class="section-title">Основное</h2><div class="group">' +
      '<div class="cell" data-field="full_name"><span class="ic">' + icon(ICON_PERSON) + '</span><div class="body"><label for="full_name">ФИО</label><textarea id="full_name" name="full_name" rows="1" autocomplete="name" placeholder="Иванов Иван Иванович"></textarea><div class="error"></div></div></div>' +
      '<div class="cell" data-field="brsm_ticket"><span class="ic">' + icon(ICON_TICKET) + '</span><div class="body"><label for="brsm_ticket">Номер билета БРСМ</label><input id="brsm_ticket" name="brsm_ticket" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="off" placeholder="734991"><div class="error"></div></div></div>' +
      '<div class="cell" data-field="phone"><span class="ic">' + icon(ICON_PHONE) + '</span><div class="body"><label for="phone">Телефон для связи</label><input id="phone" name="phone" type="tel" inputmode="tel" autocomplete="tel" placeholder="+375 (29) 123-45-67"><div class="error"></div></div></div>' +
      '<div class="cell" data-field="birth_date"><span class="ic">' + icon(ICON_CALENDAR) + '</span><div class="body"><label for="birth_date">Дата рождения</label><input id="birth_date" name="birth_date" type="date" autocomplete="bday" min="1900-01-01"><div class="error"></div></div></div>' +
      '</div>' +
      '<h2 class="section-title">Доступ к аккаунту</h2><div class="group">' +
      '<div class="cell" data-field="login"><span class="ic">' + icon(ICON_CARD) + '</span><div class="body"><label for="login">Логин</label><input id="login" name="login" autocomplete="username" autocapitalize="none" spellcheck="false" placeholder="ivanov.i"><div class="error"></div></div></div>' +
      '<div class="cell hidden" data-field="current_password" id="currentPasswordCell"><span class="ic">' + icon(ICON_LOCK) + '</span><div class="body"><label for="current_password">Текущий пароль</label><input id="current_password" name="current_password" type="password" autocomplete="current-password" placeholder="Введите текущий пароль"><div class="error"></div></div></div>' +
      '<div class="cell" data-field="password"><span class="ic">' + icon(ICON_LOCK) + '</span><div class="body"><label for="password">Пароль</label><input id="password" name="password" type="password" autocomplete="new-password" placeholder="Минимум 8 символов"><div class="error"></div></div></div>' +
      '</div>' +
      '<h2 class="section-title">Учёба</h2><div class="group">' +
      '<div class="cell" data-field="course"><span class="ic">' + icon(ICON_CALENDAR) + '</span><div class="body"><label>Курс</label><div class="course segmented" id="course" role="group" aria-label="Курс"><span class="thumb"></span>' +
      '<button type="button" data-v="1" aria-pressed="false">1</button><button type="button" data-v="2" aria-pressed="false">2</button><button type="button" data-v="3" aria-pressed="false">3</button><button type="button" data-v="4" aria-pressed="false">4</button><button type="button" data-v="5" aria-pressed="false">5</button></div><div class="error"></div></div></div>' +
      '<div class="cell" data-field="faculty"><span class="ic">' + icon(ICON_STUDY) + '</span><div class="body"><label for="faculty">Факультет</label><select id="faculty" name="faculty" class="is-empty"><option value="" disabled selected hidden>Выберите факультет</option>' + options + '</select><div class="error"></div></div></div>' +
      '<div class="cell" data-field="group_name"><span class="ic">' + icon(ICON_GROUP) + '</span><div class="body"><label for="group_name">Группа</label><input id="group_name" name="group_name" autocomplete="off" placeholder="СДП-ИИ-261"><div class="error"></div></div></div>' +
      '</div>' +
      '<div class="consent-wrap" data-field="consent"><label class="consent" for="consent"><input type="checkbox" id="consent" name="consent"><span class="box" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span><span class="consent-text">Я даю согласие на обработку моих персональных данных</span></label><div class="error"></div></div>' +
      '<div class="savebar"><button type="submit" class="btn btn-primary" id="save">Сохранить</button></div>' +
      '</form>';
  }

  function renderRegisterView(container, ctx) {
    const alive = { value: true };
    container.innerHTML = registerTemplate();
    const form = container.querySelector('#regForm');
    const saveBtn = container.querySelector('#save');
    const courseBox = container.querySelector('#course');
    const wrap = container.querySelector('#regWrap');
    const sweepEl = container.querySelector('#regSweep');
    const bars = container.querySelector('#regBars');
    const regName = container.querySelector('#regName');
    const regSpec = container.querySelector('#regSpec');
    const regTicket = container.querySelector('#regTicket');
    const regCourse = container.querySelector('#regCourse');
    const regGroup = container.querySelector('#regGroup');
    const regMeta = container.querySelector('#regMeta');
    const segs = container.querySelectorAll('#segs span');
    const progText = container.querySelector('#progText');
    const regBack = container.querySelector('#regBack');
    const toLogin = container.querySelector('#toLogin');
    const state = { course: '', hasPassword: false, canNotify: false, writeRequested: false, writePromise: null, hasProfile: false };
    let lastPhoneDigits = 0;
    let draftTimer = null;
    let draftDirty = false;
    let redirectTimer = null;
    let cleanupTilt = null;

    const hasAuth = () => !!authHeader;
    const cloud = (tg && tg.CloudStorage && (!tg.isVersionAtLeast || tg.isVersionAtLeast('6.9'))) ? tg.CloudStorage : null;

    function storageGet(key, cb) {
      let finished = false;
      const finish = value => { if (!finished) { finished = true; cb(value || null); } };
      if (cloud) {
        try {
          cloud.getItem(key, (err, value) => {
            if (!err && typeof value === 'string' && value) finish(value);
            else {
              let fallback = null;
              try { fallback = localStorage.getItem(key); } catch (e) {}
              finish(fallback);
            }
          });
          return;
        } catch (e) {}
      }
      let fallback = null;
      try { fallback = localStorage.getItem(key); } catch (e) {}
      finish(fallback);
    }
    function storageSet(key, value) {
      if (cloud) {
        try { cloud.setItem(key, value, () => {}); return; } catch (e) {}
      }
      try { localStorage.setItem(key, value); } catch (e) {}
    }
    function storageRemove(key) {
      if (cloud) {
        try { cloud.removeItem(key, () => {}); return; } catch (e) {}
      }
      try { localStorage.removeItem(key); } catch (e) {}
    }

    const DRAFT_KEY = 'brsm_reg_draft';
    function collectDraft() {
      return {
        full_name: form.full_name.value,
        brsm_ticket: form.brsm_ticket.value,
        phone: form.phone.value,
        birth_date: form.birth_date.value,
        login: form.login.value,
        course: state.course,
        faculty: form.faculty.value,
        group_name: form.group_name.value,
        consent: form.consent.checked
      };
    }
    function saveDraftNow() {
      clearTimeout(draftTimer);
      draftTimer = null;
      draftDirty = false;
      if (!hasAuth()) return;
      storageSet(DRAFT_KEY, JSON.stringify(collectDraft()));
    }
    function scheduleDraftSave() {
      if (!hasAuth()) return;
      draftDirty = true;
      clearTimeout(draftTimer);
      draftTimer = setTimeout(saveDraftNow, 350);
    }
    function clearDraft() {
      clearTimeout(draftTimer);
      draftTimer = null;
      draftDirty = false;
      storageRemove(DRAFT_KEY);
    }

    function autosize(area) {
      area.style.height = 'auto';
      area.style.height = area.scrollHeight + 'px';
    }
    function autosizeAll() {
      autosize(form.full_name);
    }

    const checks = {
      full_name: () => form.full_name.value.trim().split(/\s+/).filter(Boolean).length >= 2,
      brsm_ticket: () => /^\d{6}$/.test(form.brsm_ticket.value.trim()),
      phone: () => {
        const d = form.phone.value.replace(/\D/g, '');
        return d.length === 12 && d.startsWith('375');
      },
      birth_date: () => {
        const v = form.birth_date.value;
        return /^\d{4}-\d{2}-\d{2}$/.test(v) && v >= '1900-01-01' && v <= todayIsoDate();
      },
      course: () => !!state.course,
      faculty: () => !!form.faculty.value,
      group_name: () => !!form.group_name.value.trim(),
      login: () => /^[A-Za-z0-9_.-]{3,32}$/.test(form.login.value.trim()),
      password: () => {
        const v = form.password.value;
        return (state.hasPassword && !v) || (v.length >= 8 && v.length <= 72);
      }
    };

    function renderProgress() {
      const keys = Object.keys(checks);
      let done = 0;
      keys.forEach((k, i) => {
        const ok = checks[k]();
        if (ok) done++;
        if (segs[i]) segs[i].classList.toggle('on', ok);
      });
      progText.textContent = done === keys.length ? 'Всё заполнено' : done + ' из ' + keys.length;
    }

    function renderPass() {
      const name = form.full_name.value.trim();
      const ticket = form.brsm_ticket.value.trim();
      const group = form.group_name.value.trim();
      const faculty = form.faculty.value;
      regName.textContent = name || 'Фамилия Имя Отчество';
      regName.classList.toggle('empty', !name);
      regSpec.textContent = faculty;
      regTicket.textContent = ticket || '000000';
      regTicket.classList.toggle('empty', !ticket);
      renderBars(bars, ticket);
      bars.classList.toggle('empty', !ticket);
      regCourse.textContent = state.course + ' курс';
      regCourse.classList.toggle('hidden', !state.course);
      regGroup.textContent = group;
      regGroup.classList.toggle('hidden', !group);
      regMeta.style.display = state.course || group ? '' : 'none';
      renderProgress();
    }

    function clearError(field) {
      const cell = form.querySelector('[data-field="' + field + '"]');
      if (cell) cell.classList.remove('invalid');
    }
    function showError(field, text) {
      const cell = form.querySelector('[data-field="' + field + '"]');
      if (!cell) return;
      cell.classList.add('invalid');
      const errorNode = cell.querySelector('.error');
      if (errorNode) errorNode.textContent = text;
    }

    function setCourse(value) {
      state.course = String(value || '');
      courseBox.classList.toggle('has', !!state.course);
      if (state.course) courseBox.style.setProperty('--i', Number(state.course) - 1);
      courseBox.querySelectorAll('button').forEach(b => {
        b.setAttribute('aria-pressed', String(b.dataset.v === state.course));
      });
      clearError('course');
      renderPass();
    }

    function requestWriteAccess() {
      if (state.writeRequested && state.writePromise) return state.writePromise;
      if (state.writeRequested) return Promise.resolve(!!state.canNotify);
      state.writeRequested = true;
      if (!tg || typeof tg.requestWriteAccess !== 'function') return Promise.resolve(false);
      state.writePromise = new Promise(resolve => {
        let finished = false;
        const finish = granted => {
          state.canNotify = !!granted;
          if (!finished) {
            finished = true;
            resolve(!!granted);
          }
        };
        try {
          const result = tg.requestWriteAccess(granted => finish(granted));
          if (result && typeof result.then === 'function') result.then(granted => finish(granted)).catch(() => finish(false));
          setTimeout(() => finish(state.canNotify), 1200);
        } catch (err) {
          finish(false);
        }
      });
      return state.writePromise;
    }

    function validate() {
      const values = {
        full_name: form.full_name.value.trim(),
        brsm_ticket: form.brsm_ticket.value.trim(),
        phone: form.phone.value.trim(),
        birth_date: form.birth_date.value,
        faculty: form.faculty.value,
        group_name: form.group_name.value.trim(),
        course: state.course,
        login: form.login.value.trim(),
        password: form.password.value,
        current_password: form.current_password.value,
        consent: form.consent.checked,
        can_notify: !!state.canNotify
      };
      const messages = {
        full_name: 'Введите фамилию и имя',
        brsm_ticket: 'Введите 6 цифр номера билета',
        phone: 'Введите номер полностью',
        birth_date: 'Укажите дату рождения',
        course: 'Выберите курс',
        faculty: 'Выберите факультет',
        group_name: 'Укажите группу',
        login: 'Логин: 3–32 символа (латиница, цифры, . _ -)',
        password: 'Пароль: от 8 до 72 символов'
      };
      const errors = {};
      Object.keys(checks).forEach(k => {
        if (!checks[k]()) errors[k] = messages[k];
      });
      if (state.hasPassword && form.password.value && !form.current_password.value) {
        errors.current_password = 'Введите текущий пароль';
      }
      if (!form.consent.checked) {
        errors.consent = 'Необходимо согласие на обработку персональных данных';
      }
      return { values, errors };
    }

    function populateFromProfile(data) {
      ['full_name', 'brsm_ticket', 'group_name', 'birth_date'].forEach(k => {
        if (data[k]) form[k].value = data[k];
      });
      if (data.faculty) {
        form.faculty.value = data.faculty;
        form.faculty.classList.toggle('is-empty', !form.faculty.value);
      }
      if (data.phone) form.phone.value = formatPhoneDisplay(data.phone);
      lastPhoneDigits = form.phone.value.replace(/\D/g, '').length;
      if (data.login) form.login.value = data.login;
      state.hasPassword = !!data.has_password;
      state.canNotify = !!data.can_notify;
      if (state.canNotify) state.writeRequested = true;
      if (state.hasPassword) {
        form.password.placeholder = 'Оставьте пустым, чтобы не менять';
        container.querySelector('#currentPasswordCell').classList.remove('hidden');
      }
      if (data.full_name) form.consent.checked = true;
      if (data.course) setCourse(String(data.course));
      autosizeAll();
    }

    function restoreDraft() {
      storageGet(DRAFT_KEY, raw => {
        if (!alive.value) return;
        if (!raw) {
          renderPass();
          ctx.restoreScroll();
          return;
        }
        let d = null;
        try { d = JSON.parse(raw); } catch (e) {}
        if (!d || typeof d !== 'object') {
          renderPass();
          ctx.restoreScroll();
          return;
        }
        if (typeof d.full_name === 'string') form.full_name.value = d.full_name;
        if (typeof d.brsm_ticket === 'string') form.brsm_ticket.value = d.brsm_ticket.replace(/\D/g, '').slice(0, 6);
        if (typeof d.phone === 'string') form.phone.value = d.phone;
        lastPhoneDigits = form.phone.value.replace(/\D/g, '').length;
        if (typeof d.birth_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d.birth_date)) form.birth_date.value = d.birth_date;
        if (typeof d.login === 'string') form.login.value = d.login;
        if (typeof d.group_name === 'string') form.group_name.value = d.group_name;
        if (typeof d.faculty === 'string') {
          const valid = Array.from(form.faculty.options).some(o => o.value === d.faculty);
          if (valid) {
            form.faculty.value = d.faculty;
            form.faculty.classList.remove('is-empty');
          }
        }
        if (d.course && /^[1-5]$/.test(String(d.course))) setCourse(String(d.course));
        if (d.consent) form.consent.checked = true;
        autosizeAll();
        renderPass();
        ctx.restoreScroll();
      });
    }

    courseBox.addEventListener('click', e => {
      const btn = e.target.closest('button');
      if (btn) {
        setCourse(btn.dataset.v);
        scheduleDraftSave();
      }
    });
    form.full_name.addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        e.preventDefault();
        e.target.blur();
      }
    });
    form.faculty.addEventListener('change', () => {
      form.faculty.classList.toggle('is-empty', !form.faculty.value);
      scheduleDraftSave();
      renderPass();
    });
    form.consent.addEventListener('change', () => {
      clearError('consent');
      scheduleDraftSave();
      if (form.consent.checked) requestWriteAccess();
    });
    const onPageHide = () => { if (draftDirty) saveDraftNow(); };
    const onVisibility = () => { if (document.visibilityState === 'hidden' && draftDirty) saveDraftNow(); };
    window.addEventListener('pagehide', onPageHide);
    document.addEventListener('visibilitychange', onVisibility);

    form.addEventListener('input', e => {
      const cell = e.target.closest('.cell');
      if (cell) clearError(cell.dataset.field);
      if (e.target === form.brsm_ticket) {
        const digits = e.target.value.replace(/\D/g, '').slice(0, 6);
        if (e.target.value !== digits) e.target.value = digits;
      }
      if (e.target === form.phone) {
        const before = e.target.value.replace(/\D/g, '').length;
        let next = formatPhoneInput(e.target.value);
        if (e.inputType && e.inputType.startsWith('delete') && before === lastPhoneDigits && before > 0) {
          next = formatPhoneInput(e.target.value.replace(/\D/g, '').slice(0, -1));
        }
        e.target.value = next;
        lastPhoneDigits = next.replace(/\D/g, '').length;
      }
      if (e.target.tagName === 'TEXTAREA') autosize(e.target);
      scheduleDraftSave();
      renderPass();
    });

    form.addEventListener('submit', async e => {
      e.preventDefault();
      if (!hasAuth()) {
        showToast('Откройте приложение через Telegram', true);
        return;
      }
      const { values, errors } = validate();
      const keys = Object.keys(errors);
      form.querySelectorAll('.cell, .consent-wrap').forEach(c => c.classList.remove('invalid'));
      if (keys.length) {
        keys.forEach(k => showError(k, errors[k]));
        const first = form.querySelector('[data-field="' + keys[0] + '"]');
        if (first) first.scrollIntoView({ behavior: 'smooth', block: 'center' });
        haptic('error');
        return;
      }
      if (form.consent.checked) await requestWriteAccess();
      values.can_notify = !!state.canNotify;
      setLoading(saveBtn, true);
      let savedOk = false;
      try {
        const data = await apiJson('/api/profile', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(values)
        });
        if (!data.ok) throw new Error(data.error || 'Не удалось сохранить');
        clearDraft();
        invalidateCache('/api/me');
        invalidateCache('/api/profile');
        showToast('Данные сохранены');
        haptic('success');
        savedOk = true;
        setLoading(saveBtn, false);
        flashSuccess(saveBtn, 'Сохранено', 1100);
        redirectTimer = setTimeout(() => {
          if (alive.value) navigate('#/cabinet');
        }, 750);
      } catch (err) {
        if (err.status === 401) {
          showToast('Сессия истекла. Войдите заново', true);
        } else {
          showToast(err.message || 'Не удалось сохранить', true);
          const msg = err.message || '';
          if (state.hasPassword && form.password.value && /парол/i.test(msg)) showError('current_password', msg);
        }
        haptic('error');
      } finally {
        if (!savedOk) {
          setLoading(saveBtn, false);
          saveBtn.disabled = !hasAuth();
        }
      }
    });

    form.birth_date.max = todayIsoDate();
    cleanupTilt = bindTicketTilt(wrap, sweepEl, { strengthX: 9, strengthY: 7 });
    renderPass();

    async function init() {
      if (!tgUser || !tgUser.first_name) {
        if (!hasAuth()) container.querySelector('#hello').textContent = 'Откройте приложение через Telegram';
      } else {
        container.querySelector('#hello').textContent = 'Здравствуйте, ' + tgUser.first_name;
      }
      if (!hasAuth()) {
        saveBtn.disabled = true;
        renderPass();
        ctx.restoreScroll();
        return;
      }
      try {
        const cached = cacheGet('/api/me');
        let data;
        if (cached) data = cached.data;
        else {
          data = await apiJson('/api/me');
          cacheSet('/api/me', data);
        }
        if (!alive.value) return;
        if (data.profile_exists) {
          state.hasProfile = true;
          regBack.classList.remove('hidden');
          toLogin.classList.add('hidden');
          populateFromProfile(data);
          clearDraft();
        } else {
          if (tgUser) form.full_name.value = [tgUser.last_name, tgUser.first_name].filter(Boolean).join(' ');
          restoreDraft();
        }
        autosizeAll();
        ctx.restoreScroll();
      } catch (err) {
        if (!alive.value) return;
        if (err.status === 401) {
          if (token && !initData) setToken('');
          saveBtn.disabled = true;
          renderPass();
        } else {
          restoreDraft();
        }
      }
    }

    init();
    requestAnimationFrame(autosizeAll);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (alive.value) autosizeAll(); });

    return () => {
      alive.value = false;
      clearTimeout(redirectTimer);
      clearTimeout(draftTimer);
      if (draftDirty) saveDraftNow();
      window.removeEventListener('pagehide', onPageHide);
      document.removeEventListener('visibilitychange', onVisibility);
      if (cleanupTilt) cleanupTilt();
    };
  }

  function renderLoginView(container, ctx) {
    const alive = { value: true };
    const icon = markup => makeSvg(markup).outerHTML;
    container.innerHTML =
      '<a class="btn btn-ghost back" href="#/register" aria-label="Назад">' + icon(ICON_BACK) + 'Назад</a>' +
      '<header class="top"><h1>Вход</h1><p>Войдите с помощью логина и пароля, указанных при регистрации</p></header>' +
      '<form id="loginForm" novalidate>' +
      '<div class="group">' +
      '<div class="cell" data-field="login"><span class="ic">' + icon(ICON_CARD) + '</span><div class="body"><label for="login">Логин</label><input id="login" name="login" autocomplete="username" autocapitalize="none" spellcheck="false" placeholder="ivanov.i"><div class="error"></div></div></div>' +
      '<div class="cell" data-field="password"><span class="ic">' + icon(ICON_LOCK) + '</span><div class="body"><label for="password">Пароль</label><input id="password" name="password" type="password" autocomplete="current-password" placeholder="Ваш пароль"><div class="error"></div></div></div>' +
      '</div>' +
      '<p class="form-error" id="formError" role="alert"></p>' +
      '<button type="submit" class="btn btn-primary btn-block" id="submit">Войти</button>' +
      '<a class="btn btn-ghost switch-link" href="#/register">Нет аккаунта? Зарегистрироваться</a>' +
      '</form>';
    const form = container.querySelector('#loginForm');
    const formError = container.querySelector('#formError');
    const submitBtn = container.querySelector('#submit');
    const cloud = (tg && tg.CloudStorage && (!tg.isVersionAtLeast || tg.isVersionAtLeast('6.9'))) ? tg.CloudStorage : null;
    const DRAFT_KEY = 'brsm_login_draft';
    let draftTimer = null;
    let draftDirty = false;
    let lastSubmitted = false;

    function storageGet(key, cb) {
      let finished = false;
      const finish = value => { if (!finished) { finished = true; cb(value || null); } };
      if (cloud) {
        try {
          cloud.getItem(key, (err, value) => {
            if (!err && typeof value === 'string' && value) finish(value);
            else {
              let fallback = null;
              try { fallback = localStorage.getItem(key); } catch (e) {}
              finish(fallback);
            }
          });
          return;
        } catch (e) {}
      }
      let fallback = null;
      try { fallback = localStorage.getItem(key); } catch (e) {}
      finish(fallback);
    }
    function storageSet(key, value) {
      if (cloud) {
        try { cloud.setItem(key, value, () => {}); return; } catch (e) {}
      }
      try { localStorage.setItem(key, value); } catch (e) {}
    }
    function storageRemove(key) {
      if (cloud) {
        try { cloud.removeItem(key, () => {}); return; } catch (e) {}
      }
      try { localStorage.removeItem(key); } catch (e) {}
    }
    function saveDraftNow() {
      clearTimeout(draftTimer);
      draftTimer = null;
      draftDirty = false;
      const login = form.login.value.trim();
      if (login) storageSet(DRAFT_KEY, login);
      else storageRemove(DRAFT_KEY);
    }
    function scheduleDraftSave() {
      draftDirty = true;
      clearTimeout(draftTimer);
      draftTimer = setTimeout(saveDraftNow, 350);
    }
    const onPageHide = () => { if (draftDirty && !lastSubmitted) saveDraftNow(); };
    const onVisibility = () => { if (document.visibilityState === 'hidden' && draftDirty && !lastSubmitted) saveDraftNow(); };
    window.addEventListener('pagehide', onPageHide);
    document.addEventListener('visibilitychange', onVisibility);

    storageGet(DRAFT_KEY, savedLogin => {
      if (!alive.value || !savedLogin || form.login.value) return;
      form.login.value = savedLogin;
      form.password.focus();
    });

    function clearErrors() {
      form.querySelectorAll('.cell').forEach(c => c.classList.remove('invalid'));
      formError.textContent = '';
    }
    function showFieldError(field, text) {
      const cell = form.querySelector('[data-field="' + field + '"]');
      if (!cell) return;
      cell.classList.add('invalid');
      cell.querySelector('.error').textContent = text;
    }

    form.addEventListener('input', e => {
      const cell = e.target.closest('.cell');
      if (cell) cell.classList.remove('invalid');
      formError.textContent = '';
      if (e.target === form.login) scheduleDraftSave();
    });

    form.addEventListener('submit', async e => {
      e.preventDefault();
      clearErrors();
      const login = form.login.value.trim();
      const password = form.password.value;
      let firstInvalid = null;
      if (!login) {
        showFieldError('login', 'Введите логин');
        firstInvalid = firstInvalid || 'login';
      }
      if (!password) {
        showFieldError('password', 'Введите пароль');
        firstInvalid = firstInvalid || 'password';
      }
      if (firstInvalid) {
        form.querySelector('[data-field="' + firstInvalid + '"]').scrollIntoView({ behavior: 'smooth', block: 'center' });
        haptic('error');
        return;
      }
      setLoading(submitBtn, true);
      try {
        const response = await fetch('/api/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ login, password })
        });
        const data = await response.json().catch(() => ({}));
        if (debugEnabled) {
          const entry = { method: 'POST', path: '/api/login', status: response.status };
          debugState.lastApi = Object.assign({ t: Date.now() }, entry);
          recordDebug(debugState.api, entry);
        }
        if (response.ok && data.ok && data.token) {
          clearTimeout(draftTimer);
          draftDirty = false;
          lastSubmitted = true;
          storageRemove(DRAFT_KEY);
          setToken(data.token);
          cache.clear();
          haptic('success');
          navigate('#/cabinet');
        } else {
          formError.textContent = data.error || 'Не удалось войти';
          haptic('error');
        }
      } catch (err) {
        formError.textContent = 'Нет соединения. Попробуйте ещё раз';
        haptic('error');
      } finally {
        if (alive.value) setLoading(submitBtn, false);
      }
    });
    ctx.restoreScroll();
    return () => {
      alive.value = false;
      clearTimeout(draftTimer);
      if (draftDirty && !lastSubmitted) saveDraftNow();
      window.removeEventListener('pagehide', onPageHide);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }

  function openEventFormSheet(existing, onSaved) {
    const sheet = el('div', 'sheet org-form');
    sheet.setAttribute('role', 'dialog');
    sheet.setAttribute('aria-modal', 'true');
    const isEdit = !!existing;
    const head = sheetHeader(isEdit ? 'Изменить мероприятие' : 'Новое мероприятие', 'formTitle');
    const directionOptions = '<option value="">Без направления</option>' + Object.keys(EVENT_DIRECTIONS).map(key => '<option value="' + key + '">' + EVENT_DIRECTIONS[key] + '</option>').join('');
    const form = el('form');
    form.id = 'eventForm';
    form.noValidate = true;
    form.innerHTML =
      '<label class="field" for="fTitle"><span>Название</span><input id="fTitle" name="title" maxlength="100" placeholder="Новогодний бал" autocomplete="off"></label>' +
      '<label class="field" for="fDesc"><span>Описание</span><textarea id="fDesc" name="description" maxlength="1000" rows="3" placeholder="Что ждёт участников"></textarea></label>' +
      '<label class="field" for="fLocation"><span>Место</span><input id="fLocation" name="location" maxlength="120" placeholder="Актовый зал" autocomplete="off"></label>' +
      '<label class="field" for="fDirection"><span>Направление</span><select id="fDirection" name="direction">' + directionOptions + '</select></label>' +
      '<div class="form-row"><label class="field" for="fStart"><span>Начало</span><input id="fStart" name="starts_at" type="datetime-local"></label>' +
      '<label class="field" for="fEnd"><span>Окончание</span><input id="fEnd" name="ends_at" type="datetime-local"></label></div>' +
      '<p class="form-hint">Время указывается по Минску</p>' +
      '<label class="field" for="fCapacity"><span>Число мест (необязательно)</span><input id="fCapacity" name="capacity" type="number" min="1" max="5000" inputmode="numeric" placeholder="Без ограничения"></label>' +
      '<p class="form-error" id="formError" role="alert"></p>' +
      '<button type="submit" class="btn btn-primary" id="formSubmit">' + (isEdit ? 'Сохранить' : 'Создать') + '</button>';
    sheet.appendChild(el('div', 'grab'));
    sheet.appendChild(head);
    sheet.appendChild(form);
    sheet._onDismiss = () => {};

    const fTitle = form.querySelector('#fTitle');
    const fDesc = form.querySelector('#fDesc');
    const fLocation = form.querySelector('#fLocation');
    const fDirection = form.querySelector('#fDirection');
    const fStart = form.querySelector('#fStart');
    const fEnd = form.querySelector('#fEnd');
    const fCapacity = form.querySelector('#fCapacity');
    const formError = form.querySelector('#formError');
    const formSubmit = form.querySelector('#formSubmit');

    if (existing) {
      fTitle.value = existing.title;
      fDesc.value = existing.description || '';
      fLocation.value = existing.location;
      fDirection.value = existing.direction && EVENT_DIRECTIONS[existing.direction] ? existing.direction : '';
      fStart.value = toMinskInput(existing.starts_at);
      fEnd.value = toMinskInput(existing.ends_at);
      fCapacity.value = existing.capacity != null ? String(existing.capacity) : '';
    }

    form.addEventListener('submit', async e => {
      e.preventDefault();
      if (formSubmit.classList.contains('is-loading') || formSubmit.classList.contains('is-success')) return;
      formError.textContent = '';
      const payload = {
        title: fTitle.value.trim(),
        description: fDesc.value.trim(),
        location: fLocation.value.trim(),
        direction: fDirection.value || null,
        starts_at: minskInputToIso(fStart.value),
        ends_at: fEnd.value ? minskInputToIso(fEnd.value) : null,
        capacity: fCapacity.value.trim() === '' ? null : Number(fCapacity.value.trim())
      };
      setLoading(formSubmit, true);
      try {
        const data = await apiJson(isEdit ? '/api/admin/events/' + existing.id : '/api/admin/events', {
          method: isEdit ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        setLoading(formSubmit, false);
        invalidateCache('/api/events');
        flashSuccess(formSubmit, 'Сохранено', 1100);
        showToast(isEdit ? 'Мероприятие обновлено' : 'Мероприятие создано');
        if (typeof onSaved === 'function') onSaved(data.event);
        setTimeout(() => closeSheet(sheet), 600);
      } catch (err) {
        setLoading(formSubmit, false);
        formError.textContent = err.message || 'Не удалось сохранить мероприятие';
        haptic('error');
      }
    });

    openSheet(sheet);
    return sheet;
  }

  function openSignupsSheet(eventId, title) {
    const sheet = el('div', 'sheet');
    sheet.setAttribute('role', 'dialog');
    sheet.setAttribute('aria-modal', 'true');
    sheet.appendChild(el('div', 'grab'));
    sheet.appendChild(sheetHeader('Участники', 'signupsTitle'));
    const sub = el('p', 'sheet-sub', 'Загружаем список участников…');
    const list = el('div', 'signups-list');
    const error = el('p', 'form-error');
    const copyBtn = el('button', 'btn btn-secondary btn-block');
    copyBtn.type = 'button';
    copyBtn.disabled = true;
    copyBtn.appendChild(makeSvg(ICON_COPY));
    copyBtn.appendChild(document.createTextNode('Скопировать список'));
    sheet.appendChild(sub);
    sheet.appendChild(list);
    sheet.appendChild(error);
    sheet.appendChild(copyBtn);
    sheet._onDismiss = () => {};

    let signups = [];

    function renderRows() {
      list.textContent = '';
      if (!signups.length) {
        list.appendChild(el('div', 'signups-empty', 'Пока никто не записался'));
        copyBtn.disabled = true;
        return;
      }
      copyBtn.disabled = false;
      signups.forEach(item => {
        const row = el('div', 'signup-row');
        row.appendChild(el('strong', '', item.full_name || 'Профиль не заполнен'));
        const parts = [];
        if (item.group_name) parts.push(item.group_name);
        if (item.course) parts.push(item.course + ' курс');
        if (item.phone) parts.push(formatPhoneDisplay(item.phone));
        row.appendChild(el('span', '', parts.join(' · ') || 'Нет данных'));
        list.appendChild(row);
      });
    }

    function signupsText() {
      return signups.map((item, i) => {
        const parts = [];
        if (item.group_name) parts.push(item.group_name);
        if (item.course) parts.push(item.course + ' курс');
        if (item.phone) parts.push(formatPhoneDisplay(item.phone));
        return (i + 1) + '. ' + (item.full_name || 'Профиль не заполнен') + (parts.length ? ' — ' + parts.join(', ') : '');
      }).join('\n');
    }

    async function copyText(text) {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        try {
          await navigator.clipboard.writeText(text);
          return true;
        } catch (err) {}
      }
      try {
        const area = document.createElement('textarea');
        area.value = text;
        area.setAttribute('readonly', '');
        area.style.position = 'fixed';
        area.style.opacity = '0';
        document.body.appendChild(area);
        area.select();
        const ok = document.execCommand('copy');
        area.remove();
        return ok;
      } catch (err) {
        return false;
      }
    }

    copyBtn.addEventListener('click', async () => {
      if (!signups.length) return;
      const ok = await copyText(signupsText());
      if (ok) {
        haptic('success');
        showToast('Список скопирован');
        flashSuccess(copyBtn, 'Скопировано', 1500);
      } else {
        haptic('error');
        showToast('Не удалось скопировать список', true);
      }
    });

    openSheet(sheet);
    apiJson('/api/admin/events/' + eventId + '/signups').then(data => {
      signups = Array.isArray(data.signups) ? data.signups : [];
      sub.textContent = (title ? title + ' · ' : '') + 'Записалось: ' + signups.length + ' ' + pluralPeople(signups.length);
      renderRows();
    }).catch(err => {
      sub.textContent = '';
      error.textContent = err.message || 'Не удалось загрузить участников';
      haptic('error');
    });
    return sheet;
  }

  function openOrgMenu(event, callbacks) {
    const sheet = el('div', 'sheet');
    sheet.setAttribute('role', 'dialog');
    sheet.setAttribute('aria-modal', 'true');
    sheet.appendChild(el('div', 'grab'));
    sheet.appendChild(sheetHeader(event.title, 'orgTitle'));
    const actions = el('div', 'sheet-actions vertical');
    const editBtn = el('button', 'btn btn-secondary', 'Изменить');
    editBtn.type = 'button';
    const signupsBtn = el('button', 'btn btn-secondary', 'Список участников');
    signupsBtn.type = 'button';
    const finished = isEventFinished(event);
    const cancelBtn = el('button', 'btn btn-danger', event.status === 'cancelled' ? 'Мероприятие отменено' : (finished ? 'Мероприятие завершено' : 'Отменить мероприятие'));
    cancelBtn.type = 'button';
    cancelBtn.disabled = event.status === 'cancelled' || finished;
    actions.appendChild(editBtn);
    actions.appendChild(signupsBtn);
    actions.appendChild(cancelBtn);
    sheet.appendChild(actions);
    sheet._onDismiss = () => {};

    editBtn.addEventListener('click', () => {
      closeSheet(sheet);
      openEventFormSheet(event, updated => {
        if (callbacks && typeof callbacks.onChanged === 'function') callbacks.onChanged(updated);
      });
    });
    signupsBtn.addEventListener('click', () => {
      closeSheet(sheet);
      openSignupsSheet(event.id, event.title);
    });
    cancelBtn.addEventListener('click', async () => {
      if (event.status === 'cancelled' || isEventFinished(event)) return;
      const confirmed = await openConfirm({
        title: 'Отменить мероприятие?',
        text: 'Участники увидят пометку «Отменено». Список записавшихся сохранится для истории.',
        okLabel: 'Отменить мероприятие',
        cancelLabel: 'Оставить'
      });
      if (!confirmed) return;
      const okBtn = sheet.querySelector('#confirmOk') || document.querySelector('#confirmOk');
      try {
        const data = await apiJson('/api/admin/events/' + event.id + '/cancel', { method: 'POST' });
        invalidateCache('/api/events');
        closeSheet(sheet);
        showToast('Мероприятие отменено');
        haptic('success');
        if (callbacks && typeof callbacks.onChanged === 'function') callbacks.onChanged(data.event);
      } catch (err) {
        showToast(err.message || 'Не удалось отменить мероприятие', true);
        haptic('error');
      }
    });
    openSheet(sheet);
    return sheet;
  }

  function fillSignupButton(btn, ev, primary) {
    btn.className = 'btn' + (primary ? '' : ' btn-sm');
    btn.textContent = '';
    btn.disabled = false;
    if (ev.status === 'cancelled') {
      btn.classList.add('btn-secondary');
      btn.textContent = 'Отменено';
      btn.disabled = true;
    } else if (isPast(ev.starts_at)) {
      btn.classList.add('btn-secondary');
      btn.textContent = 'Завершено';
      btn.disabled = true;
    } else if (ev.i_am_going) {
      btn.classList.add('btn-success');
      btn.appendChild(makeSvg(ICON_CHECK));
      btn.appendChild(document.createTextNode('Вы идёте'));
    } else if (ev.capacity != null && ev.going_count >= ev.capacity) {
      btn.classList.add('btn-secondary');
      btn.textContent = 'Мест нет';
      btn.disabled = true;
    } else {
      btn.classList.add(primary ? 'btn-primary' : 'btn-secondary');
      btn.textContent = 'Иду';
    }
  }

  function renderEventsListView(container, ctx) {
    const alive = { value: true };
    let scope = window.__brsmEventsScope || 'upcoming';
    let events = [];
    let isAdmin = false;
    let loadSeq = 0;
    const pendingEvents = new Set();
    let fab = null;
    let scopeRestored = false;

    container.innerHTML =
      '<header class="top"><h1>Мероприятия</h1><p>Предстоящие мероприятия и конкурсы БРСМ</p></header>' +
      '<div class="segmented events-filter" id="filter" role="tablist" aria-label="Фильтр мероприятий">' +
      '<span class="segmented-thumb" aria-hidden="true"></span>' +
      '<button type="button" role="tab" data-scope="upcoming" aria-selected="true" aria-pressed="true" class="active">Ближайшие</button>' +
      '<button type="button" role="tab" data-scope="mine" aria-selected="false" aria-pressed="false">Мои</button>' +
      '<button type="button" role="tab" data-scope="past" aria-selected="false" aria-pressed="false">Прошедшие</button>' +
      '</div>' +
      '<div class="events-counter hidden" id="eventsCounter" aria-live="polite"></div>' +
      '<section class="state hidden" id="eventsGate"><strong>Требуется вход</strong><span>Откройте приложение через Telegram или войдите по логину и паролю.</span><a class="btn btn-primary" href="#/login">Войти</a></section>' +
      '<section class="state hidden" id="eventsError"><strong>Не удалось загрузить мероприятия</strong><span id="eventsErrorText">Проверьте соединение и попробуйте ещё раз.</span><div class="state-actions"><button type="button" class="btn btn-secondary" id="eventsRetry">Повторить</button><a class="btn btn-secondary" id="eventsSupport" href="' + supportUrl({ type: 'bug', screen: 'events', code: 'NO_CONNECTION' }) + '">Написать в поддержку</a></div></section>' +
      '<div class="events-list" id="eventsList" aria-live="polite"></div>' +
      '<section class="state hidden" id="eventsEmpty"><strong id="eventsEmptyTitle">Ничего не запланировано</strong><span id="eventsEmptyText">Пока нет запланированных мероприятий. Загляните позже</span></section>';

    const filter = container.querySelector('#filter');
    const counter = container.querySelector('#eventsCounter');
    const list = container.querySelector('#eventsList');
    const empty = container.querySelector('#eventsEmpty');
    const emptyTitle = container.querySelector('#eventsEmptyTitle');
    const emptyText = container.querySelector('#eventsEmptyText');
    const gate = container.querySelector('#eventsGate');
    const errorState = container.querySelector('#eventsError');
    const errorText = container.querySelector('#eventsErrorText');

    fab = document.createElement('button');
    fab.type = 'button';
    fab.className = 'btn-fab hidden';
    fab.id = 'fab';
    fab.setAttribute('aria-label', 'Создать мероприятие');
    fab.appendChild(makeSvg(ICON_PLUS));
    fab.addEventListener('click', () => {
      openEventFormSheet(null, saved => {
        invalidateCache('/api/events');
        loadEvents(true, true);
      });
    });
    document.body.appendChild(fab);

    function selectScope(next) {
      scope = next;
      window.__brsmEventsScope = next;
      const buttons = Array.from(filter.querySelectorAll('button[data-scope]'));
      const idx = Math.max(0, buttons.findIndex(b => b.dataset.scope === scope));
      filter.style.setProperty('--seg-count', String(buttons.length));
      filter.style.setProperty('--seg-index', String(idx));
      buttons.forEach((btn, i) => {
        const active = i === idx;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-selected', String(active));
        btn.setAttribute('aria-pressed', String(active));
      });
    }

    function updateEmpty() {
      if (scope === 'upcoming') {
        emptyTitle.textContent = 'Ничего не запланировано';
        emptyText.textContent = 'Пока нет запланированных мероприятий. Загляните позже';
      } else if (scope === 'mine') {
        emptyTitle.textContent = 'Вы пока никуда не записались';
        emptyText.textContent = 'Выберите мероприятие во вкладке «Ближайшие» и нажмите «Иду»';
      } else {
        emptyTitle.textContent = 'Прошедших мероприятий пока нет';
        emptyText.textContent = 'Здесь появятся мероприятия, которые уже прошли';
      }
    }

    function findEvent(id) {
      return events.find(ev => ev.id === Number(id));
    }

    function buildBadge(text, cls) {
      return el('span', 'event-badge ' + cls, text);
    }

    function buildCard(ev) {
      const card = el('article', 'event-card' + (ev.status === 'cancelled' ? ' cancelled' : ''));
      card.dataset.id = String(ev.id);
      const open = el('a', 'event-open');
      open.href = '#/events/' + ev.id;
      open.setAttribute('aria-label', 'Открыть описание: ' + ev.title);
      const dateBlock = el('span', 'event-date');
      const parts = zonedParts(ev.starts_at);
      dateBlock.appendChild(el('b', '', parts.day));
      dateBlock.appendChild(el('span', '', MONTHS_SHORT[parts.month - 1]));
      open.appendChild(dateBlock);
      const body = el('span', 'event-body');
      const badges = el('span', 'event-badges');
      if (ev.status === 'cancelled') badges.appendChild(buildBadge('Отменено', 'cancel'));
      else if (scope !== 'past') {
        const rel = relativeDay(ev.starts_at);
        if (rel) badges.appendChild(buildBadge(rel, rel === 'Сегодня' ? 'today' : 'soon'));
      }
      const directionText = eventDirectionLabel(ev.direction);
      if (directionText) badges.appendChild(buildBadge(directionText, 'direction'));
      if (badges.childNodes.length) body.appendChild(badges);
      body.appendChild(el('strong', 'event-title', ev.title));
      const meta = el('span', 'event-meta');
      const timeItem = el('span', 'meta-item');
      timeItem.appendChild(makeSvg(ICON_CLOCK));
      timeItem.appendChild(document.createTextNode(formatTimeRange(ev)));
      const placeItem = el('span', 'meta-item');
      placeItem.appendChild(makeSvg(ICON_PIN));
      placeItem.appendChild(document.createTextNode(ev.location));
      meta.appendChild(timeItem);
      meta.appendChild(placeItem);
      body.appendChild(meta);
      open.appendChild(body);
      card.appendChild(open);

      const foot = el('div', 'event-foot');
      foot.appendChild(el('span', 'event-going', 'Идут: ' + ev.going_count));
      const actions = el('div', 'event-actions');
      const signupBtn = el('button', 'btn btn-sm btn-secondary', 'Иду');
      signupBtn.type = 'button';
      signupBtn.dataset.action = 'signup';
      fillSignupButton(signupBtn, ev, false);
      signupBtn.addEventListener('click', e => {
        e.stopPropagation();
        if (signupBtn.disabled || pendingEvents.has(ev.id)) return;
        if (ev.i_am_going) confirmCancelSignup(ev.id);
        else doSignup(ev.id);
      });
      actions.appendChild(signupBtn);
      if (isAdmin) {
        const menuBtn = el('button', 'btn-icon event-org-btn');
        menuBtn.type = 'button';
        menuBtn.setAttribute('aria-label', 'Меню организатора: ' + ev.title);
        menuBtn.appendChild(makeSvg(ICON_DOTS));
        menuBtn.addEventListener('click', e => {
          e.stopPropagation();
          const current = findEvent(ev.id) || ev;
          openOrgMenu(current, {
            onChanged: updated => {
              if (updated) applyServerEvent(updated);
              invalidateCache('/api/events');
              renderList();
              loadEvents(false, true);
            }
          });
        });
        actions.appendChild(menuBtn);
      }
      foot.appendChild(actions);
      card.appendChild(foot);
      return card;
    }

    function setCounter(count) {
      counter.textContent = '';
      const value = el('strong', '', String(count));
      counter.appendChild(value);
      counter.appendChild(document.createTextNode(' ' + pluralEvents(count)));
      counter.classList.remove('hidden');
    }

    function renderList() {
      list.textContent = '';
      if (!events.length) {
        list.classList.add('hidden');
        errorState.classList.add('hidden');
        updateEmpty();
        setCounter(0);
        empty.classList.remove('hidden');
        return;
      }
      empty.classList.add('hidden');
      errorState.classList.add('hidden');
      gate.classList.add('hidden');
      list.classList.remove('hidden');
      setCounter(events.length);
      events.forEach(ev => list.appendChild(buildCard(ev)));
      if (!scopeRestored) {
        scopeRestored = true;
      }
      ctx.restoreScroll();
    }

    function applyServerEvent(updated) {
      if (!updated) return;
      const idx = events.findIndex(ev => ev.id === updated.id);
      if (idx >= 0) events[idx] = updated;
      invalidateCache('/api/events');
    }

    async function doSignup(id) {
      if (pendingEvents.has(id)) return;
      const ev = findEvent(id);
      if (!ev || ev.i_am_going) return;
      if (ev.status === 'cancelled' || isPast(ev.starts_at)) return;
      if (ev.capacity != null && ev.going_count >= ev.capacity) {
        showToast('Свободных мест не осталось', true);
        return;
      }
      pendingEvents.add(id);
      const prev = { i_am_going: ev.i_am_going, going_count: ev.going_count };
      ev.i_am_going = true;
      ev.going_count += 1;
      renderList();
      try {
        const data = await apiJson('/api/events/' + id + '/signup', { method: 'POST' });
        if (!alive.value) return;
        applyServerEvent(data.event);
        renderList();
        haptic('success');
        showToast('Вы записались на мероприятие');
      } catch (err) {
        if (!alive.value) return;
        const current = findEvent(id) || ev;
        current.i_am_going = prev.i_am_going;
        current.going_count = prev.going_count;
        renderList();
        haptic('error');
        showToast(err.message || 'Не удалось записаться', true);
      } finally {
        pendingEvents.delete(id);
      }
    }

    async function doCancelSignup(id) {
      if (pendingEvents.has(id)) return;
      const ev = findEvent(id);
      if (!ev || !ev.i_am_going) return;
      pendingEvents.add(id);
      const prev = { i_am_going: ev.i_am_going, going_count: ev.going_count };
      ev.i_am_going = false;
      ev.going_count = Math.max(0, ev.going_count - 1);
      renderList();
      try {
        const data = await apiJson('/api/events/' + id + '/signup', { method: 'DELETE' });
        if (!alive.value) return;
        applyServerEvent(data.event);
        renderList();
        haptic('success');
        showToast('Запись отменена');
      } catch (err) {
        if (!alive.value) return;
        const current = findEvent(id) || ev;
        current.i_am_going = prev.i_am_going;
        current.going_count = prev.going_count;
        renderList();
        haptic('error');
        showToast(err.message || 'Не удалось отменить запись', true);
      } finally {
        pendingEvents.delete(id);
      }
    }

    function confirmCancelSignup(id) {
      if (pendingEvents.has(id)) return;
      const ev = findEvent(id);
      if (!ev) return;
      openConfirm({
        title: 'Отменить запись?',
        text: 'Вы больше не будете указаны среди участников мероприятия «' + ev.title + '».',
        okLabel: 'Отменить запись',
        cancelLabel: 'Оставить'
      }).then(ok => {
        if (ok) doCancelSignup(id);
      });
    }

    function renderSkeletons() {
      list.classList.remove('hidden');
      empty.classList.add('hidden');
      errorState.classList.add('hidden');
      gate.classList.add('hidden');
      counter.classList.add('hidden');
      list.innerHTML = skeletonCards(3);
    }

    async function loadEvents(force, silent) {
      if (!authHeader) {
        list.classList.add('hidden');
        empty.classList.add('hidden');
        errorState.classList.add('hidden');
        counter.classList.add('hidden');
        gate.classList.remove('hidden');
        return;
      }
      const key = '/api/events?scope=' + scope;
      const cached = cacheGet(key);
      const seq = ++loadSeq;
      if (cached) {
        events = Array.isArray(cached.data.events) ? cached.data.events : [];
        renderList();
        ctx.restoreScroll();
        if (!force && isCacheFresh(cached)) return;
      } else if (!silent) {
        renderSkeletons();
      }
      try {
        const data = await apiJson('/api/events?scope=' + encodeURIComponent(scope));
        if (seq !== loadSeq || !alive.value) return;
        cacheSet(key, data);
        events = Array.isArray(data.events) ? data.events : [];
        renderList();
        ctx.restoreScroll();
      } catch (err) {
        if (seq !== loadSeq || !alive.value) return;
        if (err.status === 401) {
          if (token && !initData) setToken('');
          list.classList.add('hidden');
          empty.classList.add('hidden');
          errorState.classList.add('hidden');
          counter.classList.add('hidden');
          gate.classList.remove('hidden');
          return;
        }
        if (!cached) {
          list.textContent = '';
          list.classList.add('hidden');
          empty.classList.add('hidden');
          counter.classList.add('hidden');
          errorText.textContent = err.message || 'Проверьте соединение и попробуйте ещё раз.';
          setSupportErrorLink(container, 'eventsSupport', 'events', err);
          errorState.classList.remove('hidden');
        } else {
          showToast('Не удалось обновить мероприятия', true);
        }
      }
    }

    filter.addEventListener('click', e => {
      const btn = e.target.closest('button[data-scope]');
      if (!btn || btn.dataset.scope === scope) return;
      selectScope(btn.dataset.scope);
      window.scrollTo(0, 0);
      events = [];
      scopeRestored = false;
      loadEvents(false, false);
    });
    container.querySelector('#eventsRetry').addEventListener('click', () => {
      cache.delete('/api/events?scope=' + scope);
      loadEvents(true, false);
    });

    function loadMe() {
      const cached = cacheGet('/api/me');
      if (cached) {
        isAdmin = hasRole(cached.data, 'organizer');
        fab.classList.toggle('hidden', !isAdmin);
        if (isCacheFresh(cached)) {
          renderList();
          return;
        }
      }
      apiJson('/api/me').then(data => {
        if (!alive.value) return;
        cacheSet('/api/me', data);
        isAdmin = hasRole(data, 'organizer');
        fab.classList.toggle('hidden', !isAdmin);
        updateTabbar(currentRoute());
        renderList();
      }).catch(() => {});
    }

    selectScope(scope);
    loadMe();
    loadEvents(false, false);
    return () => {
      alive.value = false;
      pendingEvents.clear();
      if (fab && fab.parentNode) fab.parentNode.removeChild(fab);
    };
  }

  function renderEventDetailView(container, params, ctx) {
    const alive = { value: true };
    const eventId = Number(params.id);
    let ev = null;
    let isAdmin = false;
    const pending = { value: false };
    let adminBtn = null;
    let signupBtn = null;
    let calendarBtn = null;
    let detailCard = null;

    container.innerHTML =
      '<a class="btn btn-ghost back event-detail-back" href="#/events" aria-label="Назад">' + makeSvg(ICON_BACK).outerHTML + 'Назад</a>' +
      '<header class="top"><h1>Мероприятие</h1><p>Подробности и запись</p></header>' +
      '<div id="detailLoading" class="skel-list"><div class="skel-card"><div class="skeleton skel-date"></div><div class="skel-lines"><div class="skeleton skel-line w60"></div><div class="skeleton skel-line w85"></div><div class="skeleton skel-line w40"></div></div></div></div>' +
      '<section class="state hidden" id="detailGate"><strong>Требуется вход</strong><span>Откройте приложение через Telegram или войдите по логину и паролю.</span><a class="btn btn-primary" href="#/login">Войти</a></section>' +
      '<section class="state hidden" id="detailError"><strong>Не удалось загрузить мероприятие</strong><span id="detailErrorText">Проверьте соединение и попробуйте ещё раз.</span><div class="state-actions"><button type="button" class="btn btn-secondary" id="detailRetry">Повторить</button><a class="btn btn-secondary" id="detailSupport" href="' + supportUrl({ type: 'bug', screen: 'event', code: 'NO_CONNECTION' }) + '">Написать в поддержку</a></div></section>' +
      '<article class="event-detail hidden" id="detailCard"></article>';

    const loading = container.querySelector('#detailLoading');
    const gate = container.querySelector('#detailGate');
    const errorState = container.querySelector('#detailError');
    const errorText = container.querySelector('#detailErrorText');
    detailCard = container.querySelector('#detailCard');

    function renderDetail() {
      detailCard.textContent = '';
      if (!ev) return;
      const badges = el('div', 'event-badges');
      if (ev.status === 'cancelled') badges.appendChild(el('span', 'event-badge cancel', 'Отменено'));
      else {
        const rel = relativeDay(ev.starts_at);
        if (rel) badges.appendChild(el('span', 'event-badge ' + (rel === 'Сегодня' ? 'today' : 'soon'), rel));
      }
      const directionText = eventDirectionLabel(ev.direction);
      if (directionText) badges.appendChild(el('span', 'event-badge direction', directionText));
      detailCard.appendChild(badges);
      const title = el('h2', ev.status === 'cancelled' ? 'event-detail-title-cancelled' : '', ev.title);
      detailCard.appendChild(title);
      detailCard.appendChild(el('p', 'sheet-date', formatFullDate(ev.starts_at)));
      const meta = el('div', 'sheet-meta');
      const place = el('span', 'meta-item');
      place.appendChild(makeSvg(ICON_PIN));
      place.appendChild(document.createTextNode(ev.location));
      const time = el('span', 'meta-item');
      time.appendChild(makeSvg(ICON_CLOCK));
      time.appendChild(document.createTextNode(formatTimeRange(ev)));
      const people = el('span', 'meta-item');
      people.appendChild(makeSvg(ICON_USERS));
      people.appendChild(document.createTextNode(ev.capacity != null ? 'Идут: ' + ev.going_count + ' из ' + ev.capacity : 'Идут: ' + ev.going_count));
      meta.appendChild(place);
      meta.appendChild(time);
      meta.appendChild(people);
      detailCard.appendChild(meta);
      const desc = el('p', ev.description ? 'sheet-desc' : 'sheet-desc muted', ev.description || 'Описание не указано');
      detailCard.appendChild(desc);
      const places = el('div', 'sheet-places');
      if (ev.status === 'cancelled') places.textContent = 'Мероприятие отменено организатором';
      else if (ev.capacity != null) {
        const left = Math.max(0, ev.capacity - ev.going_count);
        places.textContent = left > 0 ? 'Свободных мест: ' + left + ' из ' + ev.capacity : 'Свободных мест нет';
      } else places.textContent = 'Количество мест не ограничено';
      detailCard.appendChild(places);
      const actions = el('div', 'detail-actions');
      signupBtn = el('button', 'btn btn-primary', 'Иду');
      signupBtn.type = 'button';
      signupBtn.id = 'detailSignup';
      fillSignupButton(signupBtn, ev, true);
      signupBtn.addEventListener('click', () => {
        if (signupBtn.disabled || pending.value) return;
        if (ev.i_am_going) confirmCancel(); else signup();
      });
      actions.appendChild(signupBtn);
      const teamBtn = el('button', 'btn btn-secondary');
      teamBtn.type = 'button';
      teamBtn.id = 'detailTeamSignup';
      teamBtn.appendChild(makeSvg(ICON_USERS));
      teamBtn.appendChild(document.createTextNode('Записаться командой'));
      teamBtn.disabled = ev.status === 'cancelled' || isPast(ev.starts_at);
      teamBtn.addEventListener('click', () => openTeamSignupSheet());
      actions.appendChild(teamBtn);
      calendarBtn = el('button', 'btn btn-secondary');
      calendarBtn.type = 'button';
      calendarBtn.id = 'detailCalendar';
      calendarBtn.appendChild(makeSvg(ICON_CALENDAR));
      calendarBtn.appendChild(document.createTextNode('Добавить в календарь'));
      calendarBtn.disabled = ev.status === 'cancelled';
      calendarBtn.addEventListener('click', () => openExternal(calendarUrl(ev)));
      actions.appendChild(calendarBtn);
      adminBtn = el('button', 'btn btn-secondary', 'Управление мероприятием');
      adminBtn.type = 'button';
      adminBtn.id = 'detailAdmin';
      adminBtn.classList.toggle('hidden', !isAdmin);
      adminBtn.addEventListener('click', () => {
        openOrgMenu(ev, {
          onChanged: updated => {
            if (updated) {
              ev = updated;
              cacheSet('/api/events/item/' + eventId, updated);
              renderDetail();
            }
            invalidateCache('/api/events');
          }
        });
      });
      actions.appendChild(adminBtn);
      detailCard.appendChild(actions);
      loading.classList.add('hidden');
      gate.classList.add('hidden');
      errorState.classList.add('hidden');
      detailCard.classList.remove('hidden');
      ctx.restoreScroll();
    }

    function parseTeamTickets(raw) {
      const parts = String(raw || '').split(/[\s,;]+/).map(value => value.trim()).filter(Boolean);
      if (!parts.length) return { tickets: [], error: 'Введите номера билетов' };
      const tickets = [];
      for (const part of parts) {
        if (!/^\d{6}$/.test(part)) return { tickets: [], error: 'Номера билетов должны состоять из 6 цифр' };
        if (!tickets.includes(part)) tickets.push(part);
      }
      if (tickets.length > 20) return { tickets: [], error: 'Слишком много участников: максимум 20' };
      return { tickets: tickets, error: '' };
    }

    function teamMemberDetails(member) {
      const parts = [];
      if (member.group_name) parts.push(member.group_name);
      if (member.brsm_ticket) parts.push('Билет ' + member.brsm_ticket);
      return parts.join(' · ');
    }

    function openTeamSignupSheet() {
      if (!ev || pending.value) return;
      const sheet = el('div', 'sheet org-form team-signup-sheet');
      sheet.setAttribute('role', 'dialog');
      sheet.setAttribute('aria-modal', 'true');
      sheet.setAttribute('aria-labelledby', 'teamShipTitle');
      sheet.appendChild(el('div', 'grab'));
      sheet.appendChild(sheetHeader('Командная запись', 'teamShipTitle'));
      sheet.appendChild(el('p', 'sheet-sub', 'Вы и участники с указанными номерами билетов будете записаны на мероприятие «' + ev.title + '».'));
      const roster = el('section', 'team-members hidden');
      roster.id = 'teamMembers';
      roster.appendChild(el('h3', 'team-members-title', 'Вы записали на мероприятие'));
      const rosterList = el('div', 'team-members-list');
      rosterList.id = 'teamMembersList';
      roster.appendChild(rosterList);
      sheet.appendChild(roster);
      const form = el('form');
      form.noValidate = true;
      form.innerHTML = '<label class="field" for="teamTickets"><span>Номера билетов участников</span><textarea id="teamTickets" name="tickets" rows="3" inputmode="numeric" autocomplete="off" placeholder="Например: 734991, 735002"></textarea></label>' +
        '<p class="form-hint">Введите 6-значные номера билетов через запятую, пробел или с новой строки</p>' +
        '<p class="form-error" id="teamError" role="alert"></p>' +
        '<button type="submit" class="btn btn-primary" id="teamSubmit">Записаться командой</button>';
      sheet.appendChild(form);
      sheet._onDismiss = () => {};
      const textarea = form.querySelector('#teamTickets');
      const errorEl = form.querySelector('#teamError');
      const submitBtn = form.querySelector('#teamSubmit');
      let members = [];
      let membersBusy = false;

      function renderMembers() {
        rosterList.textContent = '';
        if (!members.length) {
          roster.classList.add('hidden');
          return;
        }
        roster.classList.remove('hidden');
        members.forEach(member => {
          const row = el('div', 'team-member');
          row.dataset.ticket = member.brsm_ticket || '';
          const info = el('div', 'team-member-info');
          info.appendChild(el('strong', '', member.full_name || 'Профиль не заполнен'));
          const details = teamMemberDetails(member);
          if (details) info.appendChild(el('span', '', details));
          row.appendChild(info);
          const removeBtn = el('button', 'btn btn-sm btn-secondary team-member-remove', 'Убрать');
          removeBtn.type = 'button';
          removeBtn.dataset.ticket = member.brsm_ticket || '';
          removeBtn.addEventListener('click', () => confirmRemoveMember(member, removeBtn));
          row.appendChild(removeBtn);
          rosterList.appendChild(row);
        });
      }

      async function loadMembers() {
        try {
          const data = await apiJson('/api/events/' + eventId + '/team-signup');
          if (!alive.value || !sheet.isConnected) return;
          members = Array.isArray(data.participants) ? data.participants : [];
          renderMembers();
        } catch (err) {}
      }

      function confirmRemoveMember(member, btn) {
        if (membersBusy) return;
        openConfirm({
          title: 'Убрать участника?',
          text: (member.full_name || 'Участник') + ' больше не будет записан на мероприятие «' + ev.title + '».',
          okLabel: 'Убрать',
          cancelLabel: 'Оставить'
        }).then(ok => {
          if (ok) removeMember(member, btn);
        });
      }

      async function removeMember(member, btn) {
        if (membersBusy || !ev || !member.brsm_ticket) return;
        const ticket = member.brsm_ticket;
        membersBusy = true;
        setLoading(btn, true);
        try {
          const data = await apiJson('/api/events/' + eventId + '/team-signup/' + encodeURIComponent(ticket), {
            method: 'DELETE'
          });
          if (!alive.value) return;
          if (data.event) {
            ev = data.event;
            cacheSet('/api/events/item/' + eventId, ev);
            invalidateCache('/api/events?');
            renderDetail();
          }
          members = Array.isArray(data.participants)
            ? data.participants
            : members.filter(item => item.brsm_ticket !== ticket);
          renderMembers();
          haptic('success');
          showToast('Участник убран');
        } catch (err) {
          if (!alive.value) return;
          setLoading(btn, false);
          haptic('error');
          showToast(err.message || 'Не удалось убрать участника', true);
        } finally {
          membersBusy = false;
        }
      }

      form.addEventListener('submit', async e => {
        e.preventDefault();
        if (submitBtn.classList.contains('is-loading') || submitBtn.classList.contains('is-success')) return;
        errorEl.textContent = '';
        const parsed = parseTeamTickets(textarea.value);
        if (parsed.error) {
          errorEl.textContent = parsed.error;
          haptic('error');
          textarea.focus();
          return;
        }
        setLoading(submitBtn, true);
        try {
          const data = await apiJson('/api/events/' + eventId + '/team-signup', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ tickets: parsed.tickets })
          });
          if (!alive.value) return;
          ev = data.event;
          cacheSet('/api/events/item/' + eventId, ev);
          invalidateCache('/api/events?');
          setLoading(submitBtn, false);
          haptic('success');
          closeSheet(sheet);
          renderDetail();
          const added = Number(data.added) || 0;
          showToast(added > 0 ? 'Команда записана' : 'Все участники уже записаны');
        } catch (err) {
          if (!alive.value) return;
          setLoading(submitBtn, false);
          errorEl.textContent = err.message || 'Не удалось записаться командой';
          haptic('error');
        }
      });
      openSheet(sheet);
      loadMembers();
      setTimeout(() => {
        try { textarea.focus(); } catch (err) {}
      }, 50);
    }

    function confirmCancel() {
      if (pending.value) return;
      openConfirm({
        title: 'Отменить запись?',
        text: 'Вы больше не будете указаны среди участников мероприятия «' + ev.title + '».',
        okLabel: 'Отменить запись',
        cancelLabel: 'Оставить'
      }).then(ok => {
        if (ok) cancelSignup();
      });
    }

    async function signup() {
      if (pending.value || !ev) return;
      pending.value = true;
      const prev = { i_am_going: ev.i_am_going, going_count: ev.going_count };
      ev.i_am_going = true;
      ev.going_count += 1;
      renderDetail();
      try {
        const data = await apiJson('/api/events/' + eventId + '/signup', { method: 'POST' });
        if (!alive.value) return;
        ev = data.event;
        cacheSet('/api/events/item/' + eventId, ev);
        invalidateCache('/api/events?');
        renderDetail();
        haptic('success');
        showToast('Вы записались на мероприятие');
      } catch (err) {
        if (!alive.value) return;
        ev.i_am_going = prev.i_am_going;
        ev.going_count = prev.going_count;
        renderDetail();
        haptic('error');
        showToast(err.message || 'Не удалось записаться', true);
      } finally {
        pending.value = false;
      }
    }

    async function cancelSignup() {
      if (pending.value || !ev) return;
      pending.value = true;
      const prev = { i_am_going: ev.i_am_going, going_count: ev.going_count };
      ev.i_am_going = false;
      ev.going_count = Math.max(0, ev.going_count - 1);
      renderDetail();
      try {
        const data = await apiJson('/api/events/' + eventId + '/signup', { method: 'DELETE' });
        if (!alive.value) return;
        ev = data.event;
        cacheSet('/api/events/item/' + eventId, ev);
        invalidateCache('/api/events?');
        renderDetail();
        haptic('success');
        showToast('Запись отменена');
      } catch (err) {
        if (!alive.value) return;
        ev.i_am_going = prev.i_am_going;
        ev.going_count = prev.going_count;
        renderDetail();
        haptic('error');
        showToast(err.message || 'Не удалось отменить запись', true);
      } finally {
        pending.value = false;
      }
    }

    async function load(force) {
      if (!authHeader) {
        loading.classList.add('hidden');
        errorState.classList.add('hidden');
        detailCard.classList.add('hidden');
        gate.classList.remove('hidden');
        return;
      }
      const key = '/api/events/item/' + eventId;
      const cached = cacheGet(key);
      if (cached) {
        ev = cached.data;
        detailCard.classList.remove('hidden');
        loading.classList.add('hidden');
        gate.classList.add('hidden');
        errorState.classList.add('hidden');
        renderDetail();
        if (!force && isCacheFresh(cached)) return;
      } else {
        loading.classList.remove('hidden');
        detailCard.classList.add('hidden');
        gate.classList.add('hidden');
        errorState.classList.add('hidden');
      }
      try {
        const data = await apiJson('/api/events/' + eventId);
        if (!alive.value) return;
        cacheSet(key, data.event);
        ev = data.event;
        renderDetail();
      } catch (err) {
        if (!alive.value) return;
        if (err.status === 401) {
          loading.classList.add('hidden');
          detailCard.classList.add('hidden');
          errorState.classList.add('hidden');
          gate.classList.remove('hidden');
          return;
        }
        if (!cached) {
          loading.classList.add('hidden');
          detailCard.classList.add('hidden');
          gate.classList.add('hidden');
          errorText.textContent = err.status === 404 ? 'Мероприятие не найдено' : (err.message || 'Проверьте соединение и попробуйте ещё раз.');
          setSupportErrorLink(container, 'detailSupport', 'event', err);
          errorState.classList.remove('hidden');
        } else {
          showToast('Не удалось обновить мероприятие', true);
        }
      }
    }

    container.querySelector('#detailRetry').addEventListener('click', () => {
      cache.delete('/api/events/item/' + eventId);
      load(true);
    });

    const cachedMe = cacheGet('/api/me');
    if (cachedMe) {
      isAdmin = hasRole(cachedMe.data, 'organizer');
      if (!isCacheFresh(cachedMe)) {
        apiJson('/api/me').then(data => {
          if (!alive.value) return;
          cacheSet('/api/me', data);
          isAdmin = hasRole(data, 'organizer');
          if (ev) renderDetail();
        }).catch(() => {});
      }
    } else {
      apiJson('/api/me').then(data => {
        if (!alive.value) return;
        cacheSet('/api/me', data);
        isAdmin = !!data.is_admin;
        if (ev) renderDetail();
      }).catch(() => {});
    }
    load(false);
    return () => {
      alive.value = false;
      pending.value = false;
    };
  }

  function renderEventsView(container, params, ctx) {
    if (params && params.id) return renderEventDetailView(container, params, ctx);
    return renderEventsListView(container, ctx);
  }

  let medalModalOpen = false;

  function showMedalModal(codes) {
    if (!Array.isArray(codes) || !codes.length) return;
    const first = ACHIEVEMENTS.find(a => a.id === codes[0]);
    if (!first) return;
    medalModalOpen = true;
    const overlay = el('div', 'medal-modal-overlay');
    const modal = el('div', 'medal-modal');
    const big = el('div', 'big');
    big.innerHTML = medalSVG(first);
    modal.appendChild(big);
    modal.appendChild(el('h2', '', 'Новая медаль!'));
    modal.appendChild(el('p', 'qr-name', first.title));
    modal.appendChild(el('p', '', first.desc));
    const btn = el('button', 'btn btn-primary btn-block', 'Отлично');
    btn.type = 'button';
    btn.addEventListener('click', async () => {
      overlay.remove();
      medalModalOpen = false;
      try {
        await apiJson('/api/me/achievements/seen', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ codes })
        });
        invalidateCache('/api/achievements');
      } catch (err) {}
    });
    modal.appendChild(btn);
    overlay.appendChild(modal);
    document.body.appendChild(overlay);
    haptic('success');
  }

  async function checkNewMedals() {
    if (!authHeader || medalModalOpen) return;
    try {
      const data = await apiJson('/api/me/stats');
      const codes = Array.isArray(data.new_achievements) ? data.new_achievements : [];
      if (codes.length) showMedalModal(codes);
    } catch (err) {}
  }

  function renderSupportHomeView(container, ctx) {
    container.innerHTML =
      '<header class="top"><h1>Поддержка</h1><p>Ошибки, идеи и вопросы — напишите нам в Telegram</p></header>' +
      '<a class="menu-card primary support-contact" href="#/support/new">' +
      '<span class="ic">' + makeSvg(ICON_CHAT).outerHTML + '</span>' +
      '<span class="menu-txt"><strong>Написать в Telegram</strong><span>@' + SUPPORT_USERNAME + '</span></span>' +
      '<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></a>' +
      '<div class="support-actions">' +
      '<button type="button" class="btn btn-secondary btn-block" id="supportOpenChat">' + makeSvg(ICON_CHAT).outerHTML + 'Открыть чат</button>' +
      '<button type="button" class="btn btn-secondary btn-block" id="supportCopyUser">' + makeSvg(ICON_COPY).outerHTML + 'Скопировать @' + SUPPORT_USERNAME + '</button>' +
      '</div>' +
      '<p class="support-reply-hint" id="supportReplyHint" hidden></p>' +
      (SUPPORT_FAQ.length ? '<h2 class="section-title">Частые вопросы</h2><div class="faq" id="supportFaq"></div>' : '') +
      '<footer class="support-version"><span>Версия ' + APP_VERSION + '</span><span>Версия поможет быстрее найти причину</span></footer>';

    const hintEl = container.querySelector('#supportReplyHint');
    if (hintEl && SUPPORT_REPLY_HINT.trim()) {
      hintEl.textContent = SUPPORT_REPLY_HINT.trim();
      hintEl.hidden = false;
    }

    const copyUserBtn = container.querySelector('#supportCopyUser');
    copyUserBtn.addEventListener('click', async () => {
      const ok = await copyToClipboard('@' + SUPPORT_USERNAME);
      if (ok) {
        haptic('success');
        showToast('Скопировано');
      } else {
        haptic('error');
        showToast('Не удалось скопировать', true);
      }
    });

    const openChatBtn = container.querySelector('#supportOpenChat');
    openChatBtn.addEventListener('click', () => {
      openTelegramChat('https://t.me/' + SUPPORT_USERNAME);
    });

    const faqRoot = container.querySelector('#supportFaq');
    if (faqRoot) {
      SUPPORT_FAQ.forEach((item, index) => {
        const wrap = el('div', 'faq-item');
        const btn = el('button', 'faq-q');
        btn.type = 'button';
        btn.id = 'faqBtn' + index;
        btn.setAttribute('aria-expanded', 'false');
        btn.appendChild(el('span', '', item.q));
        btn.appendChild(makeSvg('<path d="M6 9l6 6 6-6"/>'));
        const panel = el('div', 'faq-a-wrap');
        panel.id = 'faqPanel' + index;
        panel.setAttribute('aria-hidden', 'true');
        btn.setAttribute('aria-controls', panel.id);
        const inner = el('div', 'faq-a-inner');
        inner.appendChild(el('p', 'faq-a', item.a));
        panel.appendChild(inner);
        btn.addEventListener('click', () => {
          const wasOpen = wrap.classList.contains('open');
          faqRoot.querySelectorAll('.faq-item.open').forEach(other => {
            other.classList.remove('open');
            const otherBtn = other.querySelector('.faq-q');
            const otherPanel = other.querySelector('.faq-a-wrap');
            if (otherBtn) otherBtn.setAttribute('aria-expanded', 'false');
            if (otherPanel) otherPanel.setAttribute('aria-hidden', 'true');
          });
          if (!wasOpen) {
            wrap.classList.add('open');
            btn.setAttribute('aria-expanded', 'true');
            panel.setAttribute('aria-hidden', 'false');
          }
        });
        wrap.appendChild(btn);
        wrap.appendChild(panel);
        faqRoot.appendChild(wrap);
      });
    }

    ctx.restoreScroll();
    return () => {};
  }

  function showSupportSent(container) {
    container.innerHTML =
      '<header class="top"><h1>Обращение готово</h1></header>' +
      '<section class="state support-sent">' +
      '<span class="support-sent-ic" aria-hidden="true">' + makeSvg(ICON_CHECK).outerHTML + '</span>' +
      '<strong>Чат открыт. Нажмите «Отправить» в Telegram</strong>' +
      '<a class="btn btn-primary" href="#/support">Вернуться</a>' +
      '</section>';
    try {
      window.scrollTo(0, 0);
    } catch (err) {}
  }

  function renderSupportFormView(container, params, ctx) {
    const alive = { value: true };
    const draft = loadSupportDraft();
    const query = (params && params.query) || {};
    if (SUPPORT_TYPES[query.type]) {
      draft.type = query.type;
      saveSupportDraft({ type: draft.type });
    }
    const state = {
      text: draft.text,
      type: SUPPORT_TYPES[draft.type] ? draft.type : 'bug',
      attachDevice: draft.attachDevice !== false,
      includeProfile: draft.includeProfile === true,
      profile: null,
      context: {
        screen: SUPPORT_SCREENS[query.screen] ? query.screen : '',
        code: supportCodeValid(query.code) ? String(query.code) : ''
      }
    };
    const typeKeys = Object.keys(SUPPORT_TYPES);
    const typeButtons = typeKeys.map(key => {
      const active = key === state.type;
      return '<button type="button" data-type="' + key + '" aria-pressed="' + (active ? 'true' : 'false') + '"' + (active ? ' class="active"' : '') + '>' + SUPPORT_TYPES[key].label + '</button>';
    }).join('');
    container.innerHTML =
      '<a class="btn btn-ghost back" href="#/support" aria-label="Назад">' + makeSvg(ICON_BACK).outerHTML + 'Назад</a>' +
      '<header class="top"><h1>Обращение в поддержку</h1><p>Опишите ситуацию — откроем чат с поддержкой</p></header>' +
      '<form id="supportForm" novalidate>' +
      '<div class="segmented support-type" id="supportType" role="group" aria-label="Тип обращения">' +
      '<span class="segmented-thumb" aria-hidden="true"></span>' + typeButtons +
      '</div>' +
      '<div class="group support-field" id="supportTextField">' +
      '<label for="supportText">Сообщение</label>' +
      '<textarea id="supportText" name="text" rows="5" maxlength="' + SUPPORT_MAX + '" placeholder="' + SUPPORT_TYPES[state.type].hint + '" aria-describedby="supportTextError supportCount"></textarea>' +
      '<div class="support-field-foot"><div class="error" id="supportTextError"></div><output class="support-count" id="supportCount" for="supportText">0 из ' + SUPPORT_MAX + '</output></div>' +
      '</div>' +
      '<div class="group support-switches">' +
      '<label class="switch-row" id="supportAttachRow" for="supportAttach"><span class="switch-txt"><strong>Приложить сведения об устройстве</strong><span>Версия приложения, платформа, версия Telegram, язык, тема, размер экрана, экран и код ошибки, если они есть. Без имени, телефона и токенов</span></span><input type="checkbox" id="supportAttach"' + (state.attachDevice ? ' checked' : '') + '><span class="switch-ui" aria-hidden="true"></span></label>' +
      '<label class="switch-row" id="supportProfileRow" for="supportProfile"><span class="switch-txt"><strong>Указать мои данные</strong><span id="supportProfileHint">ФИО, группа и номер билета — чтобы поддержке было проще вас найти</span></span><input type="checkbox" id="supportProfile"' + (state.includeProfile ? ' checked' : '') + '><span class="switch-ui" aria-hidden="true"></span></label>' +
      '</div>' +
      '<div class="support-preview" id="supportPreviewBlock">' +
      '<button type="button" class="support-preview-toggle" id="supportPreviewToggle" aria-expanded="false" aria-controls="supportPreviewBody"><span>Так будет выглядеть сообщение</span>' + makeSvg('<path d="M6 9l6 6 6-6"/>').outerHTML + '</button>' +
      '<div class="support-preview-body" id="supportPreviewBody"><div class="support-preview-inner"><pre id="supportPreview"></pre></div></div>' +
      '</div>' +
      '<div class="support-submit">' +
      '<button type="submit" class="btn btn-primary btn-block" id="supportSend">Открыть чат и отправить</button>' +
      '<p class="support-hint">Если текст не подставился, нажмите «Скопировать» и вставьте его в чат</p>' +
      '<button type="button" class="btn btn-secondary btn-block" id="supportCopyText">' + makeSvg(ICON_COPY).outerHTML + 'Скопировать текст</button>' +
      '</div>' +
      '</form>';

    const form = container.querySelector('#supportForm');
    const typeEl = container.querySelector('#supportType');
    const textField = container.querySelector('#supportTextField');
    const textarea = container.querySelector('#supportText');
    const errorEl = container.querySelector('#supportTextError');
    const countEl = container.querySelector('#supportCount');
    const attachInput = container.querySelector('#supportAttach');
    const profileInput = container.querySelector('#supportProfile');
    const profileRow = container.querySelector('#supportProfileRow');
    const profileHint = container.querySelector('#supportProfileHint');
    const previewBlock = container.querySelector('#supportPreviewBlock');
    const previewToggle = container.querySelector('#supportPreviewToggle');
    const previewEl = container.querySelector('#supportPreview');

    function autosize() {
      textarea.style.height = 'auto';
      textarea.style.height = textarea.scrollHeight + 'px';
    }

    function updateCount() {
      countEl.textContent = textarea.value.length + ' из ' + SUPPORT_MAX;
    }

    function updatePreview() {
      previewEl.textContent = buildSupportMessage(state);
    }

    function setTextError(message) {
      if (message) {
        textField.classList.add('invalid');
        errorEl.textContent = message;
        textarea.setAttribute('aria-invalid', 'true');
      } else {
        textField.classList.remove('invalid');
        errorEl.textContent = '';
        textarea.removeAttribute('aria-invalid');
      }
    }

    function validateText() {
      const trimmed = textarea.value.trim();
      if (!trimmed.length) return 'Введите текст обращения';
      if (trimmed.length < SUPPORT_MIN) return 'Опишите подробнее: минимум ' + SUPPORT_MIN + ' символов';
      if (textarea.value.length > SUPPORT_MAX) return 'Не более ' + SUPPORT_MAX + ' символов';
      return '';
    }

    function setType(next) {
      if (!SUPPORT_TYPES[next]) return;
      state.type = next;
      typeEl.style.setProperty('--seg-count', String(typeKeys.length));
      typeEl.style.setProperty('--seg-index', String(Math.max(0, typeKeys.indexOf(next))));
      typeEl.querySelectorAll('button[data-type]').forEach(btn => {
        const active = btn.dataset.type === next;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-pressed', String(active));
      });
      textarea.placeholder = SUPPORT_TYPES[next].hint;
      saveSupportDraft({ type: next });
      updatePreview();
    }

    function applyProfile(data) {
      const p = data && data.profile_exists ? {
        full_name: cleanProfileValue(data.full_name),
        group_name: cleanProfileValue(data.group_name),
        brsm_ticket: cleanProfileValue(data.brsm_ticket)
      } : null;
      state.profile = p;
      if (!p) {
        state.includeProfile = false;
        profileInput.checked = false;
        profileInput.disabled = true;
        profileRow.classList.add('disabled');
        profileHint.textContent = 'Доступно после заполнения профиля';
        saveSupportDraft({ includeProfile: false });
      } else {
        profileInput.disabled = false;
        profileRow.classList.remove('disabled');
        profileHint.textContent = 'ФИО, группа и номер билета — чтобы поддержке было проще вас найти';
        profileInput.checked = state.includeProfile;
      }
      if (alive.value) updatePreview();
    }

    typeEl.addEventListener('click', e => {
      const btn = e.target.closest('button[data-type]');
      if (btn) setType(btn.dataset.type);
    });

    textarea.addEventListener('input', () => {
      if (textarea.value.length > SUPPORT_MAX) textarea.value = textarea.value.slice(0, SUPPORT_MAX);
      state.text = textarea.value;
      saveSupportDraft({ text: state.text });
      updateCount();
      autosize();
      if (textField.classList.contains('invalid')) setTextError(validateText());
      updatePreview();
    });

    textarea.addEventListener('blur', () => {
      if (textarea.value.trim().length) setTextError(validateText());
    });

    attachInput.addEventListener('change', () => {
      state.attachDevice = attachInput.checked;
      saveSupportDraft({ attachDevice: state.attachDevice });
      updatePreview();
    });

    profileInput.addEventListener('change', () => {
      if (profileInput.disabled) {
        profileInput.checked = false;
        return;
      }
      state.includeProfile = profileInput.checked;
      saveSupportDraft({ includeProfile: state.includeProfile });
      updatePreview();
    });

    previewToggle.addEventListener('click', () => {
      const open = previewBlock.classList.toggle('open');
      previewToggle.setAttribute('aria-expanded', String(open));
    });

    container.querySelector('#supportCopyText').addEventListener('click', async () => {
      const message = buildSupportMessage(Object.assign({}, state, { text: textarea.value }));
      const ok = await copyToClipboard(message);
      if (ok) {
        haptic('success');
        showToast('Скопировано');
      } else {
        haptic('error');
        showToast('Не удалось скопировать', true);
      }
    });

    form.addEventListener('submit', e => {
      e.preventDefault();
      const messageError = validateText();
      if (messageError) {
        setTextError(messageError);
        haptic('error');
        try {
          textField.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'center' });
        } catch (err) {}
        textarea.focus();
        return;
      }
      state.text = textarea.value;
      saveSupportDraft({ text: state.text });
      const message = buildSupportMessage(state);
      haptic('success');
      openTelegramChat('https://t.me/' + SUPPORT_USERNAME + '?text=' + encodeURIComponent(message));
      alive.value = false;
      showSupportSent(container);
    });

    textarea.value = state.text.slice(0, SUPPORT_MAX);
    state.text = textarea.value;
    typeEl.style.setProperty('--seg-count', String(typeKeys.length));
    typeEl.style.setProperty('--seg-index', String(Math.max(0, typeKeys.indexOf(state.type))));
    updateCount();
    updatePreview();

    if (authHeader) {
      const cached = cacheGet('/api/me');
      if (cached && cached.data) {
        applyProfile(cached.data);
      } else {
        apiJson('/api/me').then(data => {
          cacheSet('/api/me', data);
          if (alive.value) applyProfile(data);
        }).catch(() => {
          if (alive.value) applyProfile(null);
        });
      }
    } else {
      applyProfile(null);
    }

    requestAnimationFrame(() => {
      if (alive.value) autosize();
    });
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        if (alive.value) autosize();
      });
    }
    ctx.restoreScroll();
    return () => {
      alive.value = false;
    };
  }

  function renderSupportView(container, params, ctx) {
    if (params && params.sub === 'new') return renderSupportFormView(container, params, ctx);
    return renderSupportHomeView(container, ctx);
  }

  function renderQrView(container, ctx) {
    const alive = { value: true };
    let token = '';
    let expiresAt = 0;
    let fetching = false;
    let timer = null;
    let wakeLock = null;
    const icon = markup => makeSvg(markup).outerHTML;
    container.innerHTML =
      '<a class="btn btn-ghost back" href="#/cabinet" aria-label="Назад">' + icon(ICON_BACK) + 'Назад</a>' +
      '<header class="top"><h1>Покажите организатору</h1><p>Отсканируйте QR-код для отметки посещения</p></header>' +
      '<div class="qr-layout"><div class="qr-card">' +
      '<div class="qr-box" id="qrBox"></div>' +
      '<div class="qr-ring" id="qrRing"><span id="qrSeconds">60</span></div>' +
      '<div class="qr-name" id="qrName"></div>' +
      '<div class="qr-ticket" id="qrTicket"></div>' +
      '<div class="qr-offline hidden" id="qrOffline">Нет соединения. Подключитесь к интернету, чтобы обновить QR</div>' +
      '</div></div>';
    const qrBox = container.querySelector('#qrBox');
    const qrRing = container.querySelector('#qrRing');
    const qrSeconds = container.querySelector('#qrSeconds');
    const qrOffline = container.querySelector('#qrOffline');

    async function loadProfile() {
      try {
        const cached = cacheGet('/api/me');
        let data = cached ? cached.data : null;
        if (!data) {
          data = await apiJson('/api/me');
          cacheSet('/api/me', data);
        }
        if (!alive.value) return;
        container.querySelector('#qrName').textContent = data.full_name || '';
        container.querySelector('#qrTicket').textContent = 'Билет № ' + (data.brsm_ticket || '');
      } catch (err) {}
    }

    async function acquireWakeLock() {
      try {
        if (navigator.wakeLock && typeof navigator.wakeLock.request === 'function') {
          wakeLock = await navigator.wakeLock.request('screen');
        }
      } catch (err) {}
    }

    async function refresh() {
      if (fetching || !alive.value) return;
      fetching = true;
      try {
        const data = await apiJson('/api/me/qr');
        if (!alive.value) return;
        token = data.token;
        expiresAt = Date.parse(data.expires_at) || (Date.now() + 60000);
        renderQrInto(qrBox, token);
        qrBox.classList.remove('hidden');
        qrRing.classList.remove('hidden');
        qrOffline.classList.add('hidden');
        updateCountdown();
      } catch (err) {
        if (!alive.value) return;
        if (!token || Date.now() >= expiresAt) {
          qrBox.classList.add('hidden');
          qrRing.classList.add('hidden');
          qrOffline.classList.remove('hidden');
        }
      } finally {
        fetching = false;
      }
    }

    function updateCountdown() {
      if (!expiresAt) return;
      const leftMs = expiresAt - Date.now();
      const left = Math.max(0, Math.ceil(leftMs / 1000));
      qrSeconds.textContent = String(left);
      qrRing.style.setProperty('--progress', String(Math.max(0, Math.min(100, leftMs / 600))));
      if (leftMs <= 12000 && leftMs > 0 && !fetching) refresh();
      if (leftMs <= 0 && !fetching) {
        qrBox.classList.add('hidden');
        qrRing.classList.add('hidden');
        qrOffline.classList.remove('hidden');
      }
    }

    const onVisibility = () => {
      if (document.visibilityState === 'visible') acquireWakeLock();
      else if (wakeLock) {
        try { wakeLock.release(); } catch (err) {}
        wakeLock = null;
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    acquireWakeLock();
    loadProfile();
    refresh();
    timer = setInterval(updateCountdown, 250);
    ctx.restoreScroll();
    return () => {
      alive.value = false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
      if (wakeLock) {
        try { wakeLock.release(); } catch (err) {}
      }
    };
  }

  function renderScannerView(container, ctx) {
    const alive = { value: true };
    let activeEvents = [];
    let selectedId = null;
    let actorId = null;
    let isAdminActor = false;
    let sessionLog = [];
    let scanHandler = null;
    let pendingManual = null;
    const currentKey = 'brsm_scanner_event';

    container.innerHTML =
      '<header class="top"><h1>Сканер</h1><p>Отметка посещения по QR-билету или номеру билета</p></header>' +
      '<div class="field scanner-select hidden" id="scannerSelectWrap"><span>Мероприятие</span><select id="scannerEvent"></select></div>' +
      '<section class="state hidden" id="scannerEmpty"><strong>Сейчас нет мероприятий для отметки</strong><span>Отметка доступна за 2 часа до начала и 2 часа после окончания события.</span></section>' +
      '<section class="state hidden" id="scannerError"><strong>Не удалось загрузить мероприятия</strong><span>Проверьте соединение и попробуйте ещё раз.</span><div class="state-actions"><button type="button" class="btn btn-secondary" id="scannerRetry">Повторить</button><a class="btn btn-secondary" id="scannerSupport" href="' + supportUrl({ type: 'bug', screen: 'scanner', code: 'NO_CONNECTION' }) + '">Написать в поддержку</a></div></section>' +
      '<div id="scannerWork" class="hidden">' +
      '<div class="scanner-counter" id="scannerCounter"></div>' +
      '<div class="sheet-actions">' +
      '<button type="button" class="btn btn-primary btn-block" id="scanBtn">' + makeSvg('').outerHTML + 'Сканировать</button>' +
      '<button type="button" class="btn btn-secondary btn-block" id="manualBtn">Ввести номер билета</button>' +
      '</div>' +
      '<p class="form-hint hidden" id="scanUnavailable">Сканирование QR недоступно в этой версии Telegram. Используйте ручной ввод номера билета.</p>' +
      '<div id="scanResult"></div>' +
      '<div class="scanner-recent" id="scannerRecent"></div>' +
      '</div>';

    const selectWrap = container.querySelector('#scannerSelectWrap');
    const selectEl = container.querySelector('#scannerEvent');
    const emptyEl = container.querySelector('#scannerEmpty');
    const errorEl = container.querySelector('#scannerError');
    const workEl = container.querySelector('#scannerWork');
    const counterEl = container.querySelector('#scannerCounter');
    const resultEl = container.querySelector('#scanResult');
    const recentEl = container.querySelector('#scannerRecent');
    const scanBtn = container.querySelector('#scanBtn');
    const manualBtn = container.querySelector('#manualBtn');
    const unavailableEl = container.querySelector('#scanUnavailable');
    const canScan = !!(tg && typeof tg.showScanQrPopup === 'function' && (!tg.isVersionAtLeast || tg.isVersionAtLeast('6.4')));
    scanBtn.innerHTML = makeSvg('').outerHTML + 'Сканировать';
    scanBtn.firstChild.remove();
    scanBtn.insertBefore(makeSvg('<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14v3M14 20h7"/>'), scanBtn.firstChild);
    if (!canScan) {
      scanBtn.disabled = true;
      unavailableEl.classList.remove('hidden');
    }

    function hapticResult(kind) {
      if (kind === 'success') haptic('success');
      else if (kind === 'error') haptic('error');
      else haptic('warning');
    }

    function renderRecent() {
      recentEl.textContent = '';
      if (!sessionLog.length) return;
      const title = el('h2', 'section-title', 'Последние отметки');
      recentEl.appendChild(title);
      sessionLog.slice(-10).reverse().forEach(item => {
        const row = el('div', 'scanner-row');
        const info = el('div');
        info.appendChild(el('strong', '', item.full_name || 'Без имени'));
        info.appendChild(el('span', '', (item.method === 'walk_in' ? 'Без записи' : (item.method === 'manual' ? 'Вручную' : 'QR')) + ' · ' + formatTime(item.checked_at)));
        row.appendChild(info);
        const undoBtn = el('button', 'btn btn-sm btn-danger', 'Отменить');
        undoBtn.type = 'button';
        undoBtn.addEventListener('click', async () => {
          const ok = await openConfirm({
            title: 'Отменить отметку?',
            text: 'Отметка будет удалена из списка посещений мероприятия.',
            okLabel: 'Отменить',
            cancelLabel: 'Оставить'
          });
          if (!ok) return;
          try {
            await apiJson('/api/organizer/checkin/undo', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ event_id: selectedId, tg_id: item.tg_id })
            });
            sessionLog = sessionLog.filter(x => x.tg_id !== item.tg_id);
            renderRecent();
            loadAttendance();
            haptic('success');
            showToast('Отметка отменена');
          } catch (err) {
            haptic('error');
            showToast(err.message || 'Не удалось отменить отметку', true);
          }
        });
        row.appendChild(undoBtn);
        recentEl.appendChild(row);
      });
    }

    function clearResult() {
      resultEl.textContent = '';
    }

    function resultButtons(extra) {
      const actions = el('div', 'sheet-actions');
      if (Array.isArray(extra)) extra.forEach(b => actions.appendChild(b));
      const nextBtn = el('button', 'btn btn-secondary btn-block', 'Сканировать следующего');
      nextBtn.type = 'button';
      nextBtn.addEventListener('click', () => {
        clearResult();
        if (canScan) startScan();
      });
      actions.appendChild(nextBtn);
      return actions;
    }

    function showResult(kind, title, lines, extraButtons) {
      resultEl.textContent = '';
      const card = el('div', 'scan-result ' + kind);
      card.appendChild(el('h3', '', title));
      lines.forEach(line => { if (line) card.appendChild(el('p', '', line)); });
      card.appendChild(resultButtons(extraButtons));
      resultEl.appendChild(card);
      resultEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }

    function studentLine(student) {
      return (student.full_name || '') + ' · ' + (student.group_name || '') + ' · ' + (student.course || '') + ' курс';
    }

    async function loadAttendance() {
      if (!selectedId) return;
      try {
        const data = await apiJson('/api/organizer/events/' + selectedId + '/attendance');
        if (!alive.value) return;
        counterEl.textContent = 'Отмечено ' + data.checked_count + ' из ' + data.going_count + ' записавшихся · без записи: ' + data.walk_in_count;
      } catch (err) {
        if (alive.value) counterEl.textContent = '';
      }
    }

    function addRecent(data) {
      if (!data || data.status !== 'checked_in') return;
      sessionLog = sessionLog.filter(x => x.tg_id !== data.student.tg_id);
      sessionLog.push({
        tg_id: data.student.tg_id,
        full_name: data.student.full_name,
        checked_at: data.checked_at,
        method: data.method
      });
      renderRecent();
    }

    async function runCheckin(payload) {
      if (!selectedId) return;
      const body = Object.assign({ event_id: selectedId }, payload);
      try {
        const response = await api(body.event_id ? '/api/organizer/checkin' : '/api/organizer/checkin', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body)
        });
        const data = await response.json().catch(() => ({}));
        if (response.status === 503 || response.status >= 500) throw new Error('network');
        if (data.ok && data.status === 'checked_in') {
          addRecent(data);
          loadAttendance();
          hapticResult('success');
          const okLines = [studentLine(data.student), 'Способ: ' + (data.method === 'walk_in' ? 'без записи' : (data.method === 'manual' ? 'вручную' : 'QR'))];
          if (Number(data.points_awarded) > 0) okLines.push('Начислен +1 балл активности');
          showResult('ok', 'Отмечен', okLines, []);
        } else if (data.ok && data.status === 'already_checked') {
          hapticResult('warning');
          showResult('warn', 'Уже отмечен в ' + formatTime(data.checked_at), [studentLine(data.student)], []);
        } else if (data.ok && data.status === 'not_registered') {
          hapticResult('warning');
          const walkBtn = el('button', 'btn btn-primary btn-block', 'Отметить без записи');
          walkBtn.type = 'button';
          walkBtn.addEventListener('click', () => runCheckin(Object.assign({}, payload, { walk_in: true })));
          const cancelBtn = el('button', 'btn btn-secondary btn-block', 'Отмена');
          cancelBtn.type = 'button';
          cancelBtn.addEventListener('click', clearResult);
          showResult('warn', 'Не записан на событие', [studentLine(data.student)], [walkBtn, cancelBtn]);
        } else {
          const messages = {
            qr_expired: 'QR устарел, попросите обновить',
            qr_invalid: 'Это не билет БРСМ',
            ticket_not_found: 'Билет не найден',
            event_cancelled: 'Мероприятие отменено',
            outside_window: 'Отметка недоступна вне окна мероприятия',
            qr_used: 'QR уже использован',
            event_not_found: 'Мероприятие не найдено'
          };
          hapticResult('error');
          const msg = messages[data.code] || data.error || 'Ошибка проверки';
          showResult('err', msg, [], []);
        }
      } catch (err) {
        hapticResult('error');
        const retryBtn = el('button', 'btn btn-primary btn-block', 'Повторить');
        retryBtn.type = 'button';
        retryBtn.addEventListener('click', () => runCheckin(payload));
        const card = el('div', 'scan-result err');
        card.appendChild(el('h3', '', 'Нет соединения'));
        card.appendChild(el('p', '', 'Проверьте интернет и повторите — отметка не создастся дважды'));
        const actions = el('div', 'sheet-actions');
        actions.appendChild(retryBtn);
        const supportBtn = el('a', 'btn btn-secondary btn-block', 'Написать в поддержку');
        supportBtn.href = supportUrl({ type: 'bug', screen: 'scanner', code: 'NO_CONNECTION' });
        actions.appendChild(supportBtn);
        const nextBtn = el('button', 'btn btn-secondary btn-block', 'Сканировать следующего');
        nextBtn.type = 'button';
        nextBtn.addEventListener('click', () => { clearResult(); if (canScan) startScan(); });
        actions.appendChild(nextBtn);
        card.appendChild(actions);
        resultEl.textContent = '';
        resultEl.appendChild(card);
      }
    }

    function openManualSheet() {
      if (!selectedId) return;
      clearResult();
      clearSheets();
      const sheet = el('div', 'sheet');
      sheet.setAttribute('role', 'dialog');
      sheet.setAttribute('aria-modal', 'true');
      sheet.appendChild(el('div', 'grab'));
      sheet.appendChild(sheetHeader('Ввести номер билета'));
      const form = el('form');
      form.noValidate = true;
      form.innerHTML = '<label class="field" for="manualTicket"><span>Номер билета БРСМ</span><input id="manualTicket" inputmode="numeric" maxlength="6" autocomplete="off" placeholder="734991"></label><p class="form-error" id="manualError"></p><button type="submit" class="btn btn-primary btn-block" id="manualSubmit">Проверить</button>';
      sheet.appendChild(form);
      sheet._onDismiss = () => {};
      const input = form.querySelector('#manualTicket');
      const errEl = form.querySelector('#manualError');
      form.addEventListener('submit', e => {
        e.preventDefault();
        const value = input.value.replace(/\D/g, '').slice(0, 6);
        if (!/^\d{6}$/.test(value)) {
          errEl.textContent = 'Введите 6 цифр номера билета';
          return;
        }
        closeSheet(sheet);
        runCheckin({ ticket_number: value });
      });
      input.addEventListener('input', () => { input.value = input.value.replace(/\D/g, '').slice(0, 6); });
      openSheet(sheet);
      setTimeout(() => input.focus(), 50);
    }

    function startScan() {
      clearResult();
      if (!canScan || !selectedId) {
        if (!canScan) showToast('Сканирование недоступно, используйте ручной ввод', true);
        return;
      }
      if (!scanHandler) {
        scanHandler = event => {
          const text = typeof event === 'string' ? event : (event && event.data ? event.data : '');
          try {
            if (tg.closeScanQrPopup) tg.closeScanQrPopup();
          } catch (err) {}
          if (text) runCheckin({ token: String(text) });
        };
        if (typeof tg.onEvent === 'function') tg.onEvent('qrTextReceived', scanHandler);
      }
      try {
        tg.showScanQrPopup({ text: 'Наведите камеру на QR билета' });
      } catch (err) {
        showToast('Не удалось открыть сканер', true);
      }
    }

    scanBtn.addEventListener('click', startScan);
    manualBtn.addEventListener('click', openManualSheet);
    selectEl.addEventListener('change', () => {
      selectedId = Number(selectEl.value) || null;
      try { sessionStorage.setItem(currentKey, String(selectedId || '')); } catch (err) {}
      clearResult();
      sessionLog = [];
      renderRecent();
      loadAttendance();
    });

    async function load() {
      emptyEl.classList.add('hidden');
      errorEl.classList.add('hidden');
      workEl.classList.add('hidden');
      selectWrap.classList.add('hidden');
      try {
        const meData = cacheGet('/api/me') ? cacheGet('/api/me').data : null;
        if (meData) {
          actorId = meData.tg_id || actorId;
          isAdminActor = hasRole(meData, 'admin');
          if (meData.roles && Array.isArray(meData.roles) && meData.roles.length) actorId = actorId || null;
        }
        try {
          const me = cachedMeOrFetch();
          const meInfo = await me;
          actorId = meInfo && meInfo.tg_id ? meInfo.tg_id : actorId;
          if (meInfo && Array.isArray(meInfo.roles)) isAdminActor = hasRole(meInfo, 'admin');
        } catch (err) {}
        const data = await apiJson('/api/organizer/events/active');
        if (!alive.value) return;
        activeEvents = Array.isArray(data.events) ? data.events : [];
        if (!activeEvents.length) {
          emptyEl.classList.remove('hidden');
          return;
        }
        let stored = null;
        try { stored = sessionStorage.getItem(currentKey); } catch (err) {}
        const storedEvent = activeEvents.find(ev => String(ev.id) === String(stored));
        if (storedEvent) selectedId = storedEvent.id;
        else {
          const now = Date.now();
          const ongoing = activeEvents.find(ev => {
            const s = new Date(ev.starts_at).getTime();
            const e = ev.ends_at ? new Date(ev.ends_at).getTime() : s;
            return s <= now && now <= e;
          });
          const chosen = ongoing || activeEvents[0];
          selectedId = chosen.id;
        }
        selectEl.innerHTML = '';
        activeEvents.forEach(ev => {
          const opt = document.createElement('option');
          opt.value = String(ev.id);
          opt.textContent = ev.title + ' · ' + formatFullDate(ev.starts_at);
          selectEl.appendChild(opt);
        });
        selectEl.value = String(selectedId);
        selectWrap.classList.remove('hidden');
        workEl.classList.remove('hidden');
        loadAttendance();
      } catch (err) {
        if (!alive.value) return;
        setSupportErrorLink(container, 'scannerSupport', 'scanner', err);
        errorEl.classList.remove('hidden');
      }
    }

    async function cachedMeOrFetch() {
      const cached = cacheGet('/api/me');
      if (cached) return cached.data;
      const data = await apiJson('/api/me');
      cacheSet('/api/me', data);
      updateTabbar(currentRoute());
      return data;
    }

    container.querySelector('#scannerRetry').addEventListener('click', () => load());
    load();
    ctx.restoreScroll();
    return () => {
      alive.value = false;
      clearSheets();
      if (scanHandler && tg && typeof tg.offEvent === 'function') {
        try { tg.offEvent('qrTextReceived', scanHandler); } catch (err) {}
      }
    };
  }

  function downloadCsvBase64(filename, base64) {
    try {
      const binary = atob(base64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      const blob = new Blob([bytes], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch (err) {}
  }

  function renderPromoView(container, ctx) {
    const alive = { value: true };
    container.innerHTML =
      '<header class="top"><h1>Ввести промокод</h1><p>Промокод дня и +1 балл активности</p></header>' +
      '<div id="promoPageLoading"><div class="skel-list">' + skeletonCards(2) + '</div></div>' +
      '<section class="state hidden" id="promoGate"><strong>Требуется вход</strong><span>Откройте приложение через Telegram или войдите по логину и паролю.</span><a class="btn btn-primary" href="#/login">Войти</a></section>' +
      '<section class="state hidden" id="promoRegister"><strong>Сначала зарегистрируйтесь</strong><span>Чтобы получать баллы активности, заполните профиль.</span><a class="btn btn-primary" href="#/register">Зарегистрироваться</a></section>' +
      '<section class="state hidden" id="promoPageError"><strong>Не удалось загрузить данные</strong><span>Проверьте соединение и попробуйте ещё раз.</span><div class="state-actions"><button type="button" class="btn btn-secondary" id="promoRetry">Повторить</button><a class="btn btn-secondary" id="promoSupport" href="' + supportUrl({ type: 'bug', screen: 'promo', code: 'NO_CONNECTION' }) + '">Написать в поддержку</a></div></section>' +
      '<div id="promoPageContent" class="hidden">' +
        '<section class="promo-card promo-card-page">' +
          '<div class="promo-page-head">' +
            '<span class="promo-pill">+1 балл активности</span>' +
            '<h2>Промокод дня</h2>' +
            '<p class="promo-status" id="promoStatus">Проверяем промокод дня…</p>' +
          '</div>' +
          '<form id="promoForm" class="promo-form promo-form-stacked hidden" novalidate>' +
            '<input id="promoInput" type="text" maxlength="32" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="Введите промокод" aria-label="Промокод дня">' +
            '<button type="submit" class="btn btn-primary btn-block" id="promoApply">Получить +1 балл</button>' +
          '</form>' +
          '<div class="promo-note" id="promoNote">Промокод действует один день. Ввести его можно один раз — балл начисляется сразу.</div>' +
        '</section>' +
        '<a class="btn btn-secondary btn-block promo-points-link" href="#/points">Мои баллы и рейтинг</a>' +
      '</div>';

    const statusEl = container.querySelector('#promoStatus');
    const form = container.querySelector('#promoForm');
    const input = container.querySelector('#promoInput');
    const applyBtn = container.querySelector('#promoApply');
    const noteEl = container.querySelector('#promoNote');
    let busy = false;

    function plural(n, forms) {
      const m = Math.abs(n) % 10;
      const h = Math.abs(n) % 100;
      return h > 10 && h < 20 ? forms[2] : (m === 1 ? forms[0] : (m > 1 && m < 5 ? forms[1] : forms[2]));
    }

    function renderStatus(promo) {
      const active = !!(promo && promo.active);
      const redeemed = !!(promo && promo.redeemed);
      if (!active) {
        form.classList.add('hidden');
        noteEl.classList.add('hidden');
        statusEl.className = 'promo-status is-muted';
        statusEl.textContent = 'Промокод дня ещё не задан. Загляните позже.';
        return;
      }
      if (redeemed) {
        form.classList.add('hidden');
        noteEl.classList.add('hidden');
        statusEl.className = 'promo-status is-success';
        statusEl.textContent = 'Промокод дня уже активирован — +1 балл активности начислен.';
        return;
      }
      form.classList.remove('hidden');
      noteEl.classList.remove('hidden');
      statusEl.className = 'promo-status is-ready';
      statusEl.textContent = 'Введите промокод дня, чтобы получить +1 балл активности.';
    }

    async function load() {
      container.querySelector('#promoPageLoading').classList.remove('hidden');
      ['promoGate', 'promoRegister', 'promoPageError', 'promoPageContent'].forEach(id => container.querySelector('#' + id).classList.add('hidden'));
      try {
        const data = await apiJson('/api/promo');
        if (!alive.value) return;
        container.querySelector('#promoPageLoading').classList.add('hidden');
        container.querySelector('#promoPageContent').classList.remove('hidden');
        renderStatus(data.promo);
      } catch (err) {
        if (!alive.value) return;
        container.querySelector('#promoPageLoading').classList.add('hidden');
        if (err && err.status === 401) container.querySelector('#promoGate').classList.remove('hidden');
        else {
          setSupportErrorLink(container, 'promoSupport', 'promo', err);
          container.querySelector('#promoPageError').classList.remove('hidden');
        }
      }
      ctx.restoreScroll();
    }

    container.querySelector('#promoRetry').addEventListener('click', load);

    form.addEventListener('submit', async e => {
      e.preventDefault();
      if (busy) return;
      const code = input.value.trim().toUpperCase();
      if (!code) {
        haptic('error');
        showToast('Введите промокод', true);
        input.focus();
        return;
      }
      busy = true;
      setLoading(applyBtn, true);
      try {
        const data = await apiJson('/api/promo/redeem', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code })
        });
        if (!alive.value) return;
        input.value = '';
        haptic('success');
        const added = Number(data.added) || 1;
        renderStatus(data.promo || { active: true, redeemed: true });
        showToast('Промокод принят: +' + added + ' ' + plural(added, ['балл', 'балла', 'баллов']) + ' активности');
      } catch (err) {
        if (!alive.value) return;
        haptic('error');
        showToast(err.message || 'Не удалось применить промокод', true);
        if (err && err.data && err.data.code === 'not_registered') {
          container.querySelector('#promoPageContent').classList.add('hidden');
          container.querySelector('#promoRegister').classList.remove('hidden');
        }
        if (err && err.data && (err.data.code === 'promo_used' || err.data.code === 'promo_inactive')) {
          try {
            const fresh = await apiJson('/api/promo');
            if (alive.value) renderStatus(fresh.promo);
          } catch (e2) {}
        }
      } finally {
        busy = false;
        if (alive.value) {
          setLoading(applyBtn, false);
          if (!form.classList.contains('hidden')) {
            try { input.focus(); } catch (e3) {}
          }
        }
      }
    });

    load();
    return () => { alive.value = false; };
  }

  function renderPointsView(container, ctx) {
    const alive = { value: true };
    const icon = markup => makeSvg(markup).outerHTML;
    container.innerHTML =
      '<a class="btn btn-ghost back" href="#/cabinet" aria-label="Назад">' + icon(ICON_BACK) + 'Назад</a>' +
      '<header class="top"><h1>Баллы активности</h1><p>Ваши баллы и рейтинг студентов</p></header>' +
      '<div id="pointsLoading"><div class="skel-list">' + skeletonCards(3) + '</div></div>' +
      '<section class="state hidden" id="pointsGate"><strong>Требуется вход</strong><span>Откройте приложение через Telegram или войдите по логину и паролю.</span><a class="btn btn-primary" href="#/login">Войти</a></section>' +
      '<section class="state hidden" id="pointsError"><strong>Не удалось загрузить данные</strong><span>Проверьте соединение и попробуйте ещё раз.</span><div class="state-actions"><button type="button" class="btn btn-secondary" id="pointsRetry">Повторить</button><a class="btn btn-secondary" id="pointsSupport" href="' + supportUrl({ type: 'bug', screen: 'points', code: 'NO_CONNECTION' }) + '">Написать в поддержку</a></div></section>' +
      '<div id="pointsContent" class="hidden">' +
        '<section class="points-hero"><span>Ваши баллы активности</span><strong id="pointsMine">0</strong></section>' +
        '<h2 class="section-title">История начислений</h2>' +
        '<div id="pointsHistory" class="points-history"></div>' +
        '<h2 class="section-title">Рейтинг</h2>' +
        '<div id="pointsRating" class="points-rating"></div>' +
        '<div id="pointsAwardWrap" class="hidden">' +
          '<h2 class="section-title">Начислить баллы</h2>' +
          '<form id="pointsForm" class="points-award" novalidate>' +
            '<div class="group">' +
              '<div class="cell"><span class="ic">' + icon(ICON_USERS) + '</span><div class="body"><label for="pointsSearch">Студент</label><input id="pointsSearch" type="search" autocomplete="off" placeholder="ФИО, номер билета или группа"></div></div>' +
            '</div>' +
            '<div id="pointsResults" class="points-results hidden"></div>' +
            '<div id="pointsSelected" class="points-selected hidden"></div>' +
            '<div class="group points-award-group">' +
              '<div class="cell"><span class="ic"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l2.6 5.5 6 .9-4.3 4.2 1 6L12 16.8 6.7 19.6l1-6L3.4 9.4l6-.9z"/></svg></span><div class="body"><label for="pointsAmount">Баллы</label><input id="pointsAmount" type="number" min="1" max="1000" step="1" inputmode="numeric" placeholder="Например, 10"></div></div>' +
              '<div class="cell"><span class="ic">' + icon(ICON_CHAT) + '</span><div class="body"><label for="pointsReason">Комментарий</label><input id="pointsReason" maxlength="200" autocomplete="off" placeholder="За что начислены баллы (необязательно)"></div></div>' +
            '</div>' +
            '<div class="brigade-submit"><button type="submit" class="btn btn-primary btn-block" id="pointsSave">Начислить баллы</button></div>' +
          '</form>' +
        '</div>' +
      '</div>';

    const ratingEl = container.querySelector('#pointsRating');
    const historyEl = container.querySelector('#pointsHistory');
    const awardWrap = container.querySelector('#pointsAwardWrap');
    const form = container.querySelector('#pointsForm');
    const searchInput = container.querySelector('#pointsSearch');
    const resultsEl = container.querySelector('#pointsResults');
    const selectedEl = container.querySelector('#pointsSelected');
    const amountInput = container.querySelector('#pointsAmount');
    const reasonInput = container.querySelector('#pointsReason');
    let selectedStudent = null;
    let searchTimer = null;
    let searchSeq = 0;

    function plural(n, forms) {
      const m = Math.abs(n) % 10;
      const h = Math.abs(n) % 100;
      return h > 10 && h < 20 ? forms[2] : (m === 1 ? forms[0] : (m > 1 && m < 5 ? forms[1] : forms[2]));
    }

    function renderHistory(history) {
      historyEl.innerHTML = '';
      if (!Array.isArray(history) || !history.length) {
        historyEl.innerHTML = '<section class="state points-empty"><strong>Начислений пока нет</strong><span>Здесь появятся баллы, которые вам начислили организаторы, с причиной и датой.</span></section>';
        return;
      }
      history.forEach(item => {
        const value = Number(item.points) || 0;
        const node = el('div', 'points-history-item');
        const head = el('div', 'points-history-head');
        head.appendChild(el('strong', 'points-history-value', (value > 0 ? '+' : '') + value + ' ' + plural(value, ['балл', 'балла', 'баллов'])));
        head.appendChild(el('span', 'points-history-date', item.created_at ? formatDateTimeShort(item.created_at) : ''));
        node.appendChild(head);
        node.appendChild(el('p', 'points-history-reason' + (item.reason ? '' : ' is-empty'), item.reason || 'Без комментария'));
        historyEl.appendChild(node);
      });
    }

    function renderRating(rating) {
      ratingEl.innerHTML = '';
      if (!Array.isArray(rating) || !rating.length) {
        ratingEl.innerHTML = '<section class="state points-empty"><strong>Рейтинг пока пуст</strong><span>Баллы появятся, когда организаторы начислят первые баллы активности.</span></section>';
        return;
      }
      rating.forEach((row, index) => {
        const node = el('div', 'points-row' + (row.is_me ? ' is-me' : '') + (index < 3 ? ' top' + (index + 1) : ''));
        node.appendChild(el('span', 'points-rank', String(index + 1)));
        node.appendChild(el('span', 'points-name', row.name));
        node.appendChild(el('strong', 'points-value', String(Number(row.points) || 0)));
        ratingEl.appendChild(node);
      });
    }

    function renderSelected() {
      resultsEl.classList.add('hidden');
      resultsEl.innerHTML = '';
      if (!selectedStudent) {
        selectedEl.classList.add('hidden');
        selectedEl.innerHTML = '';
        return;
      }
      selectedEl.classList.remove('hidden');
      selectedEl.innerHTML = '';
      const info = el('div', 'points-selected-info');
      info.appendChild(el('strong', '', selectedStudent.full_name));
      if (selectedStudent.group_name) info.appendChild(el('span', '', selectedStudent.group_name));
      selectedEl.appendChild(info);
      const changeBtn = el('button', 'btn btn-sm btn-secondary', 'Изменить');
      changeBtn.type = 'button';
      changeBtn.addEventListener('click', () => {
        selectedStudent = null;
        searchInput.value = '';
        renderSelected();
        searchInput.focus();
      });
      selectedEl.appendChild(changeBtn);
    }

    function renderSearchResults(students) {
      resultsEl.innerHTML = '';
      if (!students.length) {
        resultsEl.appendChild(el('div', 'points-no-results', 'Студенты не найдены'));
        resultsEl.classList.remove('hidden');
        return;
      }
      students.forEach(student => {
        const btn = el('button', 'points-student-btn');
        btn.type = 'button';
        btn.appendChild(el('strong', '', student.full_name));
        if (student.group_name) btn.appendChild(el('span', '', student.group_name));
        btn.addEventListener('click', () => {
          selectedStudent = student;
          searchInput.value = '';
          renderSelected();
          resultsEl.classList.add('hidden');
        });
        resultsEl.appendChild(btn);
      });
      resultsEl.classList.remove('hidden');
    }

    searchInput.addEventListener('input', () => {
      clearTimeout(searchTimer);
      const q = searchInput.value.trim();
      if (q.length < 2) {
        resultsEl.classList.add('hidden');
        resultsEl.innerHTML = '';
        return;
      }
      searchTimer = setTimeout(async () => {
        const seq = ++searchSeq;
        try {
          const data = await apiJson('/api/points/students?q=' + encodeURIComponent(q));
          if (!alive.value || seq !== searchSeq) return;
          if (searchInput.value.trim() !== q) return;
          renderSearchResults(Array.isArray(data.students) ? data.students : []);
        } catch (err) {
          if (!alive.value || seq !== searchSeq) return;
          resultsEl.innerHTML = '';
          resultsEl.appendChild(el('div', 'points-no-results', 'Не удалось найти студентов'));
          resultsEl.classList.remove('hidden');
        }
      }, 260);
    });

    function apply(data) {
      container.querySelector('#pointsMine').textContent = String(Number(data.my_points) || 0);
      renderHistory(data.history);
      renderRating(data.rating);
      awardWrap.classList.toggle('hidden', !data.can_award);
    }

    async function refreshPoints(silent) {
      try {
        const data = await apiJson('/api/points');
        if (!alive.value) return true;
        apply(data);
        return true;
      } catch (err) {
        if (!silent && alive.value) showToast(err.message || 'Не удалось загрузить баллы', true);
        return false;
      }
    }

    async function load() {
      container.querySelector('#pointsLoading').classList.remove('hidden');
      ['pointsGate', 'pointsError', 'pointsContent'].forEach(id => container.querySelector('#' + id).classList.add('hidden'));
      try {
        const data = await apiJson('/api/points');
        if (!alive.value) return;
        container.querySelector('#pointsLoading').classList.add('hidden');
        container.querySelector('#pointsContent').classList.remove('hidden');
        apply(data);
      } catch (err) {
        if (!alive.value) return;
        container.querySelector('#pointsLoading').classList.add('hidden');
        if (err && err.status === 401) container.querySelector('#pointsGate').classList.remove('hidden');
        else {
          setSupportErrorLink(container, 'pointsSupport', 'points', err);
          container.querySelector('#pointsError').classList.remove('hidden');
        }
      }
      ctx.restoreScroll();
    }

    container.querySelector('#pointsRetry').addEventListener('click', load);

    form.addEventListener('submit', async e => {
      e.preventDefault();
      const submitBtn = container.querySelector('#pointsSave');
      if (!selectedStudent) {
        haptic('error');
        showToast('Выберите студента', true);
        searchInput.focus();
        return;
      }
      const rawAmount = amountInput.value.trim();
      const amount = Number(rawAmount);
      if (!/^\d+$/.test(rawAmount) || !Number.isInteger(amount) || amount < 1 || amount > 1000) {
        haptic('error');
        showToast('Введите от 1 до 1000 баллов', true);
        amountInput.focus();
        return;
      }
      const student = selectedStudent;
      setLoading(submitBtn, true);
      try {
        const data = await apiJson('/api/points', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ tg_id: student.tg_id, points: amount, reason: reasonInput.value.trim() })
        });
        if (!alive.value) return;
        setLoading(submitBtn, false);
        const added = Number(data.added) || amount;
        selectedStudent = null;
        amountInput.value = '';
        reasonInput.value = '';
        searchInput.value = '';
        renderSelected();
        haptic('success');
        showToast('Начислено ' + added + ' ' + plural(added, ['балл', 'балла', 'баллов']) + ': ' + student.full_name);
        await refreshPoints(true);
      } catch (err) {
        if (!alive.value) return;
        setLoading(submitBtn, false);
        haptic('error');
        showToast(err.message || 'Не удалось начислить баллы', true);
      }
    });

    load();
    return () => {
      alive.value = false;
      clearTimeout(searchTimer);
    };
  }

  function renderBrigadesView(container, ctx) {
    const alive = { value: true };
    const currentYear = new Date().getFullYear();
    const icon = markup => makeSvg(markup).outerHTML;
    const directionOptions = Object.keys(BRIGADE_DIRECTIONS).map(key =>
      '<option value="' + key + '">' + BRIGADE_DIRECTIONS[key] + '</option>'
    ).join('');
    container.innerHTML =
      '<a class="btn btn-ghost back" href="#/cabinet" aria-label="Назад">' + icon(ICON_BACK) + 'Назад</a>' +
      '<header class="top"><h1>Студенческие отряды</h1><p>Результат работы и учёт трудовых отрядов</p></header>' +
      '<div id="brigLoading"><div class="skel-list">' + skeletonCards(2) + '</div></div>' +
      '<section class="state hidden" id="brigGate"><strong>Требуется вход</strong><span>Откройте приложение через Telegram или войдите по логину и паролю.</span><a class="btn btn-primary" href="#/login">Войти</a></section>' +
      '<section class="state hidden" id="brigError"><strong>Не удалось загрузить данные</strong><span>Проверьте соединение и попробуйте ещё раз.</span><div class="state-actions"><button type="button" class="btn btn-secondary" id="brigRetry">Повторить</button><a class="btn btn-secondary" id="brigSupport" href="' + supportUrl({ type: 'bug', screen: 'brigades', code: 'NO_CONNECTION' }) + '">Написать в поддержку</a></div></section>' +
      '<div id="brigContent" class="hidden">' +
        '<section class="brigade-summary" aria-live="polite">' +
          '<div class="brigade-stat"><strong id="brigCount">0</strong><span id="brigCountLabel">отрядов</span></div>' +
          '<div class="brigade-stat"><strong id="brigDays">0</strong><span id="brigDaysLabel">дней работы</span></div>' +
        '</section>' +
        '<section class="brigade-year" aria-live="polite">' +
          '<span class="brigade-year-title">Личный итог за <strong id="brigYear">' + currentYear + '</strong> год</span>' +
          '<div class="brigade-year-values">' +
            '<div class="brigade-year-value"><strong id="brigYearCount">0</strong><span id="brigYearCountLabel">отрядов</span></div>' +
            '<div class="brigade-year-value"><strong id="brigYearDays">0</strong><span id="brigYearDaysLabel">дней работы</span></div>' +
          '</div>' +
        '</section>' +
        '<h2 class="section-title">Добавить работу</h2>' +
        '<form id="brigadeForm" class="brigade-form" novalidate>' +
          '<div class="group">' +
            '<div class="cell"><span class="ic"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="7" width="18" height="13" rx="3"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 12h18"/></svg></span><div class="body"><label for="brigDirection">Направление отряда</label><select id="brigDirection" class="is-empty"><option value="" disabled selected hidden>Выберите направление</option>' + directionOptions + '</select></div></div>' +
            '<div class="cell"><span class="ic">' + icon(ICON_USERS) + '</span><div class="body"><label for="brigName">Название отряда</label><input id="brigName" name="brigade_name" maxlength="100" autocomplete="off" placeholder="Например, «Заря»"><button type="button" class="brig-name-pick hidden" id="brigNamePick">Выбрать из списка</button></div></div>' +
            '<div class="cell"><span class="ic">' + icon(ICON_PIN) + '</span><div class="body"><label for="brigWorkplace">Место работы</label><input id="brigWorkplace" name="workplace" maxlength="120" autocomplete="off" placeholder="Организация или объект"></div></div>' +
            '<div class="cell"><span class="ic">' + icon(ICON_PERSON) + '</span><div class="body"><label for="brigPosition">Вид работы</label><input id="brigPosition" name="position" maxlength="100" autocomplete="off" placeholder="Кем работали"></div></div>' +
            '<div class="cell"><span class="ic">' + icon(ICON_CALENDAR) + '</span><div class="body"><label for="brigStarted">Начало работы</label><input id="brigStarted" name="started_on" type="date" inputmode="numeric"></div></div>' +
            '<div class="cell"><span class="ic">' + icon(ICON_CALENDAR) + '</span><div class="body"><label for="brigEnded">Окончание работы</label><input id="brigEnded" name="ended_on" type="date" inputmode="numeric"></div></div>' +
          '</div>' +
          '<p class="form-hint">Количество дней рассчитается автоматически, оба дня включаются в счёт. Дни и отряды засчитаются после подтверждения администратором.</p>' +
          '<div class="brigade-submit"><button type="submit" class="btn btn-primary btn-block" id="brigSave">Отправить на верификацию</button></div>' +
        '</form>' +
        '<div id="brigListWrap" class="hidden">' +
          '<h2 class="section-title">Мои записи</h2>' +
          '<div class="admin-list" id="brigList"></div>' +
        '</div>' +
      '</div>';

    const form = container.querySelector('#brigadeForm');
    const dirSelect = container.querySelector('#brigDirection');
    const listWrap = container.querySelector('#brigListWrap');
    const listEl = container.querySelector('#brigList');
    const nameInput = container.querySelector('#brigName');
    const namePickBtn = container.querySelector('#brigNamePick');
    let items = [];
    let names = [];
    let year = new Date().getFullYear();
    let yearDaysValue = 0;

    dirSelect.addEventListener('change', () => {
      dirSelect.classList.toggle('is-empty', !dirSelect.value);
    });

    namePickBtn.addEventListener('click', () => {
      if (!names.length) return;
      const sheet = el('div', 'sheet');
      sheet.setAttribute('role', 'dialog');
      sheet.setAttribute('aria-modal', 'true');
      sheet.setAttribute('aria-labelledby', 'brigNameSheetTitle');
      sheet.appendChild(el('div', 'grab'));
      sheet.appendChild(sheetHeader('Выберите отряд', 'brigNameSheetTitle'));
      sheet.appendChild(el('p', 'sheet-sub', 'Нажмите на название, чтобы подставить его в поле. Своё название тоже можно ввести вручную.'));
      const nameList = el('div', 'brig-name-list');
      names.forEach(name => {
        const option = el('button', 'brig-name-option', name);
        option.type = 'button';
        option.addEventListener('click', () => {
          nameInput.value = name;
          closeSheet(sheet);
          try { nameInput.focus(); } catch (err) {}
        });
        nameList.appendChild(option);
      });
      sheet.appendChild(nameList);
      openSheet(sheet);
    });

    function plural(n, forms) {
      const m = Math.abs(n) % 10;
      const h = Math.abs(n) % 100;
      return h > 10 && h < 20 ? forms[2] : (m === 1 ? forms[0] : (m > 1 && m < 5 ? forms[1] : forms[2]));
    }

    function formatIsoDate(value) {
      const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || '');
      return match ? match[3] + '.' + match[2] + '.' + match[1] : (value || '');
    }

    function renderList() {
      listWrap.classList.toggle('hidden', !items.length);
      listEl.innerHTML = '';
      items.forEach(item => {
        const status = BRIGADE_STATUS_LABELS[item.status] ? item.status : 'pending';
        const node = el('div', 'admin-item brigade-item');
        const badges = el('div', 'brigade-badges');
        badges.appendChild(el('span', 'role-badge', item.direction_label));
        badges.appendChild(el('span', 'role-badge brigade-status is-' + status, BRIGADE_STATUS_LABELS[status]));
        node.appendChild(badges);
        node.appendChild(el('strong', '', item.brigade_name));
        node.appendChild(el('span', '', item.workplace + ' · ' + item.position));
        node.appendChild(el('span', '', formatIsoDate(item.started_on) + ' — ' + formatIsoDate(item.ended_on) + ' · ' + item.days + ' ' + plural(item.days, ['день', 'дня', 'дней'])));
        if (status === 'rejected' && item.reject_reason) {
          const reason = el('div', 'brigade-reason');
          reason.appendChild(el('strong', '', 'Причина отклонения'));
          reason.appendChild(el('span', '', item.reject_reason));
          node.appendChild(reason);
        }
        listEl.appendChild(node);
      });
    }

    function apply(data) {
      items = Array.isArray(data.items) ? data.items : [];
      names = Array.isArray(data.names) ? data.names : [];
      year = Number(data.year) || new Date().getFullYear();
      yearDaysValue = Number(data.year_days) || 0;
      const count = Number(data.count) || 0;
      const days = Number(data.days) || 0;
      const yearCount = Number(data.year_count) || 0;
      container.querySelector('#brigCount').textContent = String(count);
      container.querySelector('#brigCountLabel').textContent = plural(count, ['отряд', 'отряда', 'отрядов']);
      container.querySelector('#brigDays').textContent = String(days);
      container.querySelector('#brigDaysLabel').textContent = plural(days, ['день работы', 'дня работы', 'дней работы']);
      container.querySelector('#brigYear').textContent = String(year);
      container.querySelector('#brigYearCount').textContent = String(yearCount);
      container.querySelector('#brigYearCountLabel').textContent = plural(yearCount, ['отряд', 'отряда', 'отрядов']);
      container.querySelector('#brigYearDays').textContent = String(yearDaysValue);
      container.querySelector('#brigYearDaysLabel').textContent = plural(yearDaysValue, ['день работы', 'дня работы', 'дней работы']);
      namePickBtn.classList.toggle('hidden', !names.length);
      renderList();
    }

    async function load() {
      container.querySelector('#brigLoading').classList.remove('hidden');
      ['brigGate', 'brigError', 'brigContent'].forEach(id => container.querySelector('#' + id).classList.add('hidden'));
      try {
        const data = await apiJson('/api/brigades');
        if (!alive.value) return;
        container.querySelector('#brigLoading').classList.add('hidden');
        container.querySelector('#brigContent').classList.remove('hidden');
        apply(data);
      } catch (err) {
        if (!alive.value) return;
        container.querySelector('#brigLoading').classList.add('hidden');
        if (err && err.status === 401) container.querySelector('#brigGate').classList.remove('hidden');
        else {
          setSupportErrorLink(container, 'brigSupport', 'brigades', err);
          container.querySelector('#brigError').classList.remove('hidden');
        }
      }
      ctx.restoreScroll();
    }

    container.querySelector('#brigRetry').addEventListener('click', load);

    form.addEventListener('submit', async e => {
      e.preventDefault();
      const submitBtn = container.querySelector('#brigSave');
      const payload = {
        direction: dirSelect.value,
        brigade_name: nameInput.value.trim(),
        workplace: container.querySelector('#brigWorkplace').value.trim(),
        position: container.querySelector('#brigPosition').value.trim(),
        started_on: container.querySelector('#brigStarted').value,
        ended_on: container.querySelector('#brigEnded').value
      };
      if (!payload.direction) {
        haptic('error');
        showToast('Выберите направление отряда', true);
        dirSelect.focus();
        return;
      }
      if (!payload.brigade_name || !payload.workplace || !payload.position || !payload.started_on || !payload.ended_on) {
        haptic('error');
        showToast('Заполните все поля', true);
        return;
      }
      if (payload.ended_on < payload.started_on) {
        haptic('error');
        showToast('Дата окончания не может быть раньше даты начала', true);
        return;
      }
      setLoading(submitBtn, true);
      try {
        const data = await apiJson('/api/brigades', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        if (!alive.value) return;
        setLoading(submitBtn, false);
        apply(data);
        form.reset();
        dirSelect.classList.add('is-empty');
        haptic('success');
        showToast('Заявка отправлена на верификацию');
      } catch (err) {
        if (!alive.value) return;
        setLoading(submitBtn, false);
        haptic('error');
        showToast(err.message || 'Не удалось сохранить', true);
      }
    });

    load();
    return () => { alive.value = false; };
  }

  function renderAdminView(container, params, ctx) {
    const alive = { value: true };
    const segments = Array.isArray(params.segments) ? params.segments : [];
    const section = segments[0] || '';
    const base = '#/admin';
    const iconBack = makeSvg(ICON_BACK).outerHTML;
    function backLink(href) {
      return '<a class="btn btn-ghost back" href="' + href + '" aria-label="Назад">' + iconBack + 'Назад</a>';
    }
    function shell(title, subtitle, contentHtml) {
      container.innerHTML = backLink(base) +
        '<header class="top"><h1>' + title + '</h1><p>' + subtitle + '</p></header>' + contentHtml;
    }
    function showError(err) {
      container.innerHTML = backLink(base) + '<section class="state"><strong>Не удалось загрузить данные</strong><span>' + (err && err.status === 403 ? 'Недостаточно прав' : 'Проверьте соединение и попробуйте ещё раз.') + '</span><div class="state-actions"><button type="button" class="btn btn-secondary" id="adminRetry">Повторить</button><a class="btn btn-secondary" id="adminSupport" href="' + supportUrl({ type: 'bug', screen: 'admin', code: supportErrorCode(err) }) + '">Написать в поддержку</a></div></section>';
      const retry = container.querySelector('#adminRetry');
      if (retry) retry.addEventListener('click', () => renderAdminView(container, params, ctx));
    }
    function skeletonHtml() {
      return '<div class="skel-list">' + skeletonCards(3) + '</div>';
    }
    function roleBadges(roles) {
      if (!Array.isArray(roles) || !roles.length) return 'Студент';
      return roles.map(r => r === 'admin' ? 'Администратор' : (r === 'organizer' ? 'Организатор' : r)).join(', ');
    }

    if (!section) {
      container.innerHTML = backLink('#/cabinet') + '<header class="top"><h1>Панель администратора</h1><p>Проверяем доступ…</p></header>' + skeletonHtml();
      (async () => {
        try {
          let meData = cacheGet('/api/me') ? cacheGet('/api/me').data : null;
          if (!meData) {
            meData = await apiJson('/api/me');
            cacheSet('/api/me', meData);
          }
          if (!alive.value) return;
          if (!hasRole(meData, 'admin')) {
            container.innerHTML = backLink('#/cabinet') + '<section class="state"><strong>Недостаточно прав</strong><span>Панель доступна только администраторам.</span></section>';
            return;
          }
          const cards = [
            ['people', 'Люди', 'Поиск по ФИО, билету, группе и телефону', '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>'],
            ['organizers', 'Организаторы', 'Текущие организаторы и снятие роли', '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.4c2 .7 3.5 2.4 3.5 5.6"/>'],
            ['events', 'События', 'Все мероприятия, редактирование и отмена', '<rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>'],
            ['promo', 'Ежедневный промокод', 'Задание промокода дня: 1 день, +1 балл активности', '<path d="M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0l-7-7A2 2 0 0 1 3 12.2V5a2 2 0 0 1 2-2h7.2a2 2 0 0 1 1.4.6l7 7a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.5"/>'],
            ['brigades', 'Верификация студотрядов', 'Заявки студентов: подтверждение отрядов и дней работы', '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/><path d="M4 7l5-5 4 4 6-5"/>'],
            ['stats', 'Статистика', 'Регистрации, факультеты, курсы и посещаемость', '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'],
            ['audit', 'Журнал', 'Последние действия администраторов и организаторов', '<path d="M6 3h9l4 4v14H6zM15 3v4h4M9 12h7M9 16h7"/>'],
            ['export', 'Экспорт', 'Выгрузка пользователей и посещаемости в CSV', '<path d="M12 3v12M7 10l5 5 5-5M4 21h16"/>']
          ];
          container.innerHTML = backLink('#/cabinet') +
            '<header class="top"><h1>Панель администратора</h1><p>Управление пользователями, ролями, событиями и статистикой</p></header>' +
            '<div class="admin-list">' + cards.map(c =>
              '<a class="menu-card" href="#/admin/' + c[0] + '"><span class="ic"><svg viewBox="0 0 24 24" aria-hidden="true">' + c[3] + '</svg></span><span class="menu-txt"><strong>' + c[1] + '</strong><span>' + c[2] + '</span></span><svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></a>'
            ).join('') + '</div>';
          ctx.restoreScroll();
        } catch (err) {
          if (alive.value) showError(err);
        }
      })();
      return () => { alive.value = false; clearSheets(); };
    }

    if (section === 'people' && segments[1]) {
      const userId = Number(segments[1]);
      shell('Карточка пользователя', 'Профиль, роли, посещения и записи', skeletonHtml());
      function loadPerson() {
        apiJson('/api/admin/users/' + userId).then(data => {
          if (!alive.value) return;
          const u = data.user;
          const p = u.profile || {};
          container.innerHTML = backLink('#/admin/people') +
            '<header class="top"><h1>Карточка пользователя</h1><p id="adminPersonSub"></p></header>' +
            '<section class="admin-item" id="adminPersonCard"></section>' +
            '<h2 class="section-title">Записи на мероприятия</h2>' +
            '<div class="admin-list" id="userSignups"></div>';
          container.querySelector('#adminPersonSub').textContent = p.full_name || 'Без имени';
          const card = container.querySelector('#adminPersonCard');
          card.appendChild(el('strong', '', p.full_name || '—'));
          card.appendChild(el('span', 'role-badge', roleBadges(u.roles)));
          card.appendChild(el('span', '', 'Телефон: ' + (p.phone || '—')));
          card.appendChild(el('span', '', 'Дата рождения: ' + formatBirthDate(p.birth_date)));
          card.appendChild(el('span', '', 'Билет: ' + (p.brsm_ticket || '—') + ' · ' + (p.group_name || '—') + ' · ' + (p.course || '—') + ' курс'));
          card.appendChild(el('span', '', 'Факультет: ' + (p.faculty || '—')));
          card.appendChild(el('span', '', 'Логин: ' + (p.login || '—') + ' · посещений: ' + u.attended));
          const rowActions = el('div', 'row-actions');
          if (u.roles.includes('admin')) rowActions.appendChild(el('span', 'role-badge', 'Администратор задаётся секретом'));
          else if (u.roles.includes('organizer')) {
            const revoke = el('button', 'btn btn-sm btn-danger', 'Снять роль организатора');
            revoke.type = 'button';
            revoke.id = 'revokeRole';
            rowActions.appendChild(revoke);
          } else {
            const grant = el('button', 'btn btn-sm btn-primary', 'Назначить организатором');
            grant.type = 'button';
            grant.id = 'grantRole';
            rowActions.appendChild(grant);
          }
          card.appendChild(rowActions);
          const signupsWrap = container.querySelector('#userSignups');
          if (!u.signups.length) signupsWrap.appendChild(el('div', 'state', 'Записей пока нет'));
          u.signups.forEach(s => {
            const item = el('div', 'admin-item');
            item.appendChild(el('strong', '', s.title || ('Событие #' + s.event_id)));
            item.appendChild(el('span', '', s.starts_at ? formatFullDate(s.starts_at) : ''));
            signupsWrap.appendChild(item);
          });
          const grant = container.querySelector('#grantRole');
          if (grant) grant.addEventListener('click', async () => {
            const ok = await openConfirm({ title: 'Назначить организатором?', text: 'Пользователь получит доступ к сканеру и управлению своими событиями.', okLabel: 'Назначить', cancelLabel: 'Отмена', danger: false });
            if (!ok) return;
            try {
              await apiJson('/api/admin/organizers', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tg_id: userId }) });
              invalidateCache('/api/me');
              showToast('Роль организатора назначена');
              haptic('success');
              loadPerson();
            } catch (err) { showToast(err.message || 'Не удалось назначить роль', true); haptic('error'); }
          });
          const revoke = container.querySelector('#revokeRole');
          if (revoke) revoke.addEventListener('click', async () => {
            const ok = await openConfirm({ title: 'Снять роль организатора?', text: 'Пользователь потеряет доступ к сканеру и управлению событиями.', okLabel: 'Снять роль', cancelLabel: 'Отмена' });
            if (!ok) return;
            try {
              await apiJson('/api/admin/organizers/' + userId, { method: 'DELETE' });
              invalidateCache('/api/me');
              showToast('Роль организатора снята');
              haptic('success');
              loadPerson();
            } catch (err) { showToast(err.message || 'Не удалось снять роль', true); haptic('error'); }
          });
        }).catch(err => { if (alive.value) showError(err); });
      }
      loadPerson();
      ctx.restoreScroll();
      return () => { alive.value = false; clearSheets(); };
    }

    if (section === 'people') {
      shell('Люди', 'Поиск по ФИО, номеру билета, группе или телефону', '<form id="adminSearchForm"><div class="field"><span>Поиск</span><input id="adminSearch" placeholder="ФИО, билет, группа, телефон"></div></form><div class="admin-list" id="adminPeople"></div><div class="row-actions" id="adminPager"></div>');
      const searchInput = container.querySelector('#adminSearch');
      const peopleEl = container.querySelector('#adminPeople');
      const pagerEl = container.querySelector('#adminPager');
      let page = 1;
      let total = 0;
      const limit = 20;
      async function loadPeople() {
        peopleEl.innerHTML = skeletonHtml();
        pagerEl.textContent = '';
        try {
          const q = encodeURIComponent(searchInput.value.trim());
          const data = await apiJson('/api/admin/users?q=' + q + '&page=' + page + '&limit=' + limit);
          if (!alive.value) return;
          total = data.total;
          peopleEl.textContent = '';
          if (!data.users.length) {
            peopleEl.appendChild(el('div', 'state', 'Пользователи не найдены'));
          }
          data.users.forEach(u => {
            const link = el('a', 'admin-item');
            link.href = '#/admin/people/' + u.tg_id;
            link.appendChild(el('strong', '', u.full_name || 'Без имени'));
            const meta = el('span', '', (u.group_name || '') + ' · ' + (u.course || '—') + ' курс · билет ' + (u.brsm_ticket || '—') + ' · ' + (u.phone || ''));
            link.appendChild(meta);
            const role = el('span', 'role-badge', roleBadges(u.roles));
            link.appendChild(role);
            peopleEl.appendChild(link);
          });
          const pages = Math.max(1, Math.ceil(total / limit));
          const prev = el('button', 'btn btn-sm btn-secondary', 'Назад');
          prev.type = 'button';
          prev.disabled = page <= 1;
          prev.addEventListener('click', () => { page -= 1; loadPeople(); });
          const next = el('button', 'btn btn-sm btn-secondary', 'Вперёд');
          next.type = 'button';
          next.disabled = page >= pages;
          next.addEventListener('click', () => { page += 1; loadPeople(); });
          pagerEl.appendChild(prev);
          pagerEl.appendChild(el('span', 'form-hint', 'Страница ' + page + ' из ' + pages + ' · всего ' + total));
          pagerEl.appendChild(next);
        } catch (err) {
          if (alive.value) showError(err);
        }
      }
      container.querySelector('#adminSearchForm').addEventListener('submit', e => {
        e.preventDefault();
        page = 1;
        loadPeople();
      });
      loadPeople();
      ctx.restoreScroll();
      return () => { alive.value = false; clearSheets(); };
    }

    if (section === 'organizers') {
      shell('Организаторы', 'Пользователи с ролью организатора', skeletonHtml());
      async function loadOrganizers() {
        try {
          const data = await apiJson('/api/admin/organizers');
          if (!alive.value) return;
          container.innerHTML = backLink(base) +
            '<header class="top"><h1>Организаторы</h1><p>Пользователи с ролью организатора</p></header>' +
            '<div class="admin-list" id="adminOrganizers"></div>';
          const wrap = container.querySelector('#adminOrganizers');
          if (!data.organizers.length) wrap.appendChild(el('div', 'state', 'Организаторов пока нет'));
          data.organizers.forEach(o => {
            const item = el('div', 'admin-item');
            item.appendChild(el('strong', '', o.full_name || ('Telegram ID ' + o.tg_id)));
            item.appendChild(el('span', '', (o.group_name || '') + ' · ' + (o.phone || '')));
            item.appendChild(el('span', 'role-badge', roleBadges(o.roles)));
            const btn = el('button', 'btn btn-sm btn-danger', 'Снять роль');
            btn.type = 'button';
            btn.addEventListener('click', async () => {
              const ok = await openConfirm({ title: 'Снять роль организатора?', text: 'Пользователь потеряет доступ к сканеру и управлению событиями.', okLabel: 'Снять роль', cancelLabel: 'Отмена' });
              if (!ok) return;
              try {
                await apiJson('/api/admin/organizers/' + o.tg_id, { method: 'DELETE' });
                showToast('Роль организатора снята');
                haptic('success');
                loadOrganizers();
              } catch (err) { showToast(err.message || 'Не удалось снять роль', true); haptic('error'); }
            });
            item.appendChild(btn);
            wrap.appendChild(item);
          });
        } catch (err) {
          if (alive.value) showError(err);
        }
      }
      loadOrganizers();
      ctx.restoreScroll();
      return () => { alive.value = false; clearSheets(); };
    }

    if (section === 'events') {
      shell('События', 'Все мероприятия, включая отменённые', skeletonHtml());
      async function loadEventsAdmin() {
        try {
          const data = await apiJson('/api/admin/events');
          if (!alive.value) return;
          container.innerHTML = backLink(base) +
            '<header class="top"><h1>События</h1><p>Все мероприятия, включая отменённые</p></header>' +
            '<div class="admin-list" id="adminEvents"></div>';
          const wrap = container.querySelector('#adminEvents');
          if (!data.events.length) wrap.appendChild(el('div', 'state', 'Событий пока нет'));
          data.events.forEach(ev => {
            const item = el('div', 'admin-item');
            item.appendChild(el('strong', '', ev.title));
            item.appendChild(el('span', '', formatFullDate(ev.starts_at) + ' · ' + ev.location + ' · идут: ' + ev.going_count));
            const badges = el('div');
            badges.appendChild(el('span', 'role-badge', ev.status === 'cancelled' ? 'Отменено' : 'Опубликовано'));
            const directionLabel = eventDirectionLabel(ev.direction);
            if (directionLabel) badges.appendChild(el('span', 'role-badge', directionLabel));
            else if (ev.kind === 'volunteer') badges.appendChild(el('span', 'role-badge', 'Волонтёрство'));
            item.appendChild(badges);
            const actions = el('div', 'row-actions');
            const editBtn = el('button', 'btn btn-sm btn-secondary', 'Изменить');
            editBtn.type = 'button';
            editBtn.addEventListener('click', () => openEventFormSheet(ev, () => { invalidateCache('/api/events'); loadEventsAdmin(); }));
            actions.appendChild(editBtn);
            if (ev.status !== 'cancelled' && !isEventFinished(ev)) {
              const cancelBtn = el('button', 'btn btn-sm btn-danger', 'Отменить');
              cancelBtn.type = 'button';
              cancelBtn.addEventListener('click', async () => {
                const ok = await openConfirm({ title: 'Отменить мероприятие?', text: 'Участники увидят пометку «Отменено».', okLabel: 'Отменить мероприятие', cancelLabel: 'Оставить' });
                if (!ok) return;
                try {
                  await apiJson('/api/admin/events/' + ev.id + '/cancel', { method: 'POST' });
                  invalidateCache('/api/events');
                  showToast('Мероприятие отменено');
                  haptic('success');
                  loadEventsAdmin();
                } catch (err) { showToast(err.message || 'Не удалось отменить мероприятие', true); haptic('error'); }
              });
              actions.appendChild(cancelBtn);
            }
            item.appendChild(actions);
            wrap.appendChild(item);
          });
        } catch (err) {
          if (alive.value) showError(err);
        }
      }
      loadEventsAdmin();
      ctx.restoreScroll();
      return () => { alive.value = false; clearSheets(); };
    }

    if (section === 'brigades') {
      shell('Верификация студенческих отрядов', 'Заявки студентов: подтверждение отрядов и дней работы', skeletonHtml());
      let currentFilter = 'pending';
      const filters = [
        ['pending', 'На проверке'],
        ['approved', 'Подтверждённые'],
        ['rejected', 'Отклонённые'],
        ['all', 'Все']
      ];
      function statusBadge(status) {
        const key = BRIGADE_STATUS_LABELS[status] ? status : 'pending';
        return el('span', 'role-badge brigade-status is-' + key, BRIGADE_STATUS_LABELS[key]);
      }
      function openReviewSheet(item) {
        const sheet = el('div', 'sheet');
        sheet.setAttribute('role', 'dialog');
        sheet.setAttribute('aria-modal', 'true');
        sheet.setAttribute('aria-labelledby', 'brigadeReviewTitle');
        sheet.appendChild(el('div', 'grab'));
        sheet.appendChild(sheetHeader('Заявка на верификацию', 'brigadeReviewTitle'));
        const card = el('div', 'admin-item');
        card.appendChild(el('strong', '', item.full_name || 'Без имени'));
        card.appendChild(statusBadge(item.status));
        card.appendChild(el('span', '', 'Группа: ' + (item.group_name || '—') + ' · курс: ' + (item.course || '—')));
        card.appendChild(el('span', '', 'Факультет: ' + (item.faculty || '—')));
        card.appendChild(el('span', '', 'Номер билета: ' + (item.brsm_ticket || '—')));
        card.appendChild(el('strong', '', item.direction_label + ' · ' + item.brigade_name));
        card.appendChild(el('span', '', 'Место работы: ' + item.workplace));
        card.appendChild(el('span', '', 'Вид работы: ' + item.position));
        card.appendChild(el('span', '', 'Период: ' + formatBirthDate(item.started_on) + ' — ' + formatBirthDate(item.ended_on) + ' (' + item.days + ' дн.)'));
        if (item.created_at) card.appendChild(el('span', '', 'Отправлено: ' + formatFullDate(item.created_at)));
        if (item.reviewed_at) card.appendChild(el('span', '', 'Проверено: ' + formatFullDate(item.reviewed_at)));
        if (item.status === 'rejected' && item.reject_reason) {
          const reason = el('div', 'brigade-reason');
          reason.appendChild(el('strong', '', 'Причина отклонения'));
          reason.appendChild(el('span', '', item.reject_reason));
          card.appendChild(reason);
        }
        sheet.appendChild(card);
        const rejectBox = el('div', 'brigade-reject-box hidden');
        const rejectLabel = el('label', '', 'Причина отклонения');
        rejectLabel.htmlFor = 'brigadeRejectReason';
        rejectBox.appendChild(rejectLabel);
        const rejectInput = el('textarea', 'brigade-reject-input');
        rejectInput.id = 'brigadeRejectReason';
        rejectInput.maxLength = 500;
        rejectInput.rows = 3;
        rejectInput.placeholder = 'Что нужно исправить — это увидит студент';
        rejectBox.appendChild(rejectInput);
        rejectBox.appendChild(el('span', 'brigade-reject-hint', 'Необязательно. Если указать, студент увидит причину в разделе «Студенческие отряды».'));
        sheet.appendChild(rejectBox);
        const actions = el('div', 'sheet-actions');
        async function review(action, btn, reason) {
          setLoading(btn, true);
          const options = { method: 'POST' };
          if (action === 'reject') {
            options.headers = { 'Content-Type': 'application/json' };
            options.body = JSON.stringify({ reason: reason || '' });
          }
          try {
            await apiJson('/api/admin/brigades/' + item.id + '/' + action, options);
            if (!alive.value) return;
            closeSheet(sheet);
            haptic('success');
            showToast(action === 'approve' ? 'Заявка подтверждена' : 'Заявка отклонена');
            loadBrigades();
          } catch (err) {
            if (!alive.value) return;
            setLoading(btn, false);
            haptic('error');
            showToast(err.message || 'Не удалось сохранить', true);
          }
        }
        let rejectBtn = null;
        if (item.status !== 'approved') {
          const approveBtn = el('button', 'btn btn-primary', 'Подтвердить');
          approveBtn.type = 'button';
          approveBtn.id = 'brigadeApprove';
          approveBtn.addEventListener('click', () => review('approve', approveBtn));
          actions.appendChild(approveBtn);
        }
        if (item.status !== 'rejected') {
          rejectBtn = el('button', 'btn btn-danger', 'Отклонить');
          rejectBtn.type = 'button';
          rejectBtn.id = 'brigadeReject';
          rejectBtn.addEventListener('click', () => {
            rejectBox.classList.remove('hidden');
            if (rejectBtn) rejectBtn.classList.add('hidden');
            try { rejectInput.focus(); } catch (err) {}
          });
          actions.appendChild(rejectBtn);
          const confirmRejectBtn = el('button', 'btn btn-danger', 'Подтвердить отклонение');
          confirmRejectBtn.type = 'button';
          confirmRejectBtn.id = 'brigadeRejectConfirm';
          confirmRejectBtn.addEventListener('click', () => review('reject', confirmRejectBtn, rejectInput.value.trim()));
          rejectBox.appendChild(confirmRejectBtn);
          const cancelRejectBtn = el('button', 'btn btn-secondary', 'Отмена');
          cancelRejectBtn.type = 'button';
          cancelRejectBtn.addEventListener('click', () => {
            rejectBox.classList.add('hidden');
            if (rejectBtn) rejectBtn.classList.remove('hidden');
          });
          rejectBox.appendChild(cancelRejectBtn);
        }
        const closeBtn = el('button', 'btn btn-secondary', 'Закрыть');
        closeBtn.type = 'button';
        closeBtn.addEventListener('click', () => closeSheet(sheet));
        actions.appendChild(closeBtn);
        sheet.appendChild(actions);
        openSheet(sheet);
      }
      async function loadBrigades() {
        const tabsEl = container.querySelector('#brigTabs');
        const listEl = container.querySelector('#adminBrigades');
        if (!tabsEl || !listEl) return;
        listEl.innerHTML = skeletonHtml();
        try {
          const data = await apiJson('/api/admin/brigades?status=' + encodeURIComponent(currentFilter));
          if (!alive.value) return;
          const counts = data.counts || {};
          tabsEl.innerHTML = '';
          filters.forEach(f => {
            const count = f[0] === 'all' ? Number(counts.all) || 0 : Number(counts[f[0]]) || 0;
            const btn = el('button', 'btn btn-sm ' + (currentFilter === f[0] ? 'btn-primary' : 'btn-secondary'), f[1] + ' (' + count + ')');
            btn.type = 'button';
            btn.addEventListener('click', () => {
              if (currentFilter === f[0]) return;
              currentFilter = f[0];
              loadBrigades();
            });
            tabsEl.appendChild(btn);
          });
          listEl.innerHTML = '';
          if (!data.items.length) {
            listEl.appendChild(el('div', 'state', currentFilter === 'pending' ? 'Заявок на проверку нет' : 'Записей нет'));
          }
          data.items.forEach(item => {
            const node = el('div', 'admin-item brigade-review-item');
            node.appendChild(statusBadge(item.status));
            node.appendChild(el('strong', '', item.full_name || 'Без имени'));
            node.appendChild(el('span', '', (item.group_name || '—') + ' · билет ' + (item.brsm_ticket || '—')));
            node.appendChild(el('span', '', item.direction_label + ' · ' + item.brigade_name));
            node.appendChild(el('span', '', item.workplace + ' · ' + item.position));
            node.appendChild(el('span', '', formatBirthDate(item.started_on) + ' — ' + formatBirthDate(item.ended_on) + ' · ' + item.days + ' дн.'));
            if (item.status === 'rejected' && item.reject_reason) {
              const reason = el('div', 'brigade-reason');
              reason.appendChild(el('strong', '', 'Причина отклонения'));
              reason.appendChild(el('span', '', item.reject_reason));
              node.appendChild(reason);
            }
            const actions = el('div', 'row-actions');
            const openBtn = el('button', 'btn btn-sm btn-secondary', 'Открыть форму');
            openBtn.type = 'button';
            openBtn.addEventListener('click', () => openReviewSheet(item));
            actions.appendChild(openBtn);
            node.appendChild(actions);
            listEl.appendChild(node);
          });
        } catch (err) {
          if (alive.value) showError(err);
        }
      }
      container.innerHTML = backLink(base) +
        '<header class="top"><h1>Верификация студенческих отрядов</h1><p>Заявки студентов: подтверждение отрядов и дней работы</p></header>' +
        '<div class="row-actions admin-brigade-tabs" id="brigTabs"></div>' +
        '<div class="admin-list" id="adminBrigades"></div>';
      loadBrigades();
      ctx.restoreScroll();
      return () => { alive.value = false; clearSheets(); };
    }

    if (section === 'promo') {
      shell('Ежедневный промокод', 'Задание промокода дня: действует 1 день, студенту +1 балл активности', skeletonHtml());
      function formatPromoDay(day) {
        const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(day || ''));
        return m ? (m[3] + '.' + m[2] + '.' + m[1]) : String(day || '');
      }
      async function loadPromoAdmin() {
        try {
          const data = await apiJson('/api/admin/promo');
          if (!alive.value) return;
          container.innerHTML = backLink(base) +
            '<header class="top"><h1>Ежедневный промокод</h1><p>Задание промокода дня: действует 1 день, студенту +1 балл активности</p></header>' +
            '<div class="admin-list" id="adminPromoWrap"></div>';
          const wrap = container.querySelector('#adminPromoWrap');
          const active = data.active;
          if (active) {
            const card = el('div', 'admin-item promo-admin');
            card.appendChild(el('span', 'role-badge', 'Активен сегодня'));
            card.appendChild(el('span', '', 'Промокод на ' + formatPromoDay(active.day)));
            card.appendChild(el('strong', 'promo-admin-code', active.code));
            card.appendChild(el('span', '', 'Действует до 23:59 ' + formatPromoDay(active.day) + ' (Минск)'));
            card.appendChild(el('span', '', 'Активировали студентов: ' + (Number(active.redemptions) || 0)));
            card.appendChild(el('span', '', 'Новый промокод можно задать завтра.'));
            wrap.appendChild(card);
          } else {
            const card = el('div', 'admin-item');
            card.appendChild(el('strong', '', 'Промокод на сегодня ещё не задан'));
            card.appendChild(el('span', '', 'Промокод действует до конца сегодняшнего дня (по Минску). Студент сможет ввести его один раз и получит +1 балл активности.'));
            const form = el('form', 'promo-admin-form');
            form.id = 'promoAdminForm';
            form.noValidate = true;
            const field = el('div', 'field');
            const label = el('label', '', 'Промокод на сегодня');
            label.htmlFor = 'promoAdminCode';
            field.appendChild(label);
            const input = el('input');
            input.id = 'promoAdminCode';
            input.type = 'text';
            input.maxLength = 32;
            input.autocomplete = 'off';
            input.autocapitalize = 'characters';
            input.spellcheck = false;
            input.placeholder = 'Например, BRSM2026';
            field.appendChild(input);
            form.appendChild(field);
            form.appendChild(el('p', 'form-hint', 'От 3 до 32 символов: буквы, цифры, дефис или подчёркивание. Буквы приводятся к заглавным.'));
            const submit = el('button', 'btn btn-primary btn-block', 'Задать промокод на сегодня');
            submit.type = 'submit';
            submit.id = 'promoAdminSave';
            form.appendChild(submit);
            form.addEventListener('input', () => {
              const upper = input.value.toUpperCase();
              if (input.value !== upper) input.value = upper;
            });
            form.addEventListener('submit', async e => {
              e.preventDefault();
              const code = input.value.trim();
              if (code.length < 3) {
                haptic('error');
                showToast('Промокод должен быть не короче 3 символов', true);
                input.focus();
                return;
              }
              const ok = await openConfirm({
                title: 'Задать промокод на сегодня?',
                text: 'Промокод «' + code + '» будет действовать до конца дня. Изменить его до завтра нельзя.',
                okLabel: 'Задать промокод',
                cancelLabel: 'Отмена',
                danger: false
              });
              if (!ok || !alive.value) return;
              setLoading(submit, true);
              try {
                await apiJson('/api/admin/promo', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ code })
                });
                if (!alive.value) return;
                haptic('success');
                showToast('Промокод дня задан');
                loadPromoAdmin();
              } catch (err) {
                if (!alive.value) return;
                setLoading(submit, false);
                haptic('error');
                showToast(err.message || 'Не удалось задать промокод', true);
              }
            });
            card.appendChild(form);
            wrap.appendChild(card);
          }
          wrap.appendChild(el('h2', 'section-title', 'Последние промокоды'));
          const historyList = el('div', 'admin-list');
          const history = Array.isArray(data.history) ? data.history : [];
          if (!history.length) historyList.appendChild(el('div', 'state', 'Промокоды ещё не задавались'));
          history.forEach(item => {
            const node = el('div', 'admin-item');
            node.appendChild(el('strong', '', item.code));
            node.appendChild(el('span', '', formatPromoDay(item.day) + ' · активировали студентов: ' + (Number(item.redemptions) || 0)));
            historyList.appendChild(node);
          });
          wrap.appendChild(historyList);
        } catch (err) {
          if (alive.value) showError(err);
        }
      }
      loadPromoAdmin();
      ctx.restoreScroll();
      return () => { alive.value = false; clearSheets(); };
    }

    if (section === 'stats') {
      shell('Статистика', 'Регистрации, факультеты, курсы и посещаемость', skeletonHtml());
      apiJson('/api/admin/stats').then(data => {
        if (!alive.value) return;
        function block(title, rows) {
          const item = el('div', 'admin-item');
          item.appendChild(el('strong', '', title));
          if (!rows.length) item.appendChild(el('span', '', 'Нет данных'));
          rows.forEach(r => item.appendChild(el('span', '', r)));
          return item;
        }
        const wrap = el('div', 'admin-list');
        wrap.appendChild(block('Зарегистрировано студентов', [String(data.registered_students)]));
        wrap.appendChild(block('Регистрации по дням', data.registrations_by_day.map(x => x.day + ': ' + x.count)));
        wrap.appendChild(block('По факультетам', data.faculties.map(x => x.faculty + ': ' + x.count)));
        wrap.appendChild(block('По курсам', data.courses.map(x => (x.course || '—') + ' курс: ' + x.count)));
        wrap.appendChild(block('Посещаемость по событиям', data.attendance_by_event.map(x => x.title + ': отмечено ' + x.attended + ' из ' + x.going)));
        wrap.appendChild(block('Самые активные', data.top_active.map(x => (x.full_name || '') + ' (' + (x.group_name || '') + '): ' + x.attended)));
        container.innerHTML = backLink(base) +
          '<header class="top"><h1>Статистика</h1><p>Регистрации, факультеты, курсы и посещаемость</p></header>';
        container.appendChild(wrap);
      }).catch(err => { if (alive.value) showError(err); });
      ctx.restoreScroll();
      return () => { alive.value = false; clearSheets(); };
    }

    if (section === 'audit') {
      shell('Журнал', 'Последние 200 записей admin_audit', '<div class="field"><span>Действие</span><select id="auditAction"><option value="">Все действия</option></select></div><div class="admin-list" id="auditList"></div>');
      const select = container.querySelector('#auditAction');
      const listEl = container.querySelector('#auditList');
      async function loadAudit() {
        listEl.innerHTML = skeletonHtml();
        try {
          const action = encodeURIComponent(select.value || '');
          const data = await apiJson('/api/admin/audit' + (action ? '?action=' + action : ''));
          if (!alive.value) return;
          const current = select.value;
          select.innerHTML = '<option value="">Все действия</option>';
          (data.actions || []).forEach(a => {
            const opt = document.createElement('option');
            opt.value = a;
            opt.textContent = a;
            select.appendChild(opt);
          });
          select.value = current;
          if (data.actions && !data.actions.includes(current)) select.value = '';
          listEl.textContent = '';
          if (!data.entries.length) listEl.appendChild(el('div', 'state', 'Записей нет'));
          data.entries.forEach(entry => {
            const item = el('div', 'admin-item');
            item.appendChild(el('strong', '', entry.action));
            item.appendChild(el('span', '', entry.object_type + ' ' + entry.object_id + ' · актор ' + entry.actor_tg_id));
            item.appendChild(el('span', '', entry.created_at));
            listEl.appendChild(item);
          });
        } catch (err) {
          if (alive.value) showError(err);
        }
      }
      select.addEventListener('change', loadAudit);
      loadAudit();
      ctx.restoreScroll();
      return () => { alive.value = false; clearSheets(); };
    }

    if (section === 'export') {
      shell('Экспорт', 'Выгрузка в CSV (UTF-8 с BOM)', skeletonHtml());
      apiJson('/api/admin/events').then(data => {
        if (!alive.value) return;
        container.innerHTML = backLink(base) +
          '<header class="top"><h1>Экспорт</h1><p>Выгрузка в CSV (UTF-8 с BOM)</p></header>' +
          '<div class="admin-list">' +
          '<div class="admin-item"><strong>Все пользователи</strong><span>Профили, роли, согласие и даты</span><button type="button" class="btn btn-primary btn-sm" id="exportUsers">Выгрузить пользователей</button></div>' +
          '<div class="admin-item"><strong>Посещаемость события</strong><div class="field"><span>Мероприятие</span><select id="exportEvent"></select></div><button type="button" class="btn btn-secondary btn-sm" id="exportEventBtn">Выгрузить посещаемость</button></div>' +
          '</div>';
        const evSelect = container.querySelector('#exportEvent');
        data.events.forEach(ev => {
          const opt = document.createElement('option');
          opt.value = String(ev.id);
          opt.textContent = ev.title + ' · ' + formatFullDate(ev.starts_at);
          evSelect.appendChild(opt);
        });
        async function doExport(btn, payload) {
          setLoading(btn, true);
          try {
            const result = await apiJson('/api/admin/export', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(payload)
            });
            setLoading(btn, false);
            if (result.sent) {
              showToast('Файл отправлен в Telegram');
              haptic('success');
            } else if (result.csv_base64) {
              downloadCsvBase64(result.filename || 'export.csv', result.csv_base64);
              showToast('Файл отправлен не был — CSV скачан в браузере');
              haptic('success');
            }
          } catch (err) {
            setLoading(btn, false);
            showToast(err.message || 'Не удалось выполнить экспорт', true);
            haptic('error');
          }
        }
        container.querySelector('#exportUsers').addEventListener('click', e => doExport(e.currentTarget, { scope: 'users' }));
        container.querySelector('#exportEventBtn').addEventListener('click', e => doExport(e.currentTarget, { scope: 'event', event_id: Number(evSelect.value) }));
      }).catch(err => { if (alive.value) showError(err); });
      ctx.restoreScroll();
      return () => { alive.value = false; clearSheets(); };
    }

    shell('Панель администратора', 'Раздел не найден', '<section class="state"><strong>Раздел не найден</strong><span>Вернитесь в панель администратора.</span><a class="btn btn-primary" href="#/admin">К панели</a></section>');
    ctx.restoreScroll();
    return () => { alive.value = false; clearSheets(); };
  }


  const scrollMemory = new Map();
  let activeRouteKey = null;
  let pendingRestoreY = 0;
  let currentCleanup = null;

  function currentRoute() {
    const hash = location.hash || '';
    const match = hash.match(/^#\/(cabinet|events|achievements|brigades|promo|points|register|login|qr|scanner|admin|support)(?:\/([^?]*))?(?:\?([^#]*))?$/);
    if (!match) return { name: 'events', params: {}, raw: '#/events' };
    const rest = (match[2] || '').replace(/\/$/, '');
    const params = {};
    if (match[1] === 'events' && /^\d+$/.test(rest)) params.id = Number(rest);
    if (match[1] === 'admin') params.segments = rest ? rest.split('/').filter(Boolean) : [];
    if (match[1] === 'support') {
      params.sub = rest === 'new' ? 'new' : '';
      const query = {};
      if (match[3]) {
        try {
          new URLSearchParams(match[3]).forEach((value, key) => {
            if (query[key] === undefined) query[key] = value;
          });
        } catch (err) {}
      }
      params.query = query;
    }
    return { name: match[1], params, raw: hash };
  }

  function updateTabbar(route) {
    const meData = cacheGet('/api/me') ? cacheGet('/api/me').data : null;
    const canOrganize = hasRole(meData, 'organizer');
    const scannerTab = tabbar.querySelector('[data-tab="scanner"]');
    if (scannerTab) scannerTab.hidden = !canOrganize;
    tabbar.classList.toggle('has-scanner', canOrganize);
    const isTab = route.name === 'cabinet' || route.name === 'events' || route.name === 'achievements' || route.name === 'promo' || (route.name === 'scanner' && canOrganize);
    tabbar.hidden = !isTab;
    tabbar.querySelectorAll('.tabbar-item').forEach(item => {
      const active = isTab && item.dataset.tab === route.name;
      item.classList.toggle('active', active);
      if (active) item.setAttribute('aria-current', 'page');
      else item.removeAttribute('aria-current');
    });
    document.body.classList.toggle('auth-screen', !isTab);
    document.body.classList.toggle('register-screen', route.name === 'register');
  }

  let backBound = false;
  let lastBackVisible = null;
  function updateBackButton(route) {
    const visible = (route.name === 'events' && !!route.params.id) || route.name === 'qr' || route.name === 'admin' || route.name === 'support' || route.name === 'brigades' || route.name === 'points';
    recordDebug(debugState.backButton, { action: visible ? 'show' : 'hide' });
    if (!tg || !tg.BackButton) return;
    try {
      if (!backBound) {
        backBound = true;
        tg.BackButton.onClick(() => {
          recordDebug(debugState.backButton, { action: 'click' });
          history.back();
        });
      }
      if (visible) tg.BackButton.show();
      else tg.BackButton.hide();
    } catch (err) {}
    lastBackVisible = visible;
  }

  function renderRoute(route, key) {
    clearSheets();
    if (currentCleanup) {
      try { currentCleanup(); } catch (err) {}
      currentCleanup = null;
    }
    containerRestoreY = pendingRestoreY;
    const ctx = {
      route,
      restoreScroll: () => {
        const y = containerRestoreY;
        requestAnimationFrame(() => window.scrollTo(0, y));
      }
    };
    appEl.className = 'app' + ((route.name === 'register' || route.name === 'login' || route.name === 'support') ? ' app-auth' : '') + (route.name === 'register' ? ' app-register' : '');
    appEl.innerHTML = '';
    const viewEl = el('div', 'view');
    appEl.appendChild(viewEl);
    try {
      if (route.name === 'cabinet') currentCleanup = renderCabinetView(viewEl, ctx);
      else if (route.name === 'achievements') currentCleanup = renderAchievementsView(viewEl, ctx);
      else if (route.name === 'brigades') currentCleanup = renderBrigadesView(viewEl, ctx);
      else if (route.name === 'promo') currentCleanup = renderPromoView(viewEl, ctx);
      else if (route.name === 'points') currentCleanup = renderPointsView(viewEl, ctx);
      else if (route.name === 'register') currentCleanup = renderRegisterView(viewEl, ctx);
      else if (route.name === 'login') currentCleanup = renderLoginView(viewEl, ctx);
      else if (route.name === 'events') currentCleanup = renderEventsView(viewEl, route.params, ctx);
      else if (route.name === 'qr') currentCleanup = renderQrView(viewEl, ctx);
      else if (route.name === 'scanner') currentCleanup = renderScannerView(viewEl, ctx);
      else if (route.name === 'admin') currentCleanup = renderAdminView(viewEl, route.params, ctx);
      else if (route.name === 'support') currentCleanup = renderSupportView(viewEl, route.params, ctx);
      else {
        viewEl.innerHTML = '<section class="state"><strong>Страница не найдена</strong><span>Проверьте адрес и попробуйте ещё раз.</span><a class="btn btn-primary" href="#/events">К мероприятиям</a></section>';
      }
    } catch (err) {
      viewEl.innerHTML = '<section class="state"><strong>Произошла ошибка</strong><span>Попробуйте обновить страницу.</span><div class="state-actions"><button type="button" class="btn btn-secondary" id="fatalRetry">Повторить</button><a class="btn btn-secondary" href="' + supportUrl({ type: 'bug', screen: SUPPORT_SCREENS[route.name] ? route.name : 'app', code: 'RENDER_ERROR' }) + '">Написать в поддержку</a></div></section>';
      const retry = viewEl.querySelector('#fatalRetry');
      if (retry) retry.addEventListener('click', () => renderFromHash());
    }
    updateTabbar(route);
    updateBackButton(route);
    if (!medalModalOpen) setTimeout(checkNewMedals, 0);
  }
  let containerRestoreY = 0;

  function renderFromHash() {
    const route = currentRoute();
    const key = route.raw;
    if (activeRouteKey !== null && activeRouteKey !== key) {
      scrollMemory.set(activeRouteKey, window.scrollY);
    }
    if (activeRouteKey === key) {
      pendingRestoreY = containerRestoreY;
    } else {
      pendingRestoreY = scrollMemory.get(key) || 0;
      activeRouteKey = key;
    }
    renderRoute(route, key);
  }

  function navigate(hash) {
    if (location.hash === hash) {
      renderFromHash();
    } else {
      location.hash = hash;
    }
  }

  tabbar.querySelectorAll('.tabbar-item').forEach(item => {
    item.addEventListener('click', () => {
      const key = currentRoute().raw;
      if (activeRouteKey !== null) scrollMemory.set(activeRouteKey, window.scrollY);
    });
  });

  window.addEventListener('hashchange', () => {
    const route = currentRoute();
    const key = route.raw;
    if (route.raw === '#/events' && !/^#\/(cabinet|events|achievements|register|login)/.test(location.hash || '')) {
      history.replaceState(null, '', location.pathname + location.search + '#/events');
    }
    if (activeRouteKey !== null && activeRouteKey !== key) {
      scrollMemory.set(activeRouteKey, window.scrollY);
    }
    pendingRestoreY = scrollMemory.get(key) || 0;
    activeRouteKey = key;
    renderRoute(route, key);
  });

  window.__BRSM_APP__ = {
    navigate,
    getRoute: () => currentRoute(),
    cache,
    clearCache: () => cache.clear()
  };

  const GO_ROUTES = {
    cabinet: '#/cabinet',
    ticket: '#/qr',
    events: '#/events',
    achievements: '#/achievements',
    promo: '#/promo',
    support: '#/support',
    register: '#/register',
    scanner: '#/scanner',
    admin: '#/admin'
  };

  function readGoTarget() {
    let go = '';
    let id = '';
    try {
      const params = new URLSearchParams(location.search);
      go = params.get('go') || '';
      id = params.get('id') || '';
    } catch (err) {
      return { requested: false, target: null };
    }
    if (!go) return { requested: false, target: null };
    if (GO_ROUTES[go]) return { requested: true, target: GO_ROUTES[go] };
    if (go === 'event' && /^[1-9]\d*$/.test(id)) return { requested: true, target: '#/events/' + Number(id) };
    return { requested: true, target: null };
  }

  function clearGoParam() {
    try {
      const url = new URL(location.href);
      if (!url.searchParams.has('go')) return;
      if (url.searchParams.get('go') === 'event') url.searchParams.delete('id');
      url.searchParams.delete('go');
      const search = url.searchParams.toString();
      history.replaceState(null, '', url.pathname + (search ? '?' + search : '') + url.hash);
    } catch (err) {}
  }

  async function boot() {
    const hash = location.hash || '';
    const deepMatch = startParam.match(/^event_(\d+)$/);
    const goInfo = readGoTarget();
    if (goInfo.requested) {
      appEl.innerHTML = '<div class="view"><div class="skeleton skel-ticket"></div><div class="skel-list">' + skeletonCards(2) + '</div></div>';
      try {
        const data = await apiJson('/api/me');
        cacheSet('/api/me', data);
        let target = '#/events';
        if (!data.profile_exists) target = '#/register';
        else if (goInfo.target) target = goInfo.target;
        else if (hash && hash.startsWith('#/')) target = hash;
        else if (deepMatch) target = '#/events/' + deepMatch[1];
        clearGoParam();
        history.replaceState(null, '', location.pathname + location.search + target);
        activeRouteKey = target;
        pendingRestoreY = 0;
        containerRestoreY = 0;
        renderRoute(currentRoute(), target);
        return;
      } catch (err) {
        clearGoParam();
        if (err.status === 401) {
          const target = '#/register';
          history.replaceState(null, '', location.pathname + location.search + target);
          activeRouteKey = target;
          pendingRestoreY = 0;
          containerRestoreY = 0;
          renderRoute(currentRoute(), target);
          return;
        }
        history.replaceState(null, '', location.pathname + location.search + '#/events');
        activeRouteKey = '#/events';
        renderRoute(currentRoute(), '#/events');
        setTimeout(() => showToast(err.message || 'Не удалось подключиться к серверу', true), 50);
        return;
      }
    }
    if (!hash || !hash.startsWith('#/')) {
      appEl.innerHTML = '<div class="view"><div class="skeleton skel-ticket"></div><div class="skel-list">' + skeletonCards(2) + '</div></div>';
      try {
        const data = await apiJson('/api/me');
        cacheSet('/api/me', data);
        const target = deepMatch ? '#/events/' + deepMatch[1] : '#/events';
        history.replaceState(null, '', location.pathname + location.search + target);
        activeRouteKey = target;
        pendingRestoreY = 0;
        containerRestoreY = 0;
        renderRoute(currentRoute(), target);
        return;
      } catch (err) {
        if (err.status === 401) {
          const target = deepMatch ? '#/events/' + deepMatch[1] : '#/events';
          history.replaceState(null, '', location.pathname + location.search + target);
          activeRouteKey = target;
          pendingRestoreY = 0;
          containerRestoreY = 0;
          renderRoute(currentRoute(), target);
          return;
        }
        history.replaceState(null, '', location.pathname + location.search + '#/events');
        activeRouteKey = '#/events';
        activeRouteKey = '#/events';
        renderRoute(currentRoute(), '#/events');
        setTimeout(() => showToast(err.message || 'Не удалось подключиться к серверу', true), 50);
        return;
      }
    }
    if (deepMatch) {
      const target = '#/events/' + deepMatch[1];
      history.replaceState(null, '', location.pathname + location.search + target);
      activeRouteKey = target;
      pendingRestoreY = 0;
      containerRestoreY = 0;
      renderRoute(currentRoute(), target);
      return;
    }
    activeRouteKey = hash;
    pendingRestoreY = 0;
    containerRestoreY = 0;
    renderRoute(currentRoute(), hash);
  }

  boot();
})();
