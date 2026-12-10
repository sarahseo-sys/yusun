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
// 앱으로 돌아왔을 때: 주일이 바뀌었으면 출석 날짜를 새 주일로, 내 역할·반·회계 지정과 아이·안전 메모 목록을 새로 읽는다
let hiddenAt = 0;
async function refreshOnReturn() {
  if (!S.me || !S.session) return;
  const sun = lastSunday();
  if (S._lastSun && S._lastSun !== sun && S.attDate === S._lastSun) S.attDate = sun;
  S._lastSun = sun;
  try {
    const before = JSON.stringify([S.me, S.children.length, S.safety.length]);
    const { data: me, error } = await sb.from('teachers').select('*').eq('id', S.me.id).maybeSingle();
    if (error) return;
    if (!me || !me.approved) { boot(); return; }
    S.me = me;
    await loadCore();
    if (JSON.stringify([S.me, S.children.length, S.safety.length]) !== before && !document.getElementById('modal')) render();
  } catch (e) { console.error(e); }
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') hiddenAt = Date.now();
  if (document.visibilityState === 'visible') { refreshPending(); if (Date.now() - hiddenAt > 30000) refreshOnReturn(); }
});
