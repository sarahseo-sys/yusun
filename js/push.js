// 알림 받기 설정: 그 주 담당 교사에게 주일 안내, 관리자는 가입 신청 알림도 (교사 탭 카드)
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
  const v = view(); if (!v || S.tab !== 'together') return;
  document.getElementById('push-card')?.remove();
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const pref = await loadPref();
  const when = `${pref.dows.map(d => DOW[d]).join('·')}요일 ${pref.time}`;
  let body, swHead = '';
  if (!pushSupported()) {
    body = ios && !standalone
      ? '<div class="sub">아이폰은 사파리 공유 버튼 → "홈 화면에 추가"로 앱을 설치한 뒤, 설치한 앱에서 열어야 알림을 받을 수 있어요.</div>'
      : '<div class="sub">이 브라우저에서는 알림을 지원하지 않아요. 크롬(안드로이드)이나 설치한 앱에서 열어 주세요.</div>';
  } else if (Notification.permission === 'denied') {
    body = '<div class="sub">알림이 차단돼 있어요. 휴대폰 설정에서 이 앱(또는 브라우저)의 알림을 허용한 뒤 다시 열어 주세요.</div>';
  } else {
    const sub = await mySub();
    const [h, m] = pref.time.split(':');
    const setter = `<div class="sub" style="margin:10px 0 6px">받을 요일 <span class="sub">(여러 개 고를 수 있어요 · 기본: 일요일)</span></div>
      <div class="row" id="np-days" style="gap:6px;flex-wrap:wrap">${DOW.map((d, i) => `<button type="button" class="chip${pref.dows.includes(i) ? ' on' : ''}" data-d="${i}" style="min-width:42px;text-align:center">${d}</button>`).join('')}</div>
      <div class="sub" style="margin:10px 0 4px">받을 시간</div>
      <div class="row" style="gap:6px"><select id="np-h" class="grow">${Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0')).map(x => `<option ${x === h ? 'selected' : ''}>${x}</option>`).join('')}</select><span>:</span>
        <select id="np-m" class="grow">${['00', '10', '20', '30', '40', '50'].map(x => `<option ${x === m ? 'selected' : ''}>${x}</option>`).join('')}</select>
        <button class="btn sm" id="np-save" style="flex:none">저장</button></div>`;
    const note = `<div class="sub" style="margin-top:10px;font-size:12px">* 기도·특송·헌금·활동 중 그 주에 맡은 일이 있는 분께만 와요. 내용은 그 주 설교 제목과 내 담당이에요.</div>`;
    swHead = `<button type="button" id="push-sw" class="sw${sub ? ' on' : ''}" role="switch" aria-checked="${sub ? 'true' : 'false'}" aria-label="알림 받기"><i></i></button>`;
    body = sub
      ? `<div class="sub">이 기기로 <b>매주 ${when}</b>에 다가오는 주일 안내를 받아요.${isAdmin() ? ' 가입 신청은 들어오는 즉시 알려드려요.' : ''}</div>${setter}${note}<button class="cancel-link" id="push-test" style="margin-top:12px">내 폰으로 미리 받아보기</button>`
      : `<div class="sub">스위치를 켜면 매주 정한 시간에 다가오는 주일 안내를 이 기기로 보내드려요.${isAdmin() ? ' 가입 신청도 바로 알려드려요.' : ''}</div>${note}`;
  }
  if (!body.includes('* 기도')) body += `<div class="sub" style="margin-top:10px;font-size:12px">* 기도·특송·헌금·활동 중 그 주에 맡은 일이 있는 분께만 와요. 내용은 그 주 설교 제목과 내 담당이에요.</div>`;
  const html = `<div class="card" id="push-card"><div class="row between" style="align-items:center;margin-bottom:6px"><h3 style="margin:0">🔔 알림 받기</h3>${swHead}</div>${body}</div>`;
  const slot = document.getElementById('push-slot'), h = document.querySelector('#view header.top');
  if (slot) slot.innerHTML = html; else if (h) h.insertAdjacentHTML('afterend', html); else return;
  const sw = document.getElementById('push-sw'), test = document.getElementById('push-test');
  if (sw) sw.onclick = () => { sw.disabled = true; sw.classList.toggle('on'); (sw.getAttribute('aria-checked') === 'true' ? pushOff : pushOn)(); };
  if (test) test.onclick = pushTest;
  document.querySelectorAll('#np-days .chip').forEach(c => c.onclick = () => c.classList.toggle('on'));
  const ns = document.getElementById('np-save');
  if (ns) ns.onclick = savePref;
}
// ----- 받을 요일·시간 -----
const DOW = ['일', '월', '화', '수', '목', '금', '토'];
async function loadPref() {
  const { data } = await sb.from('notify_prefs').select('dows,dow,at_time').eq('user_id', S.me.id).maybeSingle();
  if (!data) return { dows: [0], time: '07:30' };
  const dows = (Array.isArray(data.dows) && data.dows.length ? data.dows : [data.dow]).map(Number).sort((x, y) => x - y);
  return { dows, time: String(data.at_time).slice(0, 5) };
}
async function savePref() {
  const dows = [...document.querySelectorAll('#np-days .chip.on')].map(c => +c.dataset.d).sort((x, y) => x - y);
  if (!dows.length) return toast('요일을 하나 이상 골라 주세요');
  const at_time = `${val('np-h')}:${val('np-m')}`;
  await q(sb.from('notify_prefs').upsert({ user_id: S.me.id, dow: dows[0], dows, at_time, updated_at: new Date().toISOString() }), `매주 ${dows.map(d => DOW[d]).join('·')}요일 ${at_time}에 알려드릴게요`);
  renderPushCard();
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
    toast(j.sent ? '미리보기 알림을 보냈어요. 잠시 뒤 도착해요' : '보내지 못했어요. 알림을 껐다가 다시 켜 보세요');
  } catch (e) { console.error(e); toast('보내지 못했어요'); }
}
const togetherBase = viewTogether;
viewTogether = async function () { await togetherBase(); renderPushCard(); };
