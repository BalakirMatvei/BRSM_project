const root = document.documentElement;
    const tg = window.Telegram && window.Telegram.WebApp;
    function setTheme(value) { root.dataset.theme = value; }
    document.getElementById('themeLight').addEventListener('click', () => setTheme('light'));
    document.getElementById('themeDark').addEventListener('click', () => setTheme('dark'));
    if (location.hash === '#dark') setTheme('dark');
    else if (location.hash === '#light') setTheme('light');
    else if (tg && tg.colorScheme) setTheme(tg.colorScheme);
    else setTheme(window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    const seg = document.getElementById('demoSeg');
    seg.addEventListener('click', e => {
      const btn = e.target.closest('button');
      if (!btn) return;
      const buttons = Array.from(seg.querySelectorAll('button'));
      const idx = buttons.indexOf(btn);
      seg.style.setProperty('--seg-index', String(idx));
      buttons.forEach((b, i) => {
        b.classList.toggle('active', i === idx);
        b.setAttribute('aria-selected', String(i === idx));
        b.setAttribute('aria-pressed', String(i === idx));
      });
    });
    document.querySelectorAll('button.chip').forEach(chip => {
      chip.addEventListener('click', () => {
        if (chip.disabled) return;
        chip.setAttribute('aria-pressed', String(chip.getAttribute('aria-pressed') !== 'true'));
      });
    });
