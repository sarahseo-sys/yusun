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
  if (e === 'SIGNED_OUT') resetState();
  boot();
});
