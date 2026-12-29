// Shared navigation on the front page, book pages, lists and statistics.
(() => {
  'use strict';
  const nav = document.getElementById('mainav');
  const menu = document.getElementById('main-menu');
  const mobile = nav.querySelector('.mobile-nav-toggle');
  const toggles = [...menu.querySelectorAll('.submenu-toggle')];

  function setOpen(toggle, open) {
    toggle.setAttribute('aria-expanded', String(open));
    toggle.parentElement.classList.toggle('submenu-open', open);
  }
  function closeSubmenus() {
    toggles.forEach(toggle => setOpen(toggle, false));
  }
  function closeMenu() {
    closeSubmenus();
    mobile.setAttribute('aria-expanded', 'false');
    menu.classList.remove('is-open');
  }
  mobile.addEventListener('click', () => {
    const open = !menu.classList.contains('is-open');
    closeMenu();
    if (open) {
      mobile.setAttribute('aria-expanded', 'true');
      menu.classList.add('is-open');
    }
  });
  toggles.forEach(toggle => {
    toggle.addEventListener('click', () => {
      const open = toggle.getAttribute('aria-expanded') === 'false';
      closeSubmenus();
      setOpen(toggle, open);
    });
  });
  nav.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    const open = toggles.find(t => t.getAttribute('aria-expanded') === 'true');
    if (open) {
      closeSubmenus();
      open.focus();
    } else if (menu.classList.contains('is-open')) {
      closeMenu();
      mobile.focus();
    }
  });
  document.addEventListener('click', event => {
    if (!nav.contains(event.target) || event.target.closest('a')) closeMenu();
  });
  document.addEventListener('focusin', event => {
    if (!nav.contains(event.target)) closeMenu();
  });
  window.matchMedia('(max-width: 900px)').addEventListener('change', closeMenu);
  const top = document.getElementById('backtotop');
  function showBackToTop() {
    top.classList.toggle('visible', window.scrollY > 150);
  }
  window.addEventListener('scroll', showBackToTop, { passive: true });
  showBackToTop();
})();
