// 알림 받기 설정: 모든 교사는 주일 아침 안내, 관리자는 가입 신청 알림도 (교사 탭·관리 탭 카드)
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
  const v = view(); if (!v || !['admin', 'together'].includes(S.tab)) return;
  document.getElementById('push-card')?.remove();
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const pref = await loadPref();
  const when = `${DOW[pref.dow]}요일 ${pref.time}`;
  let body;
  if (!pushSupported()) {
    body = ios && !standalone
      ? '<div class="sub">아이폰은 사파리 공유 버튼 → "홈 화면에 추가"로 앱을 설치한 뒤, 설치한 앱에서 열어야 알림을 받을 수 있어요.</div>'
      : '<div class="sub">이 브라우저에서는 알림을 지원하지 않아요. 크롬(안드로이드)이나 설치한 앱에서 열어 주세요.</div>';
  } else if (Notification.permission === 'denied') {
    body = '<div class="sub">알림이 차단돼 있어요. 휴대폰 설정에서 이 앱(또는 브라우저)의 알림을 허용한 뒤 다시 열어 주세요.</div>';
  } else {
    const sub = await mySub();
    const [h, m] = pref.time.split(':');
    const setter = `<div class="sub" style="margin:10px 0 4px">받을 요일과 시간 <span class="sub">(기본: 일요일 07:30)</span></div>
      <div class="row" style="gap:6px"><select id="np-dow" class="grow">${DOW.map((d, i) => `<option value="${i}" ${i === pref.dow ? 'selected' : ''}>${d}요일</option>`).join('')}</select>
        <select id="np-h" class="grow">${Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0')).map(x => `<option ${x === h ? 'selected' : ''}>${x}</option>`).join('')}</select><span>:</span>
        <select id="np-m" class="grow">${['00', '10', '20', '30', '40', '50'].map(x => `<option ${x === m ? 'selected' : ''}>${x}</option>`).join('')}</select>
        <button class="btn sm" id="np-save" style="flex:none">저장</button></div>`;
    body = (sub
      ? `<div class="sub">이 기기로 <b>매주 ${when}</b>에 다가오는 주일 안내를 받아요.${isAdmin() ? ' 가입 신청은 들어오는 즉시 알려드려요.' : ''}</div>${setter}`
      : `<div class="sub">매주 정한 시간에 다가오는 주일 안내를 이 기기로 보내드려요.${isAdmin() ? ' 가입 신청도 바로 알려드려요.' : ''}</div>${setter}`)
      + `<div class="sub" style="margin:12px 0 4px">이렇게 와요 (미리보기)</div><div class="noti-preview" id="np-preview">불러오는 중…</div>`
      + (sub ? `<div class="row" style="margin-top:10px"><button class="btn ghost sm" id="push-test">내 폰으로 미리 받아보기</button><button class="btn ghost sm" id="push-off">알림 끄기</button></div>`
        : `<button class="btn sm" style="margin-top:10px" id="push-on">이 기기에서 알림 받기</button>`);
  }
  if (!body.includes('np-preview')) body += `<div class="sub" style="margin:12px 0 4px">이렇게 와요 (미리보기 · 기본 일요일 07:30)</div><div class="noti-preview" id="np-preview">불러오는 중…</div>`;
  const html = `<div class="card" id="push-card"><h3>🔔 알림 받기</h3>${body}</div>`;
  const slot = document.getElementById('push-slot'), h = document.querySelector('#view header.top');
  if (slot) slot.innerHTML = html; else if (h) h.insertAdjacentHTML('afterend', html); else return;
  const on = document.getElementById('push-on'), off = document.getElementById('push-off'), test = document.getElementById('push-test');
  if (on) on.onclick = pushOn;
  if (off) off.onclick = pushOff;
  if (test) test.onclick = pushTest;
  const ns = document.getElementById('np-save');
  if (ns) ns.onclick = savePref;
  ['np-dow'].forEach(id => { const el = document.getElementById(id); if (el) el.onchange = () => paintPreview(+el.value); });
  paintPreview(pref.dow);
}
// ----- 받을 요일·시간 -----
const DOW = ['일', '월', '화', '수', '목', '금', '토'];
async function loadPref() {
  const { data } = await sb.from('notify_prefs').select('dow,at_time').eq('user_id', S.me.id).maybeSingle();
  return data ? { dow: data.dow, time: String(data.at_time).slice(0, 5) } : { dow: 0, time: '07:30' };
}
async function savePref() {
  const dow = +val('np-dow'), at_time = `${val('np-h')}:${val('np-m')}`;
  await q(sb.from('notify_prefs').upsert({ user_id: S.me.id, dow, at_time, updated_at: new Date().toISOString() }), `매주 ${DOW[dow]}요일 ${at_time}에 알려드릴게요`);
  renderPushCard();
}
// 서버가 보내는 안내와 같은 모양으로 미리보기 (받는 요일 기준으로 '오늘/내일/이번' 주일)
async function paintPreview(dow) {
  const box = document.getElementById('np-preview'); if (!box) return;
  const sun = nextSunday();
  const { data: s } = await sb.from('sundays').select('*').eq('sunday', sun).maybeSingle();
  const nm = id => id ? esc(teacherName(id)) + ' T' : '미정';
  const active = new Set(S.children.map(c => c.id));
  const safe = new Set(S.safety.map(x => x.child_id).filter(id => active.has(id))).size;
  const mine = s ? [['prayer_by', '기도'], ['special_by', '특송'], ['offering_by', '헌금'], ['activity_by', '활동']].filter(([k]) => s[k] === S.me.id).map(([, l]) => l) : [];
  const word = dow === 0 ? '오늘' : dow === 6 ? '내일' : '이번';
  const d = parse(sun);
  const lines = [
    s?.title ? `📖 ${esc(s.title)}` : '📖 설교 제목은 아직 정해지지 않았어요',
    mine.length ? `🙋 내 담당: ${mine.join(', ')}` : '이번 주는 맡은 일이 없어요',
    mine.includes('활동') && s?.activity ? `활동 내용: ${esc(s.activity)}` : '',
    mine.length && safe ? `⚠ 안전 메모 있는 아이 ${safe}명` : '',
  ].filter(Boolean);
  box.innerHTML = `<div class="np-head"><img src="/icon-192.png" alt=""><span>좋은교회 유치부 교사방</span></div>
    <div class="np-title">${word} 주일(${d.getMonth() + 1}/${d.getDate()}) 내 담당 🙏</div><div class="np-body">${lines.join('<br>')}</div>
    <div class="sub" style="margin-top:6px;font-size:12px">* 기도·특송·헌금·활동 중 그 주에 맡은 일이 있는 분께만 와요. 내용은 보내는 시점의 설교·담당 기준이에요</div>`;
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
const adminBase = viewAdmin;
viewAdmin = async function () { await adminBase(); renderPushCard(); };
