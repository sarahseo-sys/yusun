// 공개 가능한 publishable 키만 사용 (secret/service_role 키는 절대 넣지 않음)
const SUPABASE_URL = 'https://aysoisbsawpiubjmlaux.supabase.co';
const SUPABASE_KEY = 'sb_publishable_o4Ae3XV7Z34F_4W5_5f8vQ_hpRxr4rC';
// 진행 중인 서버 요청을 세어 둔다 (저장 버튼을 응답이 올 때까지 잠그는 데 씀)
const pendingNet = new Set();
const trackedFetch = (...a) => { const p = fetch(...a); pendingNet.add(p); const rm = () => pendingNet.delete(p); p.then(rm, rm); return p; };
const sb = supabase.createClient(SUPABASE_URL, SUPABASE_KEY, { global: { fetch: trackedFetch } });
// 버튼(.btn)을 누르면 서버 응답이 올 때까지 잠가서 연타해도 한 번만 처리되게 한다. 요청이 없는 버튼은 0.5초 뒤에 풀린다.
document.addEventListener('click', e => {
  const b = e.target.closest?.('button.btn'); if (!b || b.disabled) return;
  const before = new Set(pendingNet), t0 = Date.now(); let idle = 0;
  setTimeout(() => {
    if (!b.isConnected) return;
    b.disabled = true;
    const iv = setInterval(() => {
      const busy = [...pendingNet].some(p => !before.has(p));
      idle = busy ? 0 : idle + 1;
      if (!b.isConnected) return clearInterval(iv);
      if ((idle >= 2 && Date.now() - t0 > 500) || Date.now() - t0 > 8000) { clearInterval(iv); b.disabled = false; }
    }, 150);
  }, 0);
}, true);
const INFO = window.APP_INFO || { name: '좋은교회 유치부 교사방', version: '', church: '', details: [] };

const DUTIES = ['예배팀', '찬양팀', '섬김팀', '운영팀'];
const SIGNUP_CLASSES = [[1, '사랑반'], [3, '4·5세반'], [4, '6세반'], [5, '7세반']]; // 로그인 전에는 반 목록을 못 읽어서 고정 (서버가 id를 다시 검사)
const DUTY_DESC = { '예배팀': '예배 사회·인도·PPT·음향', '찬양팀': '챈트·율동·반주', '섬김팀': '환경조성·간식·SNS·사진', '운영팀': '행정·회계·기록, 행사 준비·물품 구매' };
const GENDER_TAG = g => g === '남' ? '<span class="tag boy">남</span>' : g === '여' ? '<span class="tag girl">여</span>' : '';
const ROLE_LABEL = { admin: '관리자', teacher: '교사', preacher: '설교자' };
const STATUS_LABEL = { present: '출석', late: '출석', absent: '결석' }; // 출석만 기록, 기록 없으면 결석

const S = {
  session: null, me: null, tab: 'home',
  classes: [], teachers: [], tclasses: [], children: [], safety: [], hasBirthLunar: false,
  attDate: null, attClass: null, attendance: [], attQuery: '', sundays: [], promo: null,
  openSec: new Set(), notices: [], reads: [], tasks: [], sunday: null, absentees: [], events: [], calMonth: null, calDay: null,
};

// ---------- 유틸 ----------
const $app = document.getElementById('app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ymd = d => { const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000); return z.toISOString().slice(0, 10); };
const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return ymd(d); };
const lastSunday = () => { const d = new Date(); d.setDate(d.getDate() - d.getDay()); return ymd(d); };
const nextSunday = () => { const d = new Date(); d.setDate(d.getDate() + ((7 - d.getDay()) % 7)); return ymd(d); };
const fmtDate = s => { const d = parse(s); return `${d.getMonth() + 1}월 ${d.getDate()}일`; };
const fmtTime = s => { const d = new Date(s); return `${d.getMonth() + 1}/${d.getDate()}`; };
function toast(msg, ms = 2000) { document.querySelectorAll('.toast').forEach(x => x.remove()); const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t); setTimeout(() => t.remove(), ms); }
// 서버·네트워크 오류를 선생님이 알아볼 수 있는 한국어로
function errKo(e) {
  const m = String(e?.message || e || ''), code = e?.code || '';
  if (/row-level|permission denied|403/.test(m) || code === '42501') return '권한이 없어요';
  if (/Failed to fetch|NetworkError|Load failed|network|timeout|AbortError/i.test(m)) return '인터넷 연결을 확인하고 다시 해 주세요';
  if (/JWT|expired|not authenticated|401/i.test(m)) return '로그인이 끊겼어요. 앱을 다시 열어 주세요';
  if (code === '23505' || /duplicate key/.test(m)) return '이미 저장돼 있어요';
  if (/[가-힣]/.test(m)) return m;
  return '잠시 뒤 다시 해 주세요 (' + m.slice(0, 60) + ')';
}
async function q(promise, okMsg) {
  const { data, error } = await promise;
  if (error) { console.error(error); toast('저장하지 못했어요: ' + errKo(error), 4000); throw error; }
  if (okMsg) toast(okMsg);
  return data;
}

// ---------- 권한 ----------
const isAdmin = () => S.me?.role === 'admin';
const isPreacher = () => S.me?.role === 'preacher';
const myClassIds = () => S.tclasses.filter(t => t.teacher_id === S.me?.id).map(t => t.class_id);
const canEditClass = cid => isAdmin() || myClassIds().includes(cid);
const childById = id => S.children.find(c => c.id === id);
const canEditChild = id => { const c = childById(id); return c && canEditClass(c.class_id); };
const className = id => S.classes.find(c => c.id === id)?.name || '';
const teacherName = id => S.teachers.find(t => t.id === id)?.name || '';
const titleTag = t => t?.title ? `<span class="tag gold">${esc(t.title)}</span>` : '';
const safetyOf = id => S.safety.filter(s => s.child_id === id);

// ---------- 시작 ----------
function resetState() {
  closeModal(true); document.getElementById('confirm')?.remove();
  Object.assign(S, { me: null, tab: 'home', attDate: null, attClass: null, children: [], safety: [], teachers: [] });
  if (typeof CL !== 'undefined') Object.assign(CL, { items: [], mine: [], all: null, view: 'mine', year: null, pics: [], keep: [] }); // 다른 계정으로 들어와도 앞 사람 화면이 남지 않게
}
async function logout() {
  if (!await askDelete('로그아웃할까요?', '다시 들어오려면 이메일과 비밀번호를 입력해야 해요.', '로그아웃')) return;
  resetState();
  $app.innerHTML = '<div class="auth"><div class="empty" style="text-align:center">로그아웃하는 중…</div></div>';
  await pushDetach(); // 이 폰의 알림 구독을 끊어서, 다음 사람이 내 알림을 받지 않게
  await sb.auth.signOut();
  toast('로그아웃했어요');
}

let booting = false;
async function boot() {
  if (booting) return; booting = true;
  try {
    if (S.recovering && S.session) { renderNewPassword(); return; }
    if (!S.session) { renderAuth(); return; }
    const { data: me, error: meErr } = await sb.from('teachers').select('*').eq('id', S.session.user.id).maybeSingle();
    if (meErr) { renderBootError(); return; } // 서버·인터넷 문제를 '승인 대기'로 잘못 보여주지 않는다
    S.me = me;
    if (!me) { renderNoAccount(); return; }
    if (!me.approved) { renderPending(); return; }
    S.attDate = S.attDate || lastSunday(); S._lastSun = lastSunday();
    try { await loadCore(true); } catch (e) { S.me = null; renderBootError(); return; }
    if (S.attClass == null || myClassIds().length) S.attClass = myClassIds()[0] || S.attClass || S.classes[0]?.id;
    armBack();
    render();
  } finally { booting = false; }
}

async function loadCore(strict) {
  const [classes, teachers, tclasses, children, safety] = await Promise.all([
    sb.from('classes').select('*').order('sort'),
    sb.from('teachers').select('*').order('name'),
    sb.from('teacher_classes').select('*'),
    sb.from('children').select('*').eq('active', true).order('name'),
    sb.from('safety_notes').select('*').order('created_at'),
  ]);
  if (strict) { const bad = [classes, teachers, children].find(r => r.error); if (bad) throw bad.error; } // 시작할 때 핵심 목록을 못 받으면 빈 화면 대신 다시 시도 안내
  S.classes = classes.data || []; S.teachers = teachers.data || []; S.tclasses = tclasses.data || [];
  S.children = children.data || []; S.safety = safety.data || [];
  S.hasBirthLunar = 'birth_lunar' in ((children.data || [])[0] || (teachers.data || [])[0] || {}); // 서버에 음력 생일 칸이 있는지
}

// ---------- 로그인 ----------
function renderAuth(mode = 'login') {
  $app.innerHTML = `<div class="auth">
    <div class="lockup"><img src="/icon-192.png" alt=""><div><div class="l1">좋은교회</div><div class="l2">유치부 교사방</div></div></div>
    <p class="sub" style="text-align:center">초대받은 선생님만 쓸 수 있어요</p>
    <div class="card stack">
      ${mode === 'signup' ? '<input id="a-name" placeholder="이름 (예: 홍길동)" maxlength="20">' : ''}
      <input id="a-email" type="email" placeholder="이메일" autocomplete="email">
      <input id="a-pw" type="password" placeholder="비밀번호 (6자 이상)" autocomplete="${mode === 'signup' ? 'new-password' : 'current-password'}">
      <label class="row sub" style="padding:0"><input type="checkbox" id="a-show" style="width:20px;height:20px">비밀번호 보기</label>
      ${mode === 'signup' ? `<input id="a-code" placeholder="가입 코드 (모르면 비워두세요)" autocomplete="off" autocapitalize="off" maxlength="20">
      <div id="a-extra" class="stack" style="display:none">
        <div class="sub">코드가 맞으면 바로 시작해요. 맡은 반을 골라주세요.</div>
        <div><b>담당 반</b>${SIGNUP_CLASSES.map(([id, nm]) => `<div class="row" style="padding:4px 0"><label class="row grow"><input type="checkbox" class="a-cls" value="${id}" style="width:20px;height:20px">${nm}</label><select class="a-pos" data-id="${id}" style="width:90px" disabled><option>담임</option><option>보조</option></select></div>`).join('')}</div>
      </div>
      <div class="sub" id="a-nocode">코드 없이 가입하면 관리자가 승인한 뒤 쓸 수 있어요.</div>` : ''}
      <button class="btn" style="width:100%" id="a-go">${mode === 'signup' ? '가입하기' : '로그인'}</button>
      <button class="btn ghost" style="width:100%" id="a-switch">${mode === 'signup' ? '이미 계정이 있어요' : '처음이에요 (가입 신청)'}</button>
    </div>
    ${mode === 'login' ? `<div style="text-align:center"><button class="sub" style="text-decoration:underline;padding:8px" onclick="renderForgot()">비밀번호를 잊었어요</button>
      <div class="sub">가입한 이메일이 기억나지 않으면 부장 선생님(관리자)께 물어보세요.</div></div>` : ''}
    <div class="sub" style="text-align:center;margin-top:28px;font-size:12px">${esc(INFO.church)} · ${esc(INFO.version)}</div></div>`;
  document.getElementById('a-switch').onclick = () => renderAuth(mode === 'signup' ? 'login' : 'signup');
  document.getElementById('a-show').onchange = e => { document.getElementById('a-pw').type = e.target.checked ? 'text' : 'password'; };
  document.querySelectorAll('.auth input[type=text],.auth input[type=email],.auth input[type=password],.auth input:not([type])').forEach(i => i.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); document.getElementById('a-go')?.click(); } }); // 엔터로 바로 로그인·가입
  const linkErr = new URLSearchParams((location.hash || '').replace(/^#/, '')).get('error_description') || (/error=access_denied|otp_expired/.test(location.hash) ? 'x' : '');
  if (linkErr) { toast('메일 링크가 만료됐거나 이미 썼어요. 로그인하거나 비밀번호 찾기로 새 링크를 받아 주세요', 6000); history.replaceState(null, '', location.pathname); }
  if (mode === 'signup') {
    const codeEl = document.getElementById('a-code');
    codeEl.oninput = () => { const on = !!codeEl.value.trim(); document.getElementById('a-extra').style.display = on ? '' : 'none'; document.getElementById('a-nocode').style.display = on ? 'none' : ''; };
    document.querySelectorAll('.a-cls').forEach(cb => cb.onchange = () => { document.querySelector(`.a-pos[data-id="${cb.value}"]`).disabled = !cb.checked; });
  }
  document.getElementById('a-go').onclick = async () => {
    const email = document.getElementById('a-email').value.trim();
    const password = document.getElementById('a-pw').value;
    if (mode === 'signup') {
      const name = document.getElementById('a-name').value.trim();
      if (!name) return toast('이름을 적어주세요');
      const code = document.getElementById('a-code').value.trim();
      const classes = code ? [...document.querySelectorAll('.a-cls:checked')].map(cb => ({ id: +cb.value, position: document.querySelector(`.a-pos[data-id="${cb.value}"]`).value })) : [];
      if (!email || password.length < 6) return toast(!email ? '이메일을 적어주세요' : '비밀번호는 6자 이상으로 적어주세요');
      const { data, error } = await sb.auth.signUp({ email, password, options: { data: { name, code, classes, duties: [] }, emailRedirectTo: location.origin } });
      if (error) return toast(/already|registered/i.test(error.message) ? '이미 가입된 이메일이에요. 로그인해 주세요' : /password/i.test(error.message) ? '비밀번호를 더 길게 만들어 주세요' : errKo(error), 4000);
      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) return toast('이미 가입된 이메일이에요. 로그인하거나 비밀번호 찾기를 써 주세요', 5000);
      if (!data.session) { $app.innerHTML = `<div class="auth"><div class="card"><h3>메일을 확인해 주세요</h3><p class="sub">${esc(email)}로 보낸 확인 링크를 누른 뒤 로그인하면 돼요. 그다음 가입 코드가 맞으면 바로 쓸 수 있고, 아니면 관리자가 승인해야 해요.</p><button class="btn" onclick="renderAuth()">로그인 화면으로</button></div></div>`; }
    } else {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) toast(error.message.includes('Invalid') ? '이메일이나 비밀번호가 맞지 않아요' : error.message.includes('confirmed') ? '메일의 확인 링크를 먼저 눌러주세요' : errKo(error), 4000);
    }
  };
}
function renderForgot() {
  $app.innerHTML = `<div class="auth"><h1>비밀번호 찾기</h1><div class="card stack">
    <p class="sub" style="margin:0">가입한 이메일을 넣으면 비밀번호를 새로 정하는 링크를 보내드려요.</p>
    <input id="f-email" type="email" placeholder="이메일" autocomplete="email">
    <button class="btn" style="width:100%" id="f-go">재설정 메일 보내기</button>
    <button class="btn ghost" style="width:100%" onclick="renderAuth()">로그인 화면으로</button></div></div>`;
  document.getElementById('f-go').onclick = async () => {
    const email = val('f-email'); if (!email) return toast('이메일을 적어주세요');
    const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + '/?reset=1' });
    if (error) return toast(error.message.includes('rate') ? '잠시 뒤에 다시 시도해 주세요' : error.message);
    $app.innerHTML = `<div class="auth"><div class="card"><h3>메일을 확인해 주세요</h3><p class="sub">${esc(email)}로 재설정 링크를 보냈어요. 가입된 이메일이 아니면 메일이 오지 않아요. 스팸함도 확인해 주세요.</p><button class="btn" onclick="renderAuth()">로그인 화면으로</button></div></div>`;
  };
}
function renderNewPassword() {
  $app.innerHTML = `<div class="auth"><h1>새 비밀번호 정하기</h1><div class="card stack">
    <input id="n-pw1" type="password" placeholder="새 비밀번호 (6자 이상)" autocomplete="new-password">
    <input id="n-pw2" type="password" placeholder="한 번 더" autocomplete="new-password">
    <button class="btn" style="width:100%" id="n-go">저장하고 시작하기</button></div></div>`;
  document.getElementById('n-go').onclick = async () => {
    const a = document.getElementById('n-pw1').value, b = document.getElementById('n-pw2').value;
    if (a.length < 6) return toast('6자 이상으로 적어주세요');
    if (a !== b) return toast('두 비밀번호가 달라요');
    const { error } = await sb.auth.updateUser({ password: a });
    if (error) return toast('변경하지 못했어요: ' + error.message);
    S.recovering = false; history.replaceState(null, '', '/');
    toast('비밀번호를 바꿨어요'); boot();
  };
}
function renderBootError() {
  $app.innerHTML = `<div class="auth"><div class="card"><h3>연결이 잘 안 돼요</h3>
    <p class="sub">서버에서 정보를 받지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요. 계속 안 되면 부장 선생님께 알려 주세요.</p>
    <div class="row"><button class="btn" onclick="boot()">다시 시도</button><button class="btn ghost" onclick="logout()">로그아웃</button></div></div></div>`;
}
function renderNoAccount() {
  $app.innerHTML = `<div class="auth"><div class="card"><h3>이 계정으로는 들어갈 수 없어요</h3>
    <p class="sub">가입 신청이 거절됐거나 계정이 삭제됐어요. 잘못된 것 같으면 부장 선생님(관리자)께 물어보세요.</p>
    <div class="row"><button class="btn ghost" onclick="boot()">다시 확인</button><button class="btn warn" onclick="logout()">로그아웃</button></div></div></div>`;
}
function renderPending() {
  $app.innerHTML = `<div class="auth"><div class="card"><h3>승인을 기다리고 있어요</h3>
    <p class="sub">${esc(S.me?.name || '')} 선생님, 가입 신청이 접수됐어요. 부장 선생님이나 관리자가 승인하면 바로 쓸 수 있어요. (가입 코드를 넣었는데 이 화면이 보이면 코드가 맞지 않은 거예요. 그래도 관리자가 승인해 드려요.)</p>
    <div class="row"><button class="btn ghost" onclick="boot()">새로고침</button><button class="btn warn" onclick="logout()">로그아웃</button></div></div></div>`;
}

// 하단 탭 아이콘: 한 가지 선 스타일 (선택되면 초록 배경 위에 표시)
const svgIc = d => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const TAB_IC = {
  home: svgIc('<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M10 21v-6h4v6"/>'),
  att: svgIc('<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="m8 12.5 3 3 5-6"/>'),
  cal: svgIc('<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>'),
  together: svgIc('<circle cx="9" cy="8.5" r="3.2"/><path d="M3 20c.6-3.4 3-5.3 6-5.3s5.4 1.9 6 5.3"/><circle cx="17" cy="9.5" r="2.5"/><path d="M16.5 14.8c2.4.2 4 1.8 4.5 4.7"/>'),
  admin: svgIc('<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>'),
};
// ---------- 공통 렌더 ----------
function render() {
  const tabs = [['home', TAB_IC.home, '홈'], ['att', TAB_IC.att, '출석'], ['cal', TAB_IC.cal, '일정'], ['together', TAB_IC.together, '교사']];
  if (isAdmin()) tabs.push(['admin', TAB_IC.admin, '관리']);
  $app.innerHTML = `<main id="view"></main>
    <nav class="tabs"><div class="in">${tabs.map(([k, ic, l]) => `<button class="${S.tab === k ? 'on' : ''}" data-tab="${k}"><span class="ic">${ic}</span>${l}</button>`).join('')}</div></nav>`;
  $app.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { S.tab = b.dataset.tab; if (S.tab === 'att' && myClassIds().length) S.attClass = myClassIds()[0]; render(); });
  ({ home: viewHome, att: viewAtt, cal: viewCal, together: viewTogether, admin: viewAdmin }[S.tab] || viewHome)();
}
const view = () => document.getElementById('view');
// 상단 동그라미: 성을 빼고 이름 두 글자 (두 글자 이름은 그대로, 영문은 앞 두 글자)
function avatarText(name) {
  const w = String(name || '').trim().split(/\s+/)[0] || '나';
  const ch = [...w];
  if (/^[A-Za-z]/.test(w)) return ch.slice(0, 2).join('');
  return ch.length <= 2 ? w : ch.slice(-2).join('');
}
function topbar(title, right = '') {
  const cls = myClassIds().map(className).join('·');
  return `<header class="top"><div class="grow"><h1>${title}</h1><div class="sub">${esc(S.me.name)}${S.me.title ? ' ' + esc(S.me.title) : ''} 선생님 · ${ROLE_LABEL[S.me.role]}${cls ? ' · ' + cls : ''}${S.me.duties.length ? ' · ' + S.me.duties.join('·') : ''}</div></div>
    <div class="row">${right}<button class="me-btn" onclick="openMy()" aria-label="마이페이지">${esc(avatarText(S.me.name))}</button></div></header>`;
}

// ---------- 마이페이지 ----------
// 글자 크게 보기: 이 폰에서만 (localStorage). 화면 전체를 1.2배로 키워요
const isBig = () => document.documentElement.classList.contains('big');
function toggleBig() {
  const on = !isBig();
  document.documentElement.classList.toggle('big', on);
  try { localStorage.setItem('kt-big', on ? '1' : '0'); } catch (e) {}
  const b = document.getElementById('my-big'); if (b) { b.textContent = on ? '끄기' : '켜기'; const s = document.getElementById('my-big-state'); if (s) s.textContent = on ? '지금 켜져 있어요' : '이 폰에서만 바뀌어요'; }
}
function openMy() {
  const cls = S.tclasses.filter(y => y.teacher_id === S.me.id).map(y => `${className(y.class_id)} ${y.position}`).join(', ');
  modal('마이페이지', `
    <div class="card"><div class="row between"><div><h3 style="margin:0">🔍 글자 크게 보기</h3><div class="sub" id="my-big-state">${isBig() ? '지금 켜져 있어요' : '이 폰에서만 바뀌어요'}</div></div><button class="btn sm" id="my-big" onclick="toggleBig()">${isBig() ? '끄기' : '켜기'}</button></div></div>
    <div class="card stack"><h3>이름 (다른 선생님께 보이는 이름)</h3>
      <div class="row"><input id="my-name" value="${esc(S.me.name)}" maxlength="20" class="grow"><button class="btn sm" id="my-name-save">변경</button></div></div>
    <div class="card stack"><h3>내 생일 <span class="sub">(홈 화면에 선생님 생일로 보여요)</span></h3>
      <div class="row"><select id="my-bm" class="grow"><option value="">월</option>${Array.from({ length: 12 }, (_, i) => `<option value="${i + 1}" ${S.me.birth_month === i + 1 ? 'selected' : ''}>${i + 1}월</option>`).join('')}</select>
        <select id="my-bd" class="grow"><option value="">일</option>${Array.from({ length: 31 }, (_, i) => `<option value="${i + 1}" ${S.me.birth_day === i + 1 ? 'selected' : ''}>${i + 1}일</option>`).join('')}</select></div>
      <label class="row" style="gap:6px;padding:2px 0"><input type="checkbox" id="my-lunar" ${S.me.birth_lunar ? 'checked' : ''} style="width:20px;height:20px">음력 생일 <span class="sub">(음력으로 고르면 양력 날짜로 바꿔 보여줘요)</span></label>
      <div class="sub" id="my-bd-preview" style="color:var(--accent);font-weight:600;min-height:18px"></div>
      <button class="btn sm" id="my-bd-save">저장</button>
      ${S.me.birth_month ? `<button class="sub" style="text-decoration:underline;text-align:left;padding:0" id="my-bd-clear">생일 지우기</button>` : ''}</div>
    <div class="card"><h3>내 정보</h3>
      <div class="list-item"><span class="grow sub">이메일</span><span>${esc(S.session.user.email)}</span></div>
      ${S.me.title ? `<div class="list-item"><span class="grow sub">직책</span><span>${esc(S.me.title)}</span></div>` : ''}
      <div class="list-item"><span class="grow sub">역할</span><span>${ROLE_LABEL[S.me.role]}</span></div>
      <div class="list-item"><span class="grow sub">담당 반</span><span>${esc(cls || '없음')}</span></div>
      <div class="list-item"><span class="grow sub">사역</span><span>${esc(S.me.duties.join(', ') || '없음')}</span></div>
      <div class="sub" style="margin-top:6px">직책·역할·반·사역은 관리자가 정해요.</div></div>
    <div class="card stack"><h3>비밀번호 변경</h3>
      <input id="my-pw1" type="password" placeholder="새 비밀번호 (6자 이상)" autocomplete="new-password">
      <input id="my-pw2" type="password" placeholder="한 번 더" autocomplete="new-password">
      <button class="btn ghost" style="width:100%" id="my-pw-save">비밀번호 변경</button></div>
    <button class="btn warn" style="width:100%" onclick="logout()">로그아웃</button>
    <button id="app-info-btn" class="cancel-link" style="display:block;margin:14px auto 0;font-size:13px;min-height:36px" onclick="openAppInfo()">${esc(INFO.version)}${INFO.stage ? ' · ' + esc(INFO.stage) : ''} · 앱 정보 ›</button>`);
  document.getElementById('my-name-save').onclick = async () => {
    const name = val('my-name');
    if (!name) return toast('이름을 적어주세요');
    await q(sb.rpc('update_my_name', { new_name: name }), '이름을 바꿨어요');
    S.me.name = name; const t = S.teachers.find(x => x.id === S.me.id); if (t) t.name = name;
    closeModal(); render();
  };
  const myLunar = document.getElementById('my-lunar'), myPrev = document.getElementById('my-bd-preview');
  const myBdPreview = () => {
    const m = +val('my-bm') || 0, d = +val('my-bd') || 0;
    if (myPrev) myPrev.textContent = myLunar?.checked ? (LunarK.lunarPreview(m, d) || (m && !d ? '일까지 고르면 양력 날짜를 보여줘요' : '')) : '';
  };
  ['my-bm', 'my-bd'].forEach(id => { const el = document.getElementById(id); if (el) el.onchange = myBdPreview; });
  if (myLunar) myLunar.onchange = myBdPreview;
  myBdPreview();
  const saveBd = async (m, d, lunar = false) => {
    const hasCol = 'birth_lunar' in S.me;
    await q(sb.rpc('update_my_birthday', hasCol ? { m, d, lunar } : { m, d }), m ? `생일을 ${lunar ? '음력 ' : ''}${m}월 ${d}일로 저장했어요` : '생일을 지웠어요');
    S.me.birth_month = m; S.me.birth_day = d; if (hasCol) S.me.birth_lunar = lunar;
    const t = S.teachers.find(x => x.id === S.me.id); if (t) Object.assign(t, { birth_month: m, birth_day: d, ...(hasCol ? { birth_lunar: lunar } : {}) });
    closeModal(); render();
  };
  document.getElementById('my-bd-save').onclick = () => {
    const m = +val('my-bd') && +val('my-bm') ? +val('my-bm') : null, d = m ? +val('my-bd') : null;
    const lunar = !!myLunar?.checked;
    if (!m) return toast('월과 일을 모두 골라주세요');
    if (lunar && d > 30) return toast('음력은 29일 또는 30일까지예요');
    if (!lunar && d > new Date(2024, m, 0).getDate()) return toast(`${m}월에는 ${d}일이 없어요`);
    saveBd(m, d, lunar);
  };
  const clr = document.getElementById('my-bd-clear');
  if (clr) clr.onclick = async () => { if (await askDelete('생일을 지울까요?', '홈 화면 생일 목록에서 빠져요.', '지우기')) saveBd(null, null); };
  document.getElementById('my-pw-save').onclick = async () => {
    const a = document.getElementById('my-pw1').value, b = document.getElementById('my-pw2').value;
    if (a.length < 6) return toast('6자 이상으로 적어주세요');
    if (a !== b) return toast('두 비밀번호가 달라요');
    const { error } = await sb.auth.updateUser({ password: a });
    if (error) return toast('변경하지 못했어요: ' + error.message);
    toast('비밀번호를 바꿨어요'); closeModal();
  };
}

// 앱 정보: 마이페이지에는 버전 한 줄만 두고, 누르면 아래에서 올라오는 창으로 보여준다 (뒤로가기로도 닫힘)
function openAppInfo() {
  document.getElementById('info-sheet')?.remove();
  const row = (k, v) => `<div class="list-item"><span class="grow sub" style="white-space:nowrap">${esc(k)}</span><span style="text-align:right">${v}</span></div>`;
  const contact = INFO.contact || S.teachers.filter(t => t.role === 'admin' && t.approved).map(t => t.name + ' 선생님').join(', ') || '관리자';
  const el = document.createElement('div');
  el.id = 'info-sheet'; el.className = 'modal-bg'; el.style.zIndex = 45;
  el.innerHTML = `<div class="modal"><div class="head"><h2>앱 정보</h2><button class="x" id="info-x" aria-label="닫기">×</button></div>
    <div class="card">${row('앱', esc(INFO.name))}${row('버전', esc(INFO.version) + (INFO.stage ? ' · ' + esc(INFO.stage) : ''))}${row('업데이트', esc(INFO.updated))}${row('교회', esc(INFO.church))}
      ${(INFO.details || []).map(([k, v]) => row(k, /^https?:\/\//.test(v) ? `<a href="${esc(v)}" target="_blank" rel="noopener" style="color:var(--accent)">${esc(v.replace(/^https?:\/\//, ''))}</a>` : esc(v))).join('')}
      ${row('문의', esc(contact))}</div>
    <button class="btn ghost" style="width:100%" id="info-refresh">🔄 최신 화면으로 새로고침 (캐시 비우기)</button>
    <div class="sub" style="text-align:center;margin-top:6px">화면이 이상하거나 옛 화면이 보일 때 눌러 보세요.</div></div>`;
  document.body.appendChild(el);
  el.onclick = e => { if (e.target === el) el.remove(); };
  document.getElementById('info-x').onclick = () => el.remove();
  document.getElementById('info-refresh').onclick = () => refreshApp();
}

// 비밀번호 찾기·새 비밀번호 화면에서도 엔터로 진행
document.addEventListener('keydown', e => {
  if (e.key !== 'Enter' || !e.target.matches?.('.auth input')) return;
  const go = ['f-go', 'n-go'].map(id => document.getElementById(id)).find(Boolean);
  if (go) { e.preventDefault(); go.click(); }
});
