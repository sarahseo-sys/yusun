// 가입 승인 대기 알림 (관리자 전용): 관리 탭 빨간 숫자 + 홈 배너용 개수
const pendingCount = () => isAdmin() ? S.teachers.filter(t => !t.approved).length : 0;
function paintPendingBadge() {
  const ic = document.querySelector('nav.tabs [data-tab="admin"] .ic');
  if (!ic) return;
  ic.querySelector('.bdg')?.remove();
  const n = pendingCount();
  if (n) ic.insertAdjacentHTML('beforeend', `<i class="bdg" id="bdg-admin">${n > 9 ? '9+' : n}</i>`);
}
const renderBase = render;
render = function () { renderBase(); paintPendingBadge(); };
// 앱을 다시 열 때 새 가입 신청이 있는지 확인해 숫자만 갱신
async function refreshPending() {
  if (!S.me || !isAdmin()) return;
  const { data } = await sb.from('teachers').select('*').order('name');
  if (!data) return;
  const before = pendingCount();
  S.teachers = data;
  if (pendingCount() === before) return;
  paintPendingBadge();
  if (S.tab === 'home') viewHome();
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refreshPending(); });
