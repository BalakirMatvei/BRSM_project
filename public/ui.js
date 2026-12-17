(function () {
  const tg = window.Telegram && window.Telegram.WebApp;
  const SPINNER = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2.6" opacity=".25"/><path d="M21 12a9 9 0 0 0-9-9" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>';
  const CHECK = '<path d="M5 12.5l4.5 4.5L19 7.5"/>';

  function haptic(kind, style) {
    try {
      if (!tg || !tg.HapticFeedback) return;
      if (kind === 'success' || kind === 'error' || kind === 'warning') {
        tg.HapticFeedback.notificationOccurred(kind);
      } else {
        tg.HapticFeedback.impactOccurred(style || 'light');
      }
    } catch (err) {}
  }

  function setLoading(btn, loading) {
    if (!btn) return;
    if (loading) {
      if (!btn.querySelector(':scope > .btn-spinner')) {
        const sp = document.createElement('span');
        sp.className = 'btn-spinner';
        sp.setAttribute('aria-hidden', 'true');
        sp.innerHTML = SPINNER;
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
    const nodes = Array.from(btn.childNodes).map(n => n.cloneNode(true));
    const nodeList = Array.from(btn.childNodes);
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
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.innerHTML = CHECK;
    const text = document.createElement('span');
    text.textContent = label || 'Готово';
    btn.appendChild(svg);
    btn.appendChild(text);
    haptic('success');
    return new Promise(resolve => {
      setTimeout(() => {
        btn.classList.remove('is-success');
        btn.textContent = '';
        nodes.forEach(n => btn.appendChild(n.cloneNode(true)));
        nodeList.forEach(n => n.remove());
        btn.style.minWidth = '';
        if ('disabled' in btn) btn.disabled = prevDisabled;
        if (prevAria === null) btn.removeAttribute('aria-disabled');
        else btn.setAttribute('aria-disabled', prevAria);
        resolve();
      }, duration || 1500);
    });
  }

  const backStack = [];
  let defaultBack = null;
  let backOnClickBound = false;

  function hasBackApi() {
    return !!(tg && tg.BackButton && (!tg.isVersionAtLeast || tg.isVersionAtLeast('6.1')));
  }

  function refreshBack() {
    if (!hasBackApi()) return;
    const active = backStack.length > 0 || !!defaultBack;
    try {
      if (active) tg.BackButton.show();
      else tg.BackButton.hide();
    } catch (err) {}
  }

  function bindBackButton() {
    if (!hasBackApi()) return;
    document.documentElement.classList.add('tg-back');
    if (!backOnClickBound) {
      backOnClickBound = true;
      tg.BackButton.onClick(() => {
        const top = backStack[backStack.length - 1];
        if (top) {
          top();
          return;
        }
        if (defaultBack) defaultBack();
      });
    }
    document.querySelectorAll('a.back').forEach(a => a.classList.add('back--tg-hidden'));
    refreshBack();
  }

  function pushBack(fn) {
    if (typeof fn !== 'function') return;
    backStack.push(fn);
    refreshBack();
  }

  function popBack() {
    backStack.pop();
    refreshBack();
  }

  function scrollKey() {
    return 'brsm_scroll_' + location.pathname;
  }

  function saveScroll() {
    try {
      sessionStorage.setItem(scrollKey(), String(window.scrollY));
    } catch (err) {}
  }

  function restoreScroll() {
    let y = null;
    try {
      y = sessionStorage.getItem(scrollKey());
    } catch (err) {}
    if (y === null) return;
    const target = Number(y) || 0;
    requestAnimationFrame(() => {
      setTimeout(() => window.scrollTo(0, target), 0);
    });
  }

  window.addEventListener('pagehide', saveScroll);

  document.addEventListener('pointerdown', e => {
    const target = e.target;
    if (!target || !target.closest) return;
    const el = target.closest('button, a.btn, a.menu-card, .menu-card, a.tabbar-item, a.chip, button.chip, a.back');
    if (!el) return;
    if (el.disabled || el.getAttribute('aria-disabled') === 'true' || el.classList.contains('is-loading')) return;
    haptic('impact', 'light');
  }, { passive: true });

  document.addEventListener('click', e => {
    const target = e.target;
    if (!target || !target.closest) return;
    const tab = target.closest('a.tabbar-item');
    if (tab) saveScroll();
  }, true);

  function init() {
    const backLink = document.querySelector('a.back');
    if (backLink && backLink.getAttribute('href')) {
      const href = backLink.getAttribute('href');
      defaultBack = () => {
        window.location.href = href;
      };
    }
    bindBackButton();
    restoreScroll();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.BRSM = {
    tg,
    haptic,
    setLoading,
    flashSuccess,
    pushBack,
    popBack,
    saveScroll,
    restoreScroll,
    refreshBack
  };
})();
