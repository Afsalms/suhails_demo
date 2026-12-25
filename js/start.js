loadDb();
addEventListener('hashchange', render);
/* Installable app: only on the hosted copy, which has the manifest and sw.js beside it. */
let installer = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installer = e; $('.install').prop('hidden', false); });
addEventListener('appinstalled', () => { installer = null; $('.install').prop('hidden', true); });
$(document).on('click', '.install', () => installer && installer.prompt());
if (!framed && location.protocol.startsWith('http') && document.querySelector('link[rel=manifest]') && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { });
render();
