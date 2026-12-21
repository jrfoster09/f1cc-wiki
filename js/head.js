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
  '<link rel="icon" type="image/png" href="/assets/icon.svg">' +
  '<script src="https://unpkg.com/twemoji@14.0.2/dist/twemoji.min.js" crossorigin="anonymous" async><\/script>'
);
