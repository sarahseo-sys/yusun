// 관리자 알림: 가입 신청이 들어오면 이 기기로 알림을 받는 설정 (관리 탭 맨 위 카드)
const PUSH_FN = SUPABASE_URL + '/functions/v1/notify-signup';
const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
const keyBytes = b64 => Uint8Array.from(atob(b64.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64.length + 3) % 4)), c => c.charCodeAt(0));
async function mySub() {
  if (!pushSupported()) return null;
  const reg = await navigator.serviceWorker.ready;
  return reg.pushManager.getSubscription();
}
async function renderPushCard() {
  const v = view(); if (!v || S.tab !== 'admin') return;
  document.getElementById('push-card')?.remove();
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  let body;
  if (!pushSupported()) {
    body = ios && !standalone
      ? '<div class="sub">아이폰은 사파리 공유 버튼 → "홈 화면에 추가"로 앱을 설치한 뒤, 설치한 앱에서 열어야 알림을 받을 수 있어요.</div>'
      : '<div class="sub">이 브라우저에서는 알림을 지원하지 않아요. 크롬(안드로이드)이나 설치한 앱에서 열어 주세요.</div>';
  } else if (Notification.permission === 'denied') {
    body = '<div class="sub">알림이 차단돼 있어요. 휴대폰 설정에서 이 앱(또는 브라우저)의 알림을 허용한 뒤 다시 열어 주세요.</div>';
  } else {
    const sub = await mySub();
    body = sub
      ? '<div class="sub" style="margin-bottom:8px">이 기기에서 가입 신청 알림을 받고 있어요.</div><div class="row"><button class="btn ghost sm" id="push-test">테스트 알림 보내기</button><button class="btn warn sm" id="push-off">알림 끄기</button></div>'
      : '<div class="sub" style="margin-bottom:8px">가입 신청이 들어오면 이 기기로 알려드려요.</div><button class="btn sm" id="push-on">이 기기에서 알림 받기</button>';
  }
  const h = document.querySelector('#view header.top');
  if (!h) return;
  h.insertAdjacentHTML('afterend', `<div class="card" id="push-card"><h3>🔔 가입 신청 알림</h3>${body}</div>`);
  const on = document.getElementById('push-on'), off = document.getElementById('push-off'), test = document.getElementById('push-test');
  if (on) on.onclick = pushOn;
  if (off) off.onclick = pushOff;
  if (test) test.onclick = pushTest;
}
async function pushOn() {
  try {
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') { toast('알림이 허용되지 않았어요'); return renderPushCard(); }
    const reg = await navigator.serviceWorker.ready;
    const { publicKey } = await (await fetch(PUSH_FN)).json();
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) });
    const j = sub.toJSON();
    await q(sb.from('push_subs').upsert({ user_id: S.me.id, endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth }, { onConflict: 'endpoint' }), '이 기기에서 알림을 받아요');
  } catch (e) { console.error(e); toast('알림을 켜지 못했어요'); }
  renderPushCard();
}
async function pushOff() {
  try {
    const sub = await mySub();
    if (sub) { const ep = sub.endpoint; await sub.unsubscribe(); await sb.from('push_subs').delete().eq('endpoint', ep); }
    toast('알림을 껐어요');
  } catch (e) { console.error(e); toast('알림을 끄지 못했어요'); }
  renderPushCard();
}
async function pushTest() {
  try {
    const r = await fetch(PUSH_FN, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + S.session.access_token }, body: JSON.stringify({ action: 'test' }) });
    const j = await r.json();
    toast(j.sent ? '테스트 알림을 보냈어요. 잠시 뒤 도착해요' : '보내지 못했어요. 알림을 껐다가 다시 켜 보세요');
  } catch (e) { console.error(e); toast('보내지 못했어요'); }
}
const adminBase = viewAdmin;
viewAdmin = async function () { await adminBase(); renderPushCard(); };
