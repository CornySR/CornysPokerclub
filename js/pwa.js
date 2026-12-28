'use strict';
/* Installierbare Web-App: Manifest und Service Worker nur, wenn die Seite über https (oder localhost) kommt.
   Beim Öffnen der Datei per Doppelklick (file://) bleibt alles wie gehabt. */
(() => {
  const local = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  if (location.protocol !== 'https:' && !(location.protocol === 'http:' && local)) return;

  const link = document.createElement('link');
  link.rel = 'manifest';
  link.href = 'manifest.webmanifest';
  document.head.appendChild(link);

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => { /* ohne Offline-Cache weiterspielen */ }); });
  }

  let deferred = null;
  const buttons = () => document.querySelectorAll('[data-install]');
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    deferred = e;
    buttons().forEach(b => { b.hidden = false; });
  });
  window.addEventListener('appinstalled', () => { deferred = null; buttons().forEach(b => { b.hidden = true; }); });
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-install]');
    if (!b || !deferred) return;
    e.preventDefault();
    deferred.prompt();
    deferred.userChoice.finally(() => { deferred = null; buttons().forEach(x => { x.hidden = true; }); });
  });
})();
