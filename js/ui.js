// ---------- 뒤로가기 (안드로이드 쓸어넘기기·뒤로 버튼) ----------
// 앱 안에 '가드' 기록 하나를 두고, 뒤로가기가 오면 확인창 → 모달 → 홈 탭 순으로 닫는다. 홈에서는 2초 안에 두 번 하면 앱을 나간다.
let backArmed = false;
function armBack() {
  if (backArmed) return; backArmed = true;
  if (history.state && history.state.guard) return; // 새로고침 뒤에도 이미 가드가 있으면 기록을 더 쌓지 않는다
  history.replaceState({ base: 1 }, '');
  history.pushState({ guard: 1 }, '');
}
// 뒤로가기가 한 번의 쓸어넘기기에 두 번 겹쳐 들어오면(앱의 밀기 + 휴대폰 뒤로가기) 한 번만 처리한다.
// 홈에서는 바로 나가지 않고 "한 번 더" 안내를 띄운 뒤, 2초 안에 한 번 더 하면 앱을 나간다.
window._backAt = 0; let exitAt = 0;
window.addEventListener('popstate', () => {
  if (backArmed && !S.me) { backArmed = false; return; } // 로그인 화면에서 가드가 쓰였으면 다시 로그인할 때 새로 만든다
  if (!backArmed || !S.me) return;
  const now = Date.now();
  if (now - window._backAt < 350) { history.pushState({ guard: 1 }, ''); return; }
  window._backAt = now;
  if (goBack()) { history.pushState({ guard: 1 }, ''); return; }
  if (exitAt && now - exitAt < 2000) { backArmed = false; history.back(); return; }
  exitAt = now; toast('한 번 더 밀면 앱에서 나가요'); history.pushState({ guard: 1 }, '');
});
// 한 단계 뒤로: 공지 팝업은 그대로 → 입력창 → 경고창 → 겹친 창(이전 창으로) → 홈 탭. 처리했으면 true
function goBack() {
  if (document.getElementById('notice-pop')) return true;
  if (document.getElementById('askform')) { window._askNo ? window._askNo() : document.getElementById('askform').remove(); return true; }
  if (document.getElementById('confirm')) { window._confirmNo ? window._confirmNo() : document.getElementById('confirm').remove(); return true; }
  const sheets = document.querySelectorAll('.modal-bg[id$="-sheet"]'); // 아래에서 올라오는 창(앱 정보·알림 안내 등)은 뒤로가기로 먼저 닫음
  if (sheets.length) { sheets[sheets.length - 1].remove(); return true; }
  if (document.getElementById('cl-save') && (val('cl-title') || val('cl-amount') || val('cl-memo') || (typeof CL !== 'undefined' && CL.pics?.length))) {
    askDelete('입력한 내용이 사라져요', '청구서를 닫을까요?', '닫기').then(ok => { if (ok) closeModal(); }); return true;
  }
  if (document.getElementById('modal')) { closeModal(); return true; }
  if (S.tab !== 'home') { S.tab = 'home'; render(); return true; }
  return false;
}

// ---------- 모달 ----------
// 창 위에 다른 창을 열면(예: 기도제목 모아보기 → 아이 카드) 이전 창을 기억했다가, 닫기·뒤로가기 때 이전 창으로 돌아가요.
let onCloseModal = null;
const modalStack = []; let modalCur = null;
function modal(title, body, onClose) {
  const next = S._opening || null; S._opening = null;
  if (document.getElementById('modal')) {
    if (modalCur && (!next || next.name !== modalCur.name)) modalStack.push(modalCur);
    document.getElementById('modal').remove();
  } else if (!S._restoring) modalStack.length = 0;
  S._restoring = false;
  modalCur = next;
  onCloseModal = onClose || null;
  const bg = document.createElement('div'); bg.className = 'modal-bg'; bg.id = 'modal';
  bg.innerHTML = `<div class="modal"><div class="head"><h2>${title}</h2><button class="x" onclick="closeModal()">×</button></div>${body}</div>`;
  bg.onclick = e => { if (e.target === bg) closeModal(); };
  document.body.appendChild(bg);
}
function closeModal(silent) {
  document.getElementById('modal')?.remove();
  if (silent) { modalStack.length = 0; modalCur = null; return; }
  if (modalStack.length) { const prev = modalStack.pop(); modalCur = null; onCloseModal = null; S._restoring = true; prev.fn(); return; }
  modalCur = null;
  if (onCloseModal) { const f = onCloseModal; onCloseModal = null; f(); }
}
const val = id => (document.getElementById(id)?.value ?? '').trim();
// 모든 삭제·취소 전에 띄우는 경고창
function askDelete(title, detail = '', okLabel = '삭제') {
  window._confirmNo?.(); document.getElementById('confirm')?.remove(); // 더블탭으로 두 겹 뜨지 않게
  return new Promise(resolve => {
    const bg = document.createElement('div'); bg.className = 'confirm-bg'; bg.id = 'confirm';
    bg.innerHTML = `<div class="confirm"><h3>⚠ ${esc(title)}</h3><div class="sub" style="margin-bottom:14px;white-space:pre-wrap">${esc(detail || '삭제하면 되돌릴 수 없어요.')}</div>
      <div class="grid2"><button class="btn ghost" id="cf-no">그대로 두기</button><button class="btn" style="background:var(--warn)" id="cf-yes">${esc(okLabel)}</button></div></div>`;
    document.body.appendChild(bg);
    const done = v => { bg.remove(); window._confirmNo = null; resolve(v); };
    window._confirmNo = () => done(false);
    bg.querySelector('#cf-no').onclick = () => done(false);
    bg.querySelector('#cf-yes').onclick = () => done(true);
    bg.onclick = e => { if (e.target === bg) done(false); };
  });
}
// 짧은 입력 창 (수정할 때 씀). fields: [{id, label, value, type:'text'|'textarea'|'select', options, placeholder}]
function askForm(title, fields, okLabel = '저장') {
  window._askNo?.(); document.getElementById('askform')?.remove();
  return new Promise(resolve => {
    const bg = document.createElement('div'); bg.className = 'confirm-bg'; bg.id = 'askform';
    const f = x => {
      const v = esc(x.value ?? '');
      const lab = x.label ? `<div class="sub" style="margin:8px 0 4px">${esc(x.label)}</div>` : '';
      if (x.type === 'textarea') return lab + `<textarea id="af-${x.id}" placeholder="${esc(x.placeholder || '')}" style="min-height:${x.rows || 90}px">${v}</textarea>`;
      if (x.type === 'select') return lab + `<select id="af-${x.id}">${x.options.map(o => `<option ${o === x.value ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
      if (x.type === 'date') return lab + `<input id="af-${x.id}" type="date" value="${v}">`;
      return lab + `<input id="af-${x.id}" value="${v}" placeholder="${esc(x.placeholder || '')}" maxlength="${x.max || 300}">`;
    };
    bg.innerHTML = `<div class="confirm" style="max-width:380px"><h3 style="color:var(--ink)">${esc(title)}</h3>${fields.map(f).join('')}
      <div class="grid2" style="margin-top:14px"><button class="btn ghost" id="af-no">취소</button><button class="btn" id="af-yes">${esc(okLabel)}</button></div></div>`;
    document.body.appendChild(bg);
    const done = v => { bg.remove(); window._askNo = null; resolve(v); };
    window._askNo = () => done(null);
    bg.querySelector('#af-no').onclick = () => done(null);
    bg.querySelector('#af-yes').onclick = () => done(Object.fromEntries(fields.map(x => [x.id, (document.getElementById('af-' + x.id)?.value ?? '').trim()])));
    bg.onclick = e => { if (e.target === bg) done(null); };
    setTimeout(() => bg.querySelector('input,textarea')?.focus(), 50);
  });
}

// ---------- 글 수정·삭제 메뉴 (⋯) ----------
// 내가 쓴 글 옆의 ⋯를 누르면 아래에서 수정/삭제가 올라와요. 삭제는 기존처럼 한 번 더 물어봐요.
function moreBtn(editJs, delJs) {
  return `<button class="x more" aria-label="더보기" data-edit="${esc(editJs || '')}" data-del="${esc(delJs || '')}" onclick="openRowMenu(this)">⋯</button>`;
}
function openRowMenu(btn) {
  document.getElementById('rm-sheet')?.remove();
  const ed = btn.dataset.edit, del = btn.dataset.del;
  const el = document.createElement('div');
  el.id = 'rm-sheet'; el.className = 'modal-bg'; el.style.zIndex = 45;
  el.innerHTML = `<div class="modal" style="padding-bottom:18px">${ed ? '<button class="btn ghost" id="rm-edit" style="width:100%;margin-bottom:8px">수정</button>' : ''}${del ? '<button class="btn warn" id="rm-del" style="width:100%;margin-bottom:8px">삭제</button>' : ''}<button class="btn ghost" id="rm-no" style="width:100%">닫기</button></div>`;
  document.body.appendChild(el);
  const close = () => el.remove();
  el.onclick = e => { if (e.target === el) close(); };
  document.getElementById('rm-no').onclick = close;
  if (ed) document.getElementById('rm-edit').onclick = () => { close(); new Function(ed)(); };
  if (del) document.getElementById('rm-del').onclick = () => { close(); new Function(del)(); };
}
