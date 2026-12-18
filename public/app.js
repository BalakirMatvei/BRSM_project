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

  const THEME_COLORS = {
    light: { header: '#eef0f6', background: '#eef0f6', bottom: '#ffffff' },
    dark: { header: '#070b16', background: '#070b16', bottom: '#121931' }
  };

  function applyTheme(themeName) {
    const value = themeName === 'dark' ? 'dark' : 'light';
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
  }

  const initialTheme = (tg && tg.colorScheme === 'dark') ? 'dark' : ((tg && tg.colorScheme === 'light') ? 'light' : (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
  applyTheme(initialTheme);
  if (tg && typeof tg.onEvent === 'function') {
    tg.onEvent('themeChanged', () => applyTheme(tg.colorScheme));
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
    { id: 'flag', title: 'Знаменосец', desc: 'Посетите 50 мероприятий. Так держать!', stat: 'attended', need: 50, tier: 'ruby', icon: 'flag' }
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

  function pluralDays(n) {
    const mod10 = n % 10;
    const mod100 = n % 100;
    if (mod100 > 10 && mod100 < 20) return 'дней';
    if (mod10 === 1) return 'день';
    if (mod10 > 1 && mod10 < 5) return 'дня';
    return 'дней';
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

  function formatPhoneDisplay(raw) {
    const digits = String(raw || '').replace(/\D/g, '');
    if (digits.length !== 12) return String(raw || '');
    return '+375 (' + digits.slice(3, 5) + ') ' + digits.slice(5, 8) + '-' + digits.slice(8, 10) + '-' + digits.slice(10, 12);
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
      '<svg class="bars" id="' + prefix + 'Bars" preserveAspectRatio="none" aria-hidden="true"></svg></div>' +
      '</section></div>';
  }

  function renderCabinetView(container, ctx) {
    const alive = { value: true };
    container.innerHTML =
      '<header class="top"><h1>Личный кабинет</h1><p id="hello">Ваш членский билет и данные профиля</p></header>' +
      '<div id="cabinetLoading"><div class="skeleton skel-ticket"></div><div class="skel-list">' +
      '<div class="skel-card"><div class="skeleton skel-date"></div><div class="skel-lines"><div class="skeleton skel-line w60"></div><div class="skeleton skel-line w85"></div></div></div>' +
      '<div class="skel-card"><div class="skeleton skel-date"></div><div class="skel-lines"><div class="skeleton skel-line w60"></div><div class="skeleton skel-line w85"></div></div></div>' +
      '</div></div>' +
      '<section class="state hidden" id="cabinetGate"><strong>Требуется вход</strong><span>Откройте приложение через Telegram или войдите по логину и паролю.</span><a class="btn btn-primary" href="#/login">Войти</a></section>' +
      '<section class="state hidden" id="cabinetEmpty"><strong>Вы ещё не зарегистрированы</strong><span>Заполните форму регистрации, чтобы получить членский билет.</span><a class="btn btn-primary" href="#/register">Зарегистрироваться</a></section>' +
      '<section class="state hidden" id="cabinetError"><strong>Не удалось загрузить данные</strong><span>Проверьте соединение и попробуйте ещё раз.</span><button type="button" class="btn btn-secondary" id="cabinetRetry">Повторить</button></section>' +
      '<main id="cabinetContent" class="hidden">' +
      ticketMarkup('pass') +
      '<a class="menu-card cabinet-menu" href="#/achievements"><span class="ic"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="9" r="5"/><path d="M8.5 13.5L7 22l5-2.5L17 22l-1.5-8.5"/></svg></span><span class="menu-txt"><strong>Достижения</strong><span>Медали и прогресс активности</span></span><svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></a>' +
      '<h2 class="section-title">Данные профиля</h2>' +
      '<div class="group">' +
      '<div class="cell"><span class="ic">' + makeSvg(ICON_PERSON).outerHTML + '</span><div class="body"><label>ФИО</label><div class="value" id="vFullName"></div></div></div>' +
      '<div class="cell"><span class="ic">' + makeSvg(ICON_TICKET).outerHTML + '</span><div class="body"><label>Номер билета БРСМ</label><div class="value" id="vTicket"></div></div></div>' +
      '<div class="cell"><span class="ic">' + makeSvg(ICON_PHONE).outerHTML + '</span><div class="body"><label>Телефон для связи</label><div class="value" id="vPhone"></div></div></div>' +
      '<div class="cell" id="loginCell"><span class="ic">' + makeSvg(ICON_CARD).outerHTML + '</span><div class="body"><label>Логин для входа</label><div class="value" id="vLogin"></div></div></div>' +
      '<div class="cell"><span class="ic">' + makeSvg(ICON_CALENDAR).outerHTML + '</span><div class="body"><label>Курс</label><div class="value" id="vCourse"></div></div></div>' +
      '<div class="cell"><span class="ic">' + makeSvg(ICON_GROUP).outerHTML + '</span><div class="body"><label>Группа</label><div class="value" id="vGroup"></div></div></div>' +
      '<div class="cell"><span class="ic">' + makeSvg(ICON_STUDY).outerHTML + '</span><div class="body"><label>Факультет</label><div class="value" id="vFaculty"></div></div></div>' +
      '</div>' +
      '<div class="cabinet-actions"><a class="btn btn-primary" href="#/register">Редактировать данные</a><button type="button" class="btn btn-secondary" id="logoutBtn">Выйти из аккаунта</button></div>' +
      '</main>';

    const menuIcon = container.querySelector('.menu-card.cabinet-menu .ic');
    if (menuIcon) menuIcon.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="9" r="5"/><path d="M8.5 13.5L7 22l5-2.5L17 22l-1.5-8.5"/></svg>';
    const hello = container.querySelector('#hello');
    if (tgUser && tgUser.first_name) hello.textContent = 'Здравствуйте, ' + tgUser.first_name;

    const states = ['cabinetLoading', 'cabinetGate', 'cabinetEmpty', 'cabinetError', 'cabinetContent'];
    function show(id) {
      states.forEach(s => container.querySelector('#' + s).classList.toggle('hidden', s !== id));
    }

    let achStats = { attended: 0, streak: 0, volunteer: 0, invited: 0 };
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
      setText('vLogin', data.login || '—');
      const loginCell = container.querySelector('#loginCell');
      if (loginCell) loginCell.classList.toggle('hidden', !data.login);
      setText('vCourse', data.course ? data.course + ' курс' : '');
      setText('vGroup', data.group_name || '');
      setText('vFaculty', data.faculty || '');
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
          invited: Number(data.invited) || 0
        };
        achFeatured = typeof data.featured === 'string' ? data.featured : null;
        achEarned = ACHIEVEMENTS.filter(a => achievementProgress(achStats, a).done);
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
      '<section class="state hidden" id="achError"><strong>Не удалось загрузить достижения</strong><span>Проверьте соединение и попробуйте ещё раз.</span><button type="button" class="btn btn-secondary" id="achRetry">Повторить</button></section>' +
      '<section class="state hidden" id="achEmpty"><strong>Пока нет полученных медалей</strong><span>Посетите первое мероприятие, чтобы открыть «Первый шаг».</span></section>' +
      '<section class="next" id="next" hidden></section>' +
      '<section class="grid" id="grid" hidden aria-label="Медали"></section>';

    const states = ['achLoading', 'achGate', 'achError', 'achEmpty'];
    const overall = container.querySelector('#overall');
    const nextEl = container.querySelector('#next');
    const grid = container.querySelector('#grid');
    const overallText = container.querySelector('#overallText');
    const overallBar = container.querySelector('#overallBar');

    let stats = { attended: 0, streak: 0, volunteer: 0, invited: 0 };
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
      return achievementProgress(stats, a);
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
        const unit = upcoming.a.stat === 'invited' ? ['друг', 'друга', 'друзей'] : ['мероприятие', 'мероприятия', 'мероприятий'];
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
        invited: Number(data.invited) || 0
      };
      featuredId = typeof data.featured === 'string' && data.featured ? data.featured : null;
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
      '<div class="progress"><div class="segs" id="segs"><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span></div><output id="progText">0 из 8</output></div>' +
      '<form id="regForm" novalidate>' +
      '<h2 class="section-title">Основное</h2><div class="group">' +
      '<div class="cell" data-field="full_name"><span class="ic">' + icon(ICON_PERSON) + '</span><div class="body"><label for="full_name">ФИО</label><textarea id="full_name" name="full_name" rows="1" autocomplete="name" placeholder="Иванов Иван Иванович"></textarea><div class="error"></div></div></div>' +
      '<div class="cell" data-field="brsm_ticket"><span class="ic">' + icon(ICON_TICKET) + '</span><div class="body"><label for="brsm_ticket">Номер билета БРСМ</label><input id="brsm_ticket" name="brsm_ticket" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="off" placeholder="734991"><div class="error"></div></div></div>' +
      '<div class="cell" data-field="phone"><span class="ic">' + icon(ICON_PHONE) + '</span><div class="body"><label for="phone">Телефон для связи</label><input id="phone" name="phone" type="tel" inputmode="tel" autocomplete="tel" placeholder="+375 (29) 123-45-67"><div class="error"></div></div></div>' +
      '</div>' +
      '<h2 class="section-title">Доступ к аккаунту</h2><div class="group">' +
      '<div class="cell" data-field="login"><span class="ic">' + icon(ICON_CARD) + '</span><div class="body"><label for="login">Логин</label><input id="login" name="login" autocomplete="username" autocapitalize="none" spellcheck="false" placeholder="ivanov.i"><div class="error"></div></div></div>' +
      '<div class="cell hidden" data-field="current_password" id="currentPasswordCell"><span class="ic">' + icon(ICON_LOCK) + '</span><div class="body"><label for="current_password">Текущий пароль</label><input id="current_password" name="current_password" type="password" autocomplete="current-password" placeholder="Введите текущий пароль"><div class="error"></div></div></div>' +
      '<div class="cell" data-field="password"><span class="ic">' + icon(ICON_LOCK) + '</span><div class="body"><label for="password">Пароль</label><input id="password" name="password" type="password" autocomplete="new-password" placeholder="Минимум 8 символов"><div class="error"></div></div></div>' +
      '</div>' +
      '<h2 class="section-title">Учёба</h2><div class="group">' +
      '<div class="cell" data-field="course"><span class="ic">' + icon(ICON_CALENDAR) + '</span><div class="body"><label>Курс</label><div class="course segmented" id="course" role="group" aria-label="Курс"><span class="thumb"></span>' +
      '<button type="button" data-v="1" aria-pressed="false">1</button><button type="button" data-v="2" aria-pressed="false">2</button><button type="button" data-v="3" aria-pressed="false">3</button><button type="button" data-v="4" aria-pressed="false">4</button></div><div class="error"></div></div></div>' +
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
      ['full_name', 'brsm_ticket', 'group_name'].forEach(k => {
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
        if (typeof d.login === 'string') form.login.value = d.login;
        if (typeof d.group_name === 'string') form.group_name.value = d.group_name;
        if (typeof d.faculty === 'string') {
          const valid = Array.from(form.faculty.options).some(o => o.value === d.faculty);
          if (valid) {
            form.faculty.value = d.faculty;
            form.faculty.classList.remove('is-empty');
          }
        }
        if (d.course && /^[1-4]$/.test(String(d.course))) setCourse(String(d.course));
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
    const form = el('form');
    form.id = 'eventForm';
    form.noValidate = true;
    form.innerHTML =
      '<label class="field" for="fTitle"><span>Название</span><input id="fTitle" name="title" maxlength="100" placeholder="Новогодний бал" autocomplete="off"></label>' +
      '<label class="field" for="fDesc"><span>Описание</span><textarea id="fDesc" name="description" maxlength="1000" rows="3" placeholder="Что ждёт участников"></textarea></label>' +
      '<label class="field" for="fLocation"><span>Место</span><input id="fLocation" name="location" maxlength="120" placeholder="Актовый зал" autocomplete="off"></label>' +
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
    const fStart = form.querySelector('#fStart');
    const fEnd = form.querySelector('#fEnd');
    const fCapacity = form.querySelector('#fCapacity');
    const formError = form.querySelector('#formError');
    const formSubmit = form.querySelector('#formSubmit');

    if (existing) {
      fTitle.value = existing.title;
      fDesc.value = existing.description || '';
      fLocation.value = existing.location;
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
    const cancelBtn = el('button', 'btn btn-danger', event.status === 'cancelled' ? 'Мероприятие отменено' : 'Отменить мероприятие');
    cancelBtn.type = 'button';
    cancelBtn.disabled = event.status === 'cancelled';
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
      if (event.status === 'cancelled') return;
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
      '<section class="state hidden" id="eventsGate"><strong>Требуется вход</strong><span>Откройте приложение через Telegram или войдите по логину и паролю.</span><a class="btn btn-primary" href="#/login">Войти</a></section>' +
      '<section class="state hidden" id="eventsError"><strong>Не удалось загрузить мероприятия</strong><span id="eventsErrorText">Проверьте соединение и попробуйте ещё раз.</span><button type="button" class="btn btn-secondary" id="eventsRetry">Повторить</button></section>' +
      '<div class="events-list" id="eventsList" aria-live="polite"></div>' +
      '<section class="state hidden" id="eventsEmpty"><strong id="eventsEmptyTitle">Ничего не запланировано</strong><span id="eventsEmptyText">Пока нет запланированных мероприятий. Загляните позже</span></section>';

    const filter = container.querySelector('#filter');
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

    function renderList() {
      list.textContent = '';
      if (!events.length) {
        list.classList.add('hidden');
        errorState.classList.add('hidden');
        updateEmpty();
        empty.classList.remove('hidden');
        return;
      }
      empty.classList.add('hidden');
      errorState.classList.add('hidden');
      gate.classList.add('hidden');
      list.classList.remove('hidden');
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
      list.innerHTML = skeletonCards(3);
    }

    async function loadEvents(force, silent) {
      if (!authHeader) {
        list.classList.add('hidden');
        empty.classList.add('hidden');
        errorState.classList.add('hidden');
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
          gate.classList.remove('hidden');
          return;
        }
        if (!cached) {
          list.textContent = '';
          list.classList.add('hidden');
          empty.classList.add('hidden');
          errorText.textContent = err.message || 'Проверьте соединение и попробуйте ещё раз.';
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
        isAdmin = !!cached.data.is_admin;
        fab.classList.toggle('hidden', !isAdmin);
        if (isCacheFresh(cached)) {
          renderList();
          return;
        }
      }
      apiJson('/api/me').then(data => {
        if (!alive.value) return;
        cacheSet('/api/me', data);
        isAdmin = !!data.is_admin;
        fab.classList.toggle('hidden', !isAdmin);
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
      '<section class="state hidden" id="detailError"><strong>Не удалось загрузить мероприятие</strong><span id="detailErrorText">Проверьте соединение и попробуйте ещё раз.</span><button type="button" class="btn btn-secondary" id="detailRetry">Повторить</button></section>' +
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
      isAdmin = !!cachedMe.data.is_admin;
      if (!isCacheFresh(cachedMe)) {
        apiJson('/api/me').then(data => {
          if (!alive.value) return;
          cacheSet('/api/me', data);
          isAdmin = !!data.is_admin;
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

  const scrollMemory = new Map();
  let activeRouteKey = null;
  let pendingRestoreY = 0;
  let currentCleanup = null;

  function currentRoute() {
    const hash = location.hash || '';
    const match = hash.match(/^#\/(cabinet|events|achievements|register|login)(?:\/(\d+))?\/?$/);
    if (!match) return { name: 'events', params: {}, raw: '#/events' };
    return { name: match[1], params: match[2] ? { id: Number(match[2]) } : {}, raw: hash };
  }

  function updateTabbar(route) {
    const isTab = route.name === 'cabinet' || route.name === 'events' || route.name === 'achievements';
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
    const visible = route.name === 'events' && !!route.params.id;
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
    appEl.className = 'app' + ((route.name === 'register' || route.name === 'login') ? ' app-auth' : '') + (route.name === 'register' ? ' app-register' : '');
    appEl.innerHTML = '';
    const viewEl = el('div', 'view');
    appEl.appendChild(viewEl);
    try {
      if (route.name === 'cabinet') currentCleanup = renderCabinetView(viewEl, ctx);
      else if (route.name === 'achievements') currentCleanup = renderAchievementsView(viewEl, ctx);
      else if (route.name === 'register') currentCleanup = renderRegisterView(viewEl, ctx);
      else if (route.name === 'login') currentCleanup = renderLoginView(viewEl, ctx);
      else if (route.name === 'events') currentCleanup = renderEventsView(viewEl, route.params, ctx);
      else {
        viewEl.innerHTML = '<section class="state"><strong>Страница не найдена</strong><span>Проверьте адрес и попробуйте ещё раз.</span><a class="btn btn-primary" href="#/events">К мероприятиям</a></section>';
      }
    } catch (err) {
      viewEl.innerHTML = '<section class="state"><strong>Произошла ошибка</strong><span>Попробуйте обновить страницу.</span><button type="button" class="btn btn-secondary" id="fatalRetry">Повторить</button></section>';
      const retry = viewEl.querySelector('#fatalRetry');
      if (retry) retry.addEventListener('click', () => renderFromHash());
    }
    updateTabbar(route);
    updateBackButton(route);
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

  async function boot() {
    const hash = location.hash || '';
    const deepMatch = startParam.match(/^event_(\d+)$/);
    if (!hash || !hash.startsWith('#/')) {
      appEl.innerHTML = '<div class="view"><div class="skeleton skel-ticket"></div><div class="skel-list">' + skeletonCards(2) + '</div></div>';
      try {
        const data = await apiJson('/api/me');
        cacheSet('/api/me', data);
        let target = '#/register';
        if (deepMatch) target = '#/events/' + deepMatch[1];
        else if (data.profile_exists) target = '#/cabinet';
        history.replaceState(null, '', location.pathname + location.search + target);
        activeRouteKey = target;
        pendingRestoreY = 0;
        containerRestoreY = 0;
        renderRoute(currentRoute(), target);
        return;
      } catch (err) {
        if (err.status === 401) {
          let target = '#/register';
          if (deepMatch) target = '#/events/' + deepMatch[1];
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
