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
// 업데이트될 때 쌓여 있던 예전 알림을 정리
self.addEventListener('activate', e => e.waitUntil(Promise.all([self.clients.claim(), self.registration.getNotifications().then(l => l.forEach(n => n.close())).catch(() => {})])));
self.addEventListener('push', e => {
  e.waitUntil((async () => {
    const rec = { t: Date.now(), hasData: !!e.data };
    let d = {};
    try { d = e.data.json(); } catch (x) { rec.parseErr = String((x && x.message) || x); }
    try {
      await self.registration.showNotification(d.title || '유치부 교사방', {
        body: d.body || '', icon: '/icon-192.png', badge: '/favicon-32.png', data: { url: d.url || '/' },
        // 같은 종류는 쌓이지 않고 새 알림이 이전 것을 대체하며, 올 때마다 다시 알려준다
        tag: d.tag || ((d.title || '').indexOf('가입') >= 0 ? 'kt-signup' : (d.title || '').indexOf('[미리보기]') === 0 ? 'kt-preview' : (d.title || '').indexOf('💳') >= 0 ? 'kt-claim-' + Date.now() : (d.title || '').indexOf('💬') >= 0 ? 'kt-comment-' + Date.now() : 'kt-digest'), renotify: true,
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
  const go = (url.match(/[?&]go=([a-z]+)/) || [])[1] || (/가입/.test(e.notification.title) ? 'admin' : /💳/.test(e.notification.title) ? 'claims' : /💬/.test(e.notification.title) ? 'notice' : 'home');
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const c of list) if ('focus' in c) { c.postMessage({ go }); return c.focus(); }
    return clients.openWindow('/?go=' + go);
  }));
});
