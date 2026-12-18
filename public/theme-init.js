(function () {
  var key = 'brsm_theme';
  var theme = '';
  try {
    var stored = localStorage.getItem(key);
    if (stored === 'light' || stored === 'dark') theme = stored;
  } catch (err) {}
  if (!theme) {
    var tg = window.Telegram && window.Telegram.WebApp;
    var scheme = tg && tg.colorScheme;
    if (scheme === 'light' || scheme === 'dark') {
      theme = scheme;
    } else {
      try {
        theme = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
      } catch (err) {
        theme = 'light';
      }
    }
  }
  document.documentElement.dataset.theme = theme;
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'dark' ? '#070b16' : '#eef0f6');
})();
