// 알림 수신 전용 서비스워커 (화면 캐시는 하지 않음)
// 진단용: 푸시를 받았는지, 알림 표시가 성공했는지를 기기 안(IndexedDB)에만 기록한다. 서버로 보내지 않는다.
function diagDb() {
  return new Promise((ok, no) => {
    const r = indexedDB.open('kt-diag', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('log', { keyPath: 'k' });
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
  });
}
async function diagLog(k, rec) {
  try {
    const db = await diagDb(); const tx = db.transaction('log', 'readwrite');
    tx.objectStore('log').put({ k, ...rec });
    await new Promise(r => { tx.oncomplete = r; tx.onerror = r; });
  } catch (x) {}
}
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('push', e => {
  e.waitUntil((async () => {
    const rec = { t: Date.now(), hasData: !!e.data };
    let d = {};
    try { d = e.data.json(); } catch (x) { rec.parseErr = String((x && x.message) || x); }
    try {
      await self.registration.showNotification(d.title || '유치부 교사방', {
        body: d.body || '', icon: '/icon-192.png', badge: '/favicon-32.png', data: { url: d.url || '/' },
      });
      rec.shown = true;
    } catch (x) { rec.shown = false; rec.err = String((x && x.message) || x); }
    await diagLog('last', rec);
  })());
});
self.addEventListener('pushsubscriptionchange', e => { e.waitUntil(diagLog('change', { t: Date.now() })); });
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || '/';
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const c of list) if ('focus' in c) return c.focus();
    return clients.openWindow(url);
  }));
});
