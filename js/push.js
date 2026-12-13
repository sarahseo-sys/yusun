// 알림 받기 설정: 그 주 담당 교사에게 주일 안내, 관리자는 가입 신청 알림도 (교사 탭 카드)
const PUSH_FN = SUPABASE_URL + '/functions/v1/notify-signup';
const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
const keyBytes = b64 => Uint8Array.from(atob(b64.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64.length + 3) % 4)), c => c.charCodeAt(0));
let swFailed = false;
async function mySub() {
  if (!pushSupported()) return null;
  // 서비스워커가 등록되지 못하면 ready가 영영 끝나지 않으므로 3초만 기다린다
  const reg = await Promise.race([navigator.serviceWorker.ready, new Promise(r => setTimeout(() => r(null), 3000))]);
  if (!reg) { swFailed = true; return null; }
  swFailed = false;
  return reg.pushManager.getSubscription();
}
// 로그아웃할 때 이 기기의 알림 구독을 서버에서 지우고 기기에서도 해제한다 (실패해도 로그아웃은 계속)
async function pushDetach() {
  try {
    const sub = await Promise.race([mySub(), new Promise(r => setTimeout(() => r(null), 2500))]);
    if (!sub) return;
    await Promise.race([sb.from('push_subs').delete().eq('endpoint', sub.endpoint), new Promise(r => setTimeout(r, 2500))]);
    await sub.unsubscribe();
  } catch (e) { console.error(e); }
  try { localStorage.removeItem('kt-push-on'); } catch (e) {}
}
// 이 기기에 구독이 남아 있는데 내 계정의 것이 아니면(앞 사람이 로그아웃 없이 나간 경우) 기기에서만 해제한다
async function pushOwnCheck(sub) {
  if (!sub) return sub;
  const { data, error } = await sb.from('push_subs').select('endpoint').eq('endpoint', sub.endpoint).maybeSingle();
  if (!error && !data) { await sub.unsubscribe().catch(() => {}); return null; }
  return sub;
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
    swHead = `<button type="button" id="push-sw" class="sw" role="switch" aria-checked="false" aria-disabled="true" aria-label="알림 받기 (앱을 설치해야 켤 수 있어요)" style="opacity:.55"><i></i></button>`;
    body = ios && !standalone
      ? '<div class="sub">아이폰은 사파리 공유 버튼 → "홈 화면에 추가"로 앱을 설치한 뒤, 설치한 앱에서 열어야 알림을 받을 수 있어요.</div>'
      : '<div class="sub">이 브라우저에서는 알림을 지원하지 않아요. 크롬(안드로이드)이나 설치한 앱에서 열어 주세요.</div>';
  } else if (Notification.permission === 'denied') {
    swHead = `<button type="button" id="push-sw" class="sw" role="switch" aria-checked="false" aria-label="알림 받기"><i></i></button>`;
    body = '<div class="sub">알림이 차단돼 있어요. 스위치를 누르면 허용하는 방법을 알려드려요.</div>';
  } else {
    const sub = await pushOwnCheck(await mySub());
    let wasOn = false; try { wasOn = localStorage.getItem('kt-push-on') === S.me.id; } catch (e) {}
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
      ? `<div class="sub">이 기기로 <b>매주 ${when}</b>에 다가오는 주일 안내를 받아요.${isAdmin() ? ' 가입 신청은 들어오는 즉시 알려드려요.' : ''}</div><details class="push-more"><summary>요일·시간 바꾸기</summary>${setter}${note}<div class="row" style="gap:14px;margin-top:12px"><button class="cancel-link" id="push-test">내 폰으로 미리 받아보기</button>${isAdmin() ? '<button class="cancel-link" id="push-diag">🔍 알림 진단</button>' : ''}</div></details>`
      : swFailed ? '<div class="sub">알림 준비가 아직 안 됐어요. 앱을 완전히 닫았다가 다시 열어 주세요.</div>'
      : wasOn ? `<div class="sub"><b>알림이 풀렸어요.</b> 폰이 알림 연결을 끊은 것 같아요. 스위치를 껐다가 다시 켜 주세요.</div>`
      : `<div class="sub">스위치를 켜면 매주 정한 시간에 다가오는 주일 안내를 이 기기로 보내드려요.${isAdmin() ? ' 가입 신청도 바로 알려드려요.' : ''}</div>${note}`;
  }
  if (!body.includes('* 기도')) body += `<div class="sub" style="margin-top:10px;font-size:12px">* 기도·특송·헌금·활동 중 그 주에 맡은 일이 있는 분께만 와요. 내용은 그 주 설교 제목과 내 담당이에요.</div>`;
  if (/SamsungBrowser/i.test(navigator.userAgent) && standalone) body += `<div class="sub" id="push-samsung" style="margin-top:10px;padding:8px 10px;background:var(--accent-soft);border-radius:10px;font-size:12px">삼성 인터넷으로 설치한 앱에서는 알림이 안 올 수 있어요. 알림이 안 오면 <b>설치한 앱 대신 삼성 인터넷이나 크롬 브라우저에서 이 주소를 열어</b> 스위치를 켜 보세요.</div>`;
  const html = `<div class="card" id="push-card"><div class="row between" style="align-items:center;margin-bottom:6px"><h3 style="margin:0">🔔 알림 받기</h3>${swHead}</div>${body}</div>`;
  const slot = document.getElementById('push-slot'), h = document.querySelector('#view header.top');
  if (slot) slot.innerHTML = html; else if (h) h.insertAdjacentHTML('afterend', html); else return;
  const sw = document.getElementById('push-sw'), test = document.getElementById('push-test');
  if (sw && !pushSupported()) sw.onclick = () => toast(ios && !standalone ? '앱을 설치해야 알림을 받을 수 있어요. 공유 버튼 → 홈 화면에 추가 후, 설치한 앱으로 열어 주세요' : '앱을 설치해야 알림을 받을 수 있어요. 설치한 앱이나 크롬으로 열어 주세요', 4500);
  else if (sw && Notification.permission === 'denied') sw.onclick = showNotifGuide;
  else if (sw) sw.onclick = () => { sw.disabled = true; sw.classList.toggle('on'); (sw.getAttribute('aria-checked') === 'true' ? pushOff : pushOn)(); };
  if (test) test.onclick = pushTest;
  const dg = document.getElementById('push-diag'); if (dg) dg.onclick = showPushDiag;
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
    if (perm === 'denied') { renderPushCard(); return showNotifGuide(); }
    if (perm !== 'granted') { toast('알림이 허용되지 않았어요'); return renderPushCard(); }
    const reg = await navigator.serviceWorker.ready;
    const { publicKey } = await (await fetch(PUSH_FN)).json();
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) });
    const j = sub.toJSON();
    await q(sb.from('push_subs').upsert({ user_id: S.me.id, endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth }, { onConflict: 'endpoint' }), '이 기기에서 알림을 받아요');
    try { localStorage.setItem('kt-push-on', S.me.id); } catch (e) {}
  } catch (e) { console.error(e); toast('알림을 켜지 못했어요'); }
  renderPushCard();
}
async function pushOff() {
  try {
    const sub = await mySub();
    if (sub) { const ep = sub.endpoint; await sub.unsubscribe(); await sb.from('push_subs').delete().eq('endpoint', ep); }
    try { localStorage.removeItem('kt-push-on'); } catch (e) {}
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

// 알림이 차단됐을 때: 브라우저가 다시 묻지 않으므로 허용하는 길을 안내
function showNotifGuide() {
  document.getElementById('notif-sheet')?.remove();
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const steps = standalone
    ? ['폰 <b>설정</b> → <b>앱</b> → <b>유치부</b>', '<b>알림</b>을 눌러 <b>허용</b>으로 바꾸기', '앱으로 돌아와 아래 <b>다시 확인</b> 누르기']
    : ['주소창 왼쪽 <b>자물쇠(또는 설정) 아이콘</b> 누르기', '<b>권한</b> 또는 <b>사이트 설정</b> → <b>알림</b>을 <b>허용</b>으로 바꾸기', '아래 <b>다시 확인</b> 누르기'];
  const el = document.createElement('div');
  el.id = 'notif-sheet'; el.className = 'modal-bg'; el.style.zIndex = 45;
  el.innerHTML = `<div class="modal"><div class="head"><h2>🔔 알림을 허용해 주세요</h2><button class="x" id="notif-x" aria-label="닫기">×</button></div>
    <div class="card"><div class="sub" style="margin-bottom:6px">이 기기에서 알림이 차단돼 있어요. 앱이 다시 물어볼 수 없어서 직접 바꿔 주셔야 해요.</div>
      <ol class="inst-steps">${steps.map(x => `<li>${x}</li>`).join('')}</ol>
      <div class="sub" style="margin-top:8px">삼성 인터넷에서 계속 안 되면 크롬에서 열어 켜 보세요.</div></div>
    <button class="btn" style="width:100%" id="notif-re">다시 확인</button></div>`;
  document.body.appendChild(el);
  const close = () => el.remove();
  el.onclick = e => { if (e.target === el) close(); };
  document.getElementById('notif-x').onclick = close;
  document.getElementById('notif-re').onclick = () => {
    close();
    if (Notification.permission === 'granted') { toast('알림이 허용됐어요. 스위치를 켜 주세요'); renderPushCard(); }
    else { toast('아직 차단돼 있어요'); showNotifGuide(); }
  };
}

// 관리자용 알림 진단: 이 기기의 구독·서비스워커·수신 기록을 한 화면에 보여줌 (비밀값은 보이지 않음)
function readDiag() {
  return new Promise(ok => {
    try {
      const r = indexedDB.open('kt-diag', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('log', { keyPath: 'k' });
      r.onerror = () => ok({});
      r.onsuccess = () => {
        const db = r.result, out = {};
        const req = db.transaction('log').objectStore('log').getAll();
        req.onsuccess = () => { (req.result || []).forEach(x => { out[x.k] = x; }); ok(out); };
        req.onerror = () => ok({});
      };
    } catch (e) { ok({}); }
  });
}
async function showPushDiag() {
  document.getElementById('diag-sheet')?.remove();
  const el = document.createElement('div');
  el.id = 'diag-sheet'; el.className = 'modal-bg'; el.style.zIndex = 45;
  el.innerHTML = '<div class="modal"><div class="head"><h2>🔍 알림 진단</h2><button class="x" id="diag-x" aria-label="닫기">×</button></div><div class="card"><div id="diag-body" class="sub">확인 중…</div></div><button class="btn ghost" style="width:100%" id="diag-re">다시 확인</button></div>';
  document.body.appendChild(el);
  const close = () => el.remove();
  el.onclick = e => { if (e.target === el) close(); };
  document.getElementById('diag-x').onclick = close;
  const run = async () => {
    const btn = document.getElementById('diag-re'), bd = document.getElementById('diag-body');
    if (btn) { btn.disabled = true; btn.textContent = '확인 중…'; }
    bd.style.opacity = '.4'; await new Promise(r => setTimeout(r, 350));
    const L = [], ok = (b) => b ? '✅' : '❌';
    const tm = t => new Date(t).toLocaleString('ko-KR', { hour12: false });
    const ua = navigator.userAgent;
    const browser = /SamsungBrowser/i.test(ua) ? '삼성 인터넷' : /Chrome\//.test(ua) ? '크롬' : '기타';
    const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
    L.push(`실행 환경: ${browser} · ${standalone ? '설치한 앱' : '브라우저 탭'}`);
    L.push(`알림 권한: ${'Notification' in window ? Notification.permission : '지원 안 함'}`);
    let reg = null, sub = null;
    try { reg = await navigator.serviceWorker.getRegistration('/'); } catch (e) {}
    L.push(`${ok(reg)} 서비스워커 등록${reg ? ` · 범위 ${reg.scope.replace(location.origin, '')} · 상태 ${reg.active ? reg.active.state : '대기/없음'}` : ''}`);
    if (reg) { try { sub = await reg.pushManager.getSubscription(); } catch (e) {} }
    L.push(`${ok(sub)} 푸시 구독 (이 기기)${sub ? ' · ' + new URL(sub.endpoint).host : ''}`);
    if (sub) {
      const { data } = await sb.from('push_subs').select('id').eq('endpoint', sub.endpoint);
      L.push(`${ok(data && data.length)} 서버에 이 구독이 저장됨`);
    }
    if (reg && reg.getNotifications) { try { L.push(`지금 표시 중인 알림: ${(await reg.getNotifications()).length}개`); } catch (e) {} }
    const d = await readDiag();
    if (d.last) {
      L.push(`${ok(true)} 마지막 푸시 수신: ${tm(d.last.t)}`);
      L.push(`${ok(d.last.shown)} 알림 표시 호출 ${d.last.shown ? '성공' : '실패' + (d.last.err ? ' · ' + d.last.err : '')}${d.last.parseErr ? ' · 내용 해석 오류 ' + d.last.parseErr : ''}`);
    } else L.push('❌ 이 기기에서 푸시를 받은 기록이 아직 없어요');
    if (d.change) L.push(`구독이 바뀐 기록: ${tm(d.change.t)}`);
    L.unshift('확인한 시각: ' + new Date().toLocaleTimeString('ko-KR', { hour12: false }));
    bd.style.opacity = '1'; if (btn) { btn.disabled = false; btn.textContent = '다시 확인'; }
    bd.innerHTML = L.map(x => `<div style="padding:3px 0">${esc(x)}</div>`).join('') + '<div class="sub" style="margin-top:8px;font-size:12px">"내 폰으로 미리 받아보기"를 누른 뒤 이 창에서 "다시 확인"을 눌러 보세요. 푸시를 받은 기록이 생기면 폰까지는 도착한 거예요.</div>';
  };
  document.getElementById('diag-re').onclick = () => run().catch(e => { document.getElementById('diag-body').textContent = '확인 중 오류: ' + (e && e.message || e); const b = document.getElementById('diag-re'); if (b) { b.disabled = false; b.textContent = '다시 확인'; } });
  document.getElementById('diag-re').onclick();
}
