// Only used by the optional self-contained HTML copy.
const content = document.getElementById('indhold');
function renderPage() {
  const id = location.hash.slice(1);
  const path = Object.hasOwn(pages, id) ? id : 'statistik.html';
  const [title, markup] = pages[path];
  document.title = title;
  content.innerHTML = markup.replace(/images\/[\w./ -]+\.(?:png|webp|jpe?g|gif)/gi, src => files[assets[src]] || src);
  if (document.getElementById('club-data')) renderStats();
  if (path === 'index.html') renderMembers();

  for (const link of document.querySelectorAll('a[href]')) {
    const href = link.getAttribute('href');
    if (Object.hasOwn(pages, href)) link.setAttribute('href', '#' + href);
  }
  for (const item of document.querySelectorAll('#main-menu li')) item.classList.remove('active');
  for (const link of document.querySelectorAll('#main-menu a')) {
    const target = link.getAttribute('href').slice(1);
    link.removeAttribute('aria-current');
    if (target === path) link.setAttribute('aria-current', 'page');
    if (target === path || (target === 'books.html' && path.startsWith('books_html/'))) {
      link.parentElement.classList.add('active');
      link.closest('.has-submenu')?.classList.add('active');
    }
  }
  window.scrollTo({ top: 0, behavior: 'instant' });
}
document.addEventListener('click', event => {
  const link = event.target.closest('a');
  if (!link) return;
  const href = link.getAttribute('href');
  if (href === '#top' || href === '#indhold' || href === location.hash) {
    event.preventDefault();
    const target = href === '#indhold' ? content : document.body;
    target.tabIndex = -1;
    target.focus({preventScroll: true});
    target.scrollIntoView();
  }
});
window.addEventListener('hashchange', renderPage);
renderPage();
