(function () {
  const toggle = document.querySelector('.nav-toggle');
  if (!toggle) return;
  const body = document.body;
  const labels = {
    it: ['Apri il menu', 'Chiudi il menu'],
    ru: ['Открыть меню', 'Закрыть меню']
  }[document.documentElement.lang] || ['Open menu', 'Close menu'];
  toggle.setAttribute('aria-label', labels[0]);

  function setOpen(open) {
    body.classList.toggle('nav-open', open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', labels[open ? 1 : 0]);
  }

  toggle.addEventListener('click', function () {
    setOpen(!body.classList.contains('nav-open'));
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && body.classList.contains('nav-open')) {
      setOpen(false);
      toggle.focus();
    }
  });

  document.addEventListener('click', function (e) {
    if (!e.target.closest('body > nav')) setOpen(false);
  });

  document.querySelectorAll('.nav-links a').forEach(function (a) {
    a.addEventListener('click', function () { setOpen(false); });
  });
})();
