// Shared <head> lines, kept in one place. Each page has, right after its <title>:
//   <script src="/js/head.js"></script>
// document.write runs while the head is still being parsed, so the stylesheet stays render-blocking
// (no unstyled flash) — unlike adding the <link> with DOM methods. A page that sets its own
// theme-color before this script keeps it. Page-specific extras (Chart.js, extra fonts…) stay in the page.
document.write(
  (document.querySelector('meta[name="theme-color"]') ? '' : '<meta name="theme-color" content="#35383d">') +
  '<link rel="preconnect" href="https://fonts.googleapis.com">' +
  '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>' +
  '<link rel="stylesheet" href="/css/style.css">' +
  '<link rel="stylesheet" href="/css/fonts-trial.css">' +
  '<link rel="icon" type="image/png" href="/assets/icon.svg">'
);
// Flags as images (Windows has no flag emoji). Pages call twemoji.parse(el) after drawing; kept here
// instead of the outside library so it is always ready by then. Drawings: Twemoji, CC BY 4.0.
window.twemoji = { parse(root) {
  const re = /[\u{1F1E6}-\u{1F1FF}]{2}|\u{1F3F4}[\u{E0061}-\u{E007F}]+|\u{1F3C1}|\u263A\uFE0F?/gu, found = [];
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) { const n = walk.currentNode; if (n.data.search(re) >= 0 && !n.parentElement.closest('script,style,select,textarea,svg')) found.push(n); }
  found.forEach(n => {
    const out = document.createDocumentFragment(); let at = 0;
    for (const m of n.data.matchAll(re)) {
      const img = new Image();
      img.className = 'emoji'; img.draggable = false; img.alt = m[0]; img.onerror = () => img.replaceWith(m[0]);
      img.src = '/assets/flags/' + [...m[0]].filter(c => c !== '\uFE0F').map(c => c.codePointAt(0).toString(16)).join('-') + '.svg';
      out.append(n.data.slice(at, m.index), img); at = m.index + m[0].length;
    }
    out.append(n.data.slice(at)); n.replaceWith(out);
  });
} };
