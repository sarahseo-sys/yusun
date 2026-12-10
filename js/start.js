// 모든 파일을 읽은 뒤 로그인 상태를 확인하고 앱을 시작
// ---------- 시작 ----------
// 새로고침해도 보던 탭이 다시 열리도록 마지막 탭을 기억
try { const t = localStorage.getItem('kt-tab'); if (t) S.tab = t; } catch (e) {}
const renderTabs = render;
render = function () {
  if (S.tab === 'admin' && !isAdmin()) S.tab = 'home';
  try { localStorage.setItem('kt-tab', S.tab); } catch (e) {}
  renderTabs();
};
S.recovering = new URLSearchParams(location.search).has('reset');
sb.auth.onAuthStateChange((e, session) => {
  S.session = session;
  if (e === 'PASSWORD_RECOVERY') S.recovering = true;
  if (e === 'SIGNED_OUT') { const was = !!S.me; resetState(); if (was) toast('로그인이 끊겼어요. 다시 로그인해 주세요', 5000); } // 직접 로그아웃한 게 아니면 이유를 알려준다
  boot();
});

// 알림을 눌렀을 때 그 화면으로: 주소의 ?go=… 또는 서비스워커가 보낸 메시지
function goTo(go) {
  if (!S.me || !S.me.approved) return;
  closeModal(true);
  if (go === 'claims') { S.tab = 'together'; render(); setTimeout(() => openClaims(), 50); }
  else if (go === 'admin') { S.tab = isAdmin() ? 'admin' : 'home'; render(); }
  else if (go === 'notice') { S.tab = 'together'; render(); }
  else { S.tab = 'home'; render(); }
}
{
  const go = new URLSearchParams(location.search).get('go');
  if (go) { S.pendingGo = go; history.replaceState(null, '', location.pathname); }
}
if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', e => { if (e.data && e.data.go) goTo(e.data.go); });
const renderAfterGo = render;
render = function () { renderAfterGo(); if (S.pendingGo && S.me && S.me.approved) { const g = S.pendingGo; S.pendingGo = null; goTo(g); } };
