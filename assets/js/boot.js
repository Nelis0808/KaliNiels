// Klassiek script in <head>: draait vóór de eerste weergave.
// 1. zet het thema meteen goed (geen lichte flits in donkere modus)
// 2. houdt de pagina onzichtbaar tot main.js alles klaar heeft (window.__reveal)
(function () {
  var root = document.documentElement;
  var theme = null, color = null;
  try { theme = localStorage.getItem('theme-preference'); color = localStorage.getItem('color-theme-preference'); } catch (e) {}
  if (!theme) theme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  root.setAttribute('data-theme', theme);
  root.setAttribute('data-color-theme', color === 'pink' ? 'pink' : 'blue');
  root.classList.add('is-booting');

  var style = document.createElement('style');
  style.textContent =
    'html{background:#F5F5F5;color-scheme:light}html[data-theme=dark]{background:#121212;color-scheme:dark}' +
    'html.is-booting body{opacity:0;pointer-events:none}' +
    'html.is-revealed body{animation:boot-in .2s ease-out}@keyframes boot-in{from{opacity:0}}' +
    /* Duurt het lang, dan onderaan een kleine melding */
    'html.is-booting::after{content:"Laden…";position:fixed;left:50%;bottom:calc(24px + env(safe-area-inset-bottom,0px));' +
    'transform:translateX(-50%);font:14px system-ui,sans-serif;color:#888;opacity:0;animation:boot-late .2s .8s forwards}' +
    '@keyframes boot-late{to{opacity:1}}';
  document.head.appendChild(style);

  // Tel lopende verzoeken (incl. het uitlezen van het antwoord)
  var pending = 0;
  function track(promise) {
    pending++;
    var done = function () { pending--; };
    promise.then(done, done);
    return promise;
  }
  var nativeFetch = window.fetch;
  window.fetch = function () { return track(nativeFetch.apply(this, arguments)); };
  ['json', 'text', 'arrayBuffer', 'blob'].forEach(function (name) {
    var original = Response.prototype[name];
    Response.prototype[name] = function () { return track(original.apply(this, arguments)); };
  });
  window.__pendingRequests = function () { return pending; };

  window.__reveal = function () {
    if (!root.classList.contains('is-booting')) return;
    root.classList.remove('is-booting');
    root.classList.add('is-revealed');
  };
  // Vangnet: nooit blijvend een lege pagina
  setTimeout(window.__reveal, 10000);
})();
