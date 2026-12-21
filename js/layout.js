// Shared page chrome — top bar, navigation and footer — kept in one place.
// Each page has, at the top of <body>:
//   <div id="site-header" data-active="records"></div>
//   <script src="/js/layout.js"></script>
// and at the bottom:
//   <footer id="site-footer"></footer>   (anything inside is a page-specific extra, shown mid-footer)
// The header is filled synchronously, so it is there before the page draws and before core.js wires
// the mobile menu. Paths are root-absolute: every page, driver vanity pages included, is served from the site root.
(function () {
  const LINKS = [
    ['home', '/', 'Home'],
    ['seasons', '/seasons', 'Seasons'],
    ['drivers', '/drivers', 'Drivers'],
    ['lineup', '/lineup', 'Lineup'],
    ['timeline', '/timeline', 'Timeline'],
    ['f1_teams', '/f1_teams', 'F1 Teams'],
    ['f2_teams', '/f2_teams', 'F2 Teams'],
    ['records', '/records', 'Records'],
    ['elo', '/elo', 'ELO'],
    ['fantasy', '/fantasy-home', 'Fantasy'],
    ['radio', '/radio', 'Radio Card'],
    ['absolute-data', '/absolute-data', 'Absolute Data'],
  ];
  const NEWS = 'https://thated.github.io/F1CC-News-Site/index.html';
  const YOUTUBE = 'https://youtube.com/@ccf1m25';

  const header = document.getElementById('site-header');
  if (header) {
    const active = header.dataset.active;
    header.outerHTML = `
  <div class="topbar">
    <a href="/" class="brand-link"><img src="/assets/photos/wikilogo.png" alt="F1CC Wiki" class="brand-logo"></a>
    <div class="tagline">Community Career &middot; Official Database</div>
    <button class="nav-hamburger" id="nav-hamburger" aria-label="Open navigation menu" aria-expanded="false" aria-controls="nav-links">
      <span></span><span></span><span></span>
    </button>
  </div>
  <nav class="nav-row" id="nav-links" aria-label="Site navigation">${LINKS.map(([key, href, label]) =>
      `<a class="nav-link${key === active ? ' active' : ''}" href="${href}"${key === active ? ' aria-current="page"' : ''}>${label}</a>`
    ).join('')}<a class="nav-link news-link" href="${NEWS}" target="_blank" rel="noopener">News ↗</a></nav>`;
  }

  function fillFooter() {
    const f = document.getElementById('site-footer');
    if (!f) return;
    const extra = f.innerHTML.trim();
    f.innerHTML = `<p>F1CC Wiki · <a href="/">Home</a>${extra ? ' · ' + extra : ''} · ` +
      `<a href="${YOUTUBE}" target="_blank" rel="noopener">YouTube</a></p>`;
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fillFooter);
  else fillFooter();
})();
