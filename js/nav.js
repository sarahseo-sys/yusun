// ---------- 이전 화면으로 (창 기억 + 오른쪽으로 밀기) ----------
// 1) 창을 여는 함수들을 감싸서, 어떤 창이 어떤 값으로 열렸는지 기억해요 (뒤로 가면 그대로 다시 열기 위해).
['openChild', 'openTalent', 'openTalentStats', 'openPrayers', 'openChildForm', 'openSermon', 'openEvent', 'openTask',
 'openMy', 'openNoticeStatus', 'openNotice', 'openNoticeView', 'openPromote', 'openGone', 'openChangeLog', 'openMonthly', 'openTeacher', 'openItemManager', 'openItemUsage', 'openClaims', 'openClaim', 'newClaim'].forEach(name => {
  const orig = window[name]; if (typeof orig !== 'function') return;
  window[name] = function (...a) {
    const mine = { name, fn: () => window[name](...a) }; S._opening = mine;
    const r = orig.apply(this, a), clear = () => { if (S._opening === mine) S._opening = null; }; // 창이 안 열린 채 끝나면 표시를 지워서 다음 창에 잘못 붙지 않게
    if (r && r.then) r.then(clear, clear); else clear();
    return r;
  };
});
// 2) 화면 어디서든 오른쪽으로 밀면 한 단계 뒤로. 가로로 넘기는 영역(반 고르기 등)과 입력칸에서는 동작하지 않아요.
// 화면 왼쪽 끝(40px)에서 시작한 밀기는 휴대폰 자체 뒤로가기에 맡겨요 (아이폰 설치 앱은 자체 기능이 없어서 끝에서도 동작).
(() => {
  const iosApp = /iphone|ipad|ipod/i.test(navigator.userAgent) && (navigator.standalone || matchMedia('(display-mode: standalone)').matches);
  let st = null;
  const blocked = el => {
    for (; el && el !== document.body; el = el.parentElement) {
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.dataset?.noswipe) return true; // 홈 주일 카드를 다른 주로 넘긴 상태에서는 오른쪽 밀기를 '이전 주'에 써요
      const ox = getComputedStyle(el).overflowX;
      if ((ox === 'auto' || ox === 'scroll') && el.scrollWidth > el.clientWidth + 2) return true;
    }
    return false;
  };
  document.addEventListener('touchstart', e => {
    const t = e.touches[0];
    st = e.touches.length === 1 && !blocked(e.target) && (iosApp || t.clientX > 40) ? { x: t.clientX, y: t.clientY, at: Date.now() } : null;
  }, { passive: true });
  document.addEventListener('touchend', e => {
    if (!st || !S.me) return;
    const t = e.changedTouches[0], dx = t.clientX - st.x, dy = Math.abs(t.clientY - st.y);
    const ok = dx > 80 && dy < 50 && dy < dx * 0.5 && Date.now() - st.at < 700;
    st = null;
    if (ok && Date.now() - (window._backAt || 0) > 350) { window._backAt = Date.now(); goBack(); }
  }, { passive: true });
  document.addEventListener('touchcancel', () => { st = null; }, { passive: true });
})();
