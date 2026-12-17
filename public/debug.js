(function () {
  'use strict';

  function formatValue(value) {
    if (value === undefined || value === null) return '—';
    if (typeof value === 'object') {
      try {
        return JSON.stringify(value);
      } catch (err) {
        return String(value);
      }
    }
    return String(value);
  }

  function lines(list, mapper) {
    if (!list || !list.length) return '—';
    return list.slice(-20).map(mapper).join('\n');
  }

  window.BRSM_DEBUG = {
    init: function (options) {
      const root = options.root;
      const state = options.state;
      const tg = options.tg;
      const getAuth = options.getAuth;
      root.innerHTML = '<details class="debug-panel" open>' +
        '<summary>Отладка Telegram</summary>' +
        '<dl class="debug-grid"></dl>' +
        '<div class="debug-log">' +
        '<h4>HapticFeedback</h4><pre data-log="haptics">—</pre>' +
        '<h4>openLink</h4><pre data-log="openLinks">—</pre>' +
        '<h4>BackButton</h4><pre data-log="backButton">—</pre>' +
        '<h4>API</h4><pre data-log="api">—</pre>' +
        '</div>' +
        '</details>';
      const grid = root.querySelector('.debug-grid');
      const preHaptics = root.querySelector('[data-log="haptics"]');
      const preLinks = root.querySelector('[data-log="openLinks"]');
      const preBack = root.querySelector('[data-log="backButton"]');
      const preApi = root.querySelector('[data-log="api"]');

      function render() {
        const auth = typeof getAuth === 'function' ? getAuth() : {};
        const last = state.lastApi;
        const rows = [
          ['tg.version', tg && tg.version],
          ['platform', tg && tg.platform],
          ['colorScheme', tg && tg.colorScheme],
          ['viewportHeight', tg && tg.viewportHeight],
          ['viewportStableHeight', tg && tg.viewportStableHeight],
          ['safeAreaInset', tg && tg.safeAreaInset],
          ['contentSafeAreaInset', tg && tg.contentSafeAreaInset],
          ['initData', auth.hasInitData ? 'есть' : 'нет'],
          ['user.id', auth.userId],
          ['start_param', auth.startParam || '—'],
          ['Последний ответ API', last ? last.method + ' ' + last.path + ' → ' + last.status : '—']
        ];
        grid.textContent = '';
        rows.forEach(pair => {
          const dt = document.createElement('dt');
          dt.textContent = pair[0];
          const dd = document.createElement('dd');
          dd.textContent = formatValue(pair[1]);
          grid.appendChild(dt);
          grid.appendChild(dd);
        });
        preHaptics.textContent = lines(state.haptics, item => item.call + '(' + item.arg + ')');
        preLinks.textContent = lines(state.openLinks, item => item.url);
        preBack.textContent = lines(state.backButton, item => item.action);
        preApi.textContent = lines(state.api, item => item.method + ' ' + item.path + ' → ' + item.status);
      }

      render();
      setInterval(render, 400);
      window.__BRSM_DEBUG_RENDER__ = render;
    }
  };
})();
